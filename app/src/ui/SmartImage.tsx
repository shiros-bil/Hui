// Images: expo-image (GIF / animated WebP, disk cache) + on-the-fly upscaling of low-res avatars and covers.
// The upscaler runs in one hidden WebView: multi-step 2× canvas resampling (high-quality filter), then an
// edge-aware unsharp mask that restores contours without amplifying flat-area noise. Results are cached on disk,
// so each picture is processed once per display size. Animated images are never touched.
import React, { useEffect, useMemo, useState } from 'react';
import { PixelRatio, View, type ImageStyle, type StyleProp } from 'react-native';
import { Image, type ImageContentFit } from 'expo-image';
import { WebView } from 'react-native-webview';
import * as FileSystem from 'expo-file-system/legacy';
import { bytesToBase64, base64ToBytes } from '../core/bytes';
import { useStore } from '../state/store';
import { fetch as expoFetch } from 'expo/fetch';

async function expoFetchBytes(url: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  const r = await expoFetch(url);
  if (!r.ok) return null;
  return { bytes: new Uint8Array(await r.arrayBuffer()), mime: (r.headers.get('content-type') ?? '').split(';')[0] };
}

const DIR = `${FileSystem.cacheDirectory}upscaled/`;
const mem = new Map<string, string | null>(); // key -> file uri, or null = no upscale needed / failed
const waiting = new Map<string, ((u: string | null) => void)[]>();
const queue: { key: string; uri: string; target: number }[] = [];
let host: any = null;
let busy = false;
let dirReady = false;

function hash(s: string) {
  const sample = s.length > 6000 ? s.slice(0, 3000) + s.length + s.slice(-3000) : s;
  let h = 0x811c9dc5;
  for (let i = 0; i < sample.length; i++) { h ^= sample.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

const isAnimated = (uri: string, mime?: string, head?: Uint8Array) => {
  if (/gif/i.test(mime ?? '') || /^data:image\/gif/i.test(uri) || /\.gif(\?|$)/i.test(uri)) return true;
  if (head && head.length > 30 && String.fromCharCode(...head.slice(12, 16)) === 'VP8X' && (head[20] & 0x02)) return true; // animated WebP
  return false;
};

async function toDataUri(uri: string): Promise<string | null> {
  if (uri.startsWith('data:')) {
    const b64 = uri.slice(uri.indexOf(',') + 1, uri.indexOf(',') + 64);
    if (isAnimated(uri, undefined, base64ToBytes(b64.slice(0, 40)))) return null;
    return uri;
  }
  if (uri.startsWith('file:')) {
    if (isAnimated(uri)) return null;
    const b64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
    return `data:image/${/\.png$/i.test(uri) ? 'png' : 'jpeg'};base64,${b64}`;
  }
  if (!/^https?:/.test(uri) || isAnimated(uri)) return null;
  const r = await expoFetchBytes(uri);
  if (!r || r.bytes.length > 6_000_000 || isAnimated(uri, r.mime, r.bytes.slice(0, 32))) return null;
  return `data:${r.mime || 'image/jpeg'};base64,${bytesToBase64(r.bytes)}`;
}

async function pump() {
  if (busy || !host || !queue.length) return;
  busy = true;
  const job = queue.shift()!;
  let result: string | null = null;
  try {
    const src = await toDataUri(job.uri);
    if (src) {
      const out = await new Promise<string | null>((resolve) => {
        pending = resolve;
        host!.injectJavaScript(`window.up(${JSON.stringify(src)},${job.target});true;`);
        setTimeout(() => { if (pending === resolve) { pending = null; resolve(null); } }, 15000);
      });
      if (out) {
        if (!dirReady) { await FileSystem.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => {}); dirReady = true; }
        const path = `${DIR}${job.key}.webp`;
        await FileSystem.writeAsStringAsync(path, out.slice(out.indexOf(',') + 1), { encoding: FileSystem.EncodingType.Base64 });
        result = path;
      }
    }
  } catch { result = null; }
  mem.set(job.key, result);
  for (const cb of waiting.get(job.key) ?? []) cb(result);
  waiting.delete(job.key);
  busy = false;
  pump();
}
let pending: ((u: string | null) => void) | null = null;

function request(uri: string, target: number, cb: (u: string | null) => void) {
  const key = `${hash(uri)}_${target}`;
  if (mem.has(key)) { cb(mem.get(key)!); return () => {}; }
  const list = waiting.get(key);
  if (list) list.push(cb);
  else {
    waiting.set(key, [cb]);
    const path = `${DIR}${key}.webp`;
    FileSystem.getInfoAsync(path).then((i) => {
      if (i.exists) { mem.set(key, path); for (const f of waiting.get(key) ?? []) f(path); waiting.delete(key); return; }
      queue.push({ key, uri, target }); pump();
    }).catch(() => { queue.push({ key, uri, target }); pump(); });
  }
  return () => { const l = waiting.get(key); if (l) waiting.set(key, l.filter((f) => f !== cb)); };
}

/** Upscaled version of `uri` for a picture displayed `size` dp wide (undefined while working / when not needed). */
export function useUpscaled(uri: string | undefined, size: number) {
  const on = useStore((s) => s.settings.upscaleImages);
  const target = Math.min(1024, Math.ceil((size * PixelRatio.get()) / 128) * 128);
  const [out, setOut] = useState<string | undefined>(undefined);
  useEffect(() => {
    setOut(undefined);
    if (!on || !uri || target < 96) return;
    return request(uri, target, (u) => setOut(u ?? undefined));
  }, [uri, target, on]);
  return out;
}

export function SmartImage({ uri, size, style, contentFit = 'cover', blur, transition = 180 }: { uri?: string; size: number; style?: StyleProp<ImageStyle>; contentFit?: ImageContentFit; blur?: number; transition?: number }) {
  const up = useUpscaled(uri, size);
  if (!uri) return <View style={style as any} />;
  return <Image source={{ uri: up ?? uri }} placeholder={up ? { uri } : undefined} style={style} contentFit={contentFit} blurRadius={blur} transition={transition} cachePolicy="memory-disk" recyclingKey={uri} autoplay />;
}

const HTML = `<!DOCTYPE html><html><body><script>
function post(o){window.ReactNativeWebView.postMessage(JSON.stringify(o));}
function sharpen(ctx,w,h,amount,thr){
  var d=ctx.getImageData(0,0,w,h),s=d.data,b=new Float32Array(s.length),i,x,y,c;
  // separable 1-2-1 blur (≈ gaussian, radius 1)
  var t=new Float32Array(s.length);
  for(y=0;y<h;y++)for(x=0;x<w;x++){var l=x>0?x-1:x,r=x<w-1?x+1:x;for(c=0;c<3;c++){i=(y*w+x)*4+c;t[i]=(s[(y*w+l)*4+c]+2*s[i]+s[(y*w+r)*4+c])/4;}}
  for(y=0;y<h;y++){var u=y>0?y-1:y,dn=y<h-1?y+1:y;for(x=0;x<w;x++)for(c=0;c<3;c++){i=(y*w+x)*4+c;b[i]=(t[(u*w+x)*4+c]+2*t[i]+t[(dn*w+x)*4+c])/4;}}
  for(i=0;i<s.length;i+=4){
    var dl=(s[i]-b[i])*.3+(s[i+1]-b[i+1])*.59+(s[i+2]-b[i+2])*.11;
    if(Math.abs(dl)<thr)continue; // flat area: leave noise alone
    for(c=0;c<3;c++){var v=s[i+c]+amount*(s[i+c]-b[i+c]);s[i+c]=v<0?0:v>255?255:v;}
  }
  ctx.putImageData(d,0,0);
}
window.up=function(src,target){
  var img=new Image();
  img.onload=function(){
    try{
      var w=img.naturalWidth,h=img.naturalHeight,m=Math.max(w,h);
      if(!m||m*1.2>=target){post({out:null});return;}
      var k=Math.min(4,target/m),tw=Math.round(w*k),th=Math.round(h*k),cur=img,cw=w,ch=h;
      while(cw*2<tw){var c2=document.createElement('canvas');c2.width=cw*2;c2.height=ch*2;var x2=c2.getContext('2d');x2.imageSmoothingEnabled=true;x2.imageSmoothingQuality='high';x2.drawImage(cur,0,0,cw*2,ch*2);cur=c2;cw*=2;ch*=2;}
      var cv=document.createElement('canvas');cv.width=tw;cv.height=th;var cx=cv.getContext('2d',{willReadFrequently:true});
      cx.imageSmoothingEnabled=true;cx.imageSmoothingQuality='high';cx.drawImage(cur,0,0,tw,th);
      sharpen(cx,tw,th,k>=2.5?0.9:0.65,2.5);
      post({out:cv.toDataURL('image/webp',0.93)});
    }catch(e){post({out:null});}
  };
  img.onerror=function(){post({out:null});};
  img.src=src;
};
</script></body></html>`;

/** Mount once at the app root. */
export function UpscaleHost() {
  const html = useMemo(() => ({ html: HTML }), []);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', width: 1, height: 1, opacity: 0, left: -10, top: -10 }}>
      <WebView
        ref={(r: any) => { host = r; }}
        source={html}
        originWhitelist={['*']}
        javaScriptEnabled
        onLoadEnd={() => pump()}
        onMessage={(e) => { try { const d = JSON.parse(e.nativeEvent.data); const p = pending; pending = null; p?.(d.out ?? null); } catch {} }}
      />
    </View>
  );
}
