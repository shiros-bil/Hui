// Plain text with inline media: picture / GIF / video links (bare or as ![](url) / <img src>) render as media.
import React, { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { MEDIA_URL, isAudioUrl, isVideoUrl } from '../core/markdown';
import { LINK_COLOR, splitLinks } from '../core/links';
import { T, useTheme } from './kit';

type Seg = { text: string } | { url: string };

export function splitMedia(src: string): Seg[] {
  const out: Seg[] = [];
  const re = new RegExp(`!\\[[^\\]]*\\]\\((https?:[^\\s)]+)\\)|<img[^>]*\\ssrc=["'](https?:[^"']+)["'][^>]*>|${MEDIA_URL.source}`, 'gi');
  let last = 0;
  for (const m of src.matchAll(re)) {
    const url = m[1] ?? m[2] ?? m[0];
    if (m.index! > last) out.push({ text: src.slice(last, m.index) });
    out.push({ url });
    last = m.index! + m[0].length;
  }
  if (last < src.length) out.push({ text: src.slice(last) });
  return out.map((s) => ('text' in s ? { text: s.text.replace(/^\n+|\n+$/g, '') } : s)).filter((s) => !('text' in s) || s.text.trim());
}

export function MediaImage({ url }: { url: string }) {
  const { c } = useTheme();
  const [ratio, setRatio] = useState(1.4);
  return <Image source={{ uri: url }} onLoad={(e) => e.source.width && setRatio(e.source.width / e.source.height)} style={{ width: '100%', aspectRatio: ratio, maxHeight: 460, borderRadius: 14, backgroundColor: c.card2, marginVertical: 6 }} contentFit="contain" cachePolicy="memory-disk" transition={150} autoplay />;
}

export function MediaVideo({ url }: { url: string }) {
  const { c } = useTheme();
  const player = useVideoPlayer(url, (p) => { p.loop = true; });
  return <VideoView player={player} nativeControls contentFit="contain" style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 14, backgroundColor: c.card2, marginVertical: 6 }} />;
}

function LinkedText({ text }: { text: string }) {
  return <>{splitLinks(text).map((part, index) => part.url
    ? <Text key={index} accessibilityRole="link" style={{ color: LINK_COLOR, textDecorationLine: 'underline' }} onPress={() => { Linking.openURL(part.url!).catch(() => {}); }}>{part.text}</Text>
    : part.text)}</>;
}

export function RichText({ children, color, size, style, selectable, numberOfLines }: { children: string; color?: string; size?: number; style?: any; selectable?: boolean; numberOfLines?: number }) {
  const segs = splitMedia(children);
  if (segs.length === 1 && 'text' in segs[0]) return <T color={color} size={size} style={style} selectable={selectable} numberOfLines={numberOfLines}><LinkedText text={children} /></T>;
  return (
    <View style={style}>
      {segs.map((s, i) => 'text' in s
        ? <T key={i} color={color} size={size} selectable={selectable}><LinkedText text={s.text} /></T>
        : isAudioUrl(s.url) ? <T key={i} color={color} size={size} selectable={selectable}>🎵 {s.url}</T>
        : isVideoUrl(s.url) ? <MediaVideo key={i} url={s.url} /> : <MediaImage key={i} url={s.url} />)}
    </View>
  );
}
