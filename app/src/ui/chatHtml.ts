// Isolated transcript document for the WebView. Message HTML is pre-sanitized on the RN side; the CSP forbids any
// network fetch/XHR and forms. Author HTML/CSS/JS (interactive menus, status panels) is rendered in sandboxed srcdoc
// frames with an opaque origin: no access to this page, storage, network or the app bridge, whose messages carry a
// token only this page's script knows. The page only receives rendered HTML and posts back {type, id, t} UI events.
import type { Theme } from './kit';

/** Palette for /color/…/color/ text, tuned per theme for contrast. */
function clrCss(c: { bg: string }) {
  const dark = parseInt(c.bg.replace('#', '').slice(0, 2), 16) < 0x80;
  const p = dark
    ? { red: '#FF6B6B', blue: '#5AA9FF', green: '#5EE08A', yellow: '#FFD75E', purple: '#C08BFF' }
    : { red: '#D32F2F', blue: '#1565C0', green: '#2E7D32', yellow: '#B26A00', purple: '#7B1FA2' };
  return Object.entries(p).map(([k, v]) => `.clr-${k}{color:${v}}`).join('\n') + '\n.clr *{color:inherit}';
}

/** Theme CSS shared by the chat and by standalone HTML blocks. */
function baseCss(c: Theme, fs: number, bubbles: boolean) {
  return `*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;padding:0;background:${c.bg};color:${c.text};font:${fs}px/1.55 -apple-system,Roboto,"Segoe UI",sans-serif;overflow-wrap:anywhere}
#list{padding:14px 16px 28px}
.m{margin:0 0 22px;animation:in .25s cubic-bezier(.2,.8,.2,1)}
@keyframes in{from{opacity:0;transform:translateY(6px)}to{opacity:1}}
.m.user{display:flex;flex-direction:column;align-items:flex-end}
.av{width:26px;height:26px;border-radius:9px;background:${c.card2};flex:0 0 26px;object-fit:cover;display:flex;align-items:center;justify-content:center;color:${c.sub};font-weight:600;font-size:.75em}
.m.ai .b{${bubbles ? `background:${c.card};border-radius:18px;padding:12px 14px;` : ''}}
.m.user .b{max-width:86%;background:${c.card2};border-radius:20px 20px 6px 20px;padding:9px 14px}
.n{font-size:.8em;color:${c.sub};margin:0 0 8px;display:flex;gap:8px;align-items:center;font-weight:600;letter-spacing:.2px}
.m.excluded{opacity:.4}
.c p{margin:.35em 0}.c>:first-child{margin-top:0}.c>:last-child{margin-bottom:0}
.c em{color:${c.sub};font-style:italic}
.c strong{font-weight:650}
.c q,.c .q{color:${c.text}}
.c a[href]{color:#4D9FFF!important;text-decoration:underline!important}
.c img{max-width:100%;border-radius:10px}
.c .media{display:block;max-width:100%;max-height:420px;border-radius:14px;margin:6px 0;background:#0002}
.c .media-audio{display:block;width:100%;margin:6px 0}
.c svg{max-width:100%}
.c video{max-width:100%}
.c pre{background:#0d0d0d;border:1px solid ${c.border};border-radius:10px;padding:10px;overflow:auto;font-size:.88em}
.c code{font-family:ui-monospace,Menlo,monospace;font-size:.9em;background:${c.card2};padding:1px 4px;border-radius:5px}
.c pre code{background:none;padding:0}
.blitz-result{display:flex;align-items:center;gap:11px;margin:14px 0;padding:12px;border:1px solid ${c.border};border-radius:15px;background:${c.card2}}
.blitz-result-icon{display:flex;align-items:center;justify-content:center;flex:0 0 30px;height:30px;border:1px solid ${c.border};border-radius:10px;background:${c.card};color:${c.text};font-size:16px}
.blitz-result-body{min-width:0;flex:1}
.blitz-result-label{display:block;font-size:10px;letter-spacing:1.3px;color:${c.sub};font-weight:600;margin-bottom:4px}
.blitz-result-action{font-size:.9em;line-height:1.45;color:${c.text}}
.c blockquote{margin:.4em 0;padding:.1em .8em;border-left:3px solid ${c.dim};color:${c.sub}}
${clrCss(c)}
.atts{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px;margin:0 0 6px}
.atts img{max-width:180px;max-height:220px;border-radius:14px;object-fit:cover;border:1px solid ${c.border}}
.m.ai .atts{justify-content:flex-start;margin:12px 0 0}
.atts .af{display:flex;align-items:center;gap:14px;width:100%;min-height:80px;max-width:100%;padding:16px 18px;text-align:left;font:inherit;cursor:pointer;background:${c.card2};border:1px solid ${c.border};border-radius:20px;color:${c.text};appearance:none;-webkit-appearance:none;transition:opacity .15s,background .15s}
.atts .af:active{opacity:.65}
.atts .af-icon{display:flex;align-items:center;justify-content:center;flex:0 0 34px;height:38px;border-radius:9px;background:#4D9FFF0D;color:#7BB5E8}
.atts .af-info{display:flex;flex-direction:column;gap:4px;flex:1;min-width:0}
.atts .af-name{font-size:1em;font-weight:600;line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.atts .af-type{font-size:.82em;line-height:1.3;color:${c.sub}}
.atts .af-save{display:flex;align-items:center;justify-content:center;flex:0 0 28px;height:34px;color:${c.text}}
.atts .af svg{display:block;width:22px;height:22px}
.c details.think{margin:0 0 .6em;border:1px solid ${c.border};border-radius:14px;padding:.35em .8em;color:${c.sub};font-size:.9em;background:${c.card2}}
.c details.think>summary{cursor:pointer;font-weight:600;color:${c.dim};list-style:none}
.c details.think>summary::before{content:"◆ ";font-size:.8em}
.c details.think[open]>summary{margin-bottom:.4em}
.c details.think.live{border-color:${c.sub}55}
.c details.think.live>summary::after{content:"";display:inline-block;width:1.2em;text-align:left;animation:thd 1.2s steps(4) infinite}
@keyframes thd{0%{content:""}25%{content:"."}50%{content:".."}75%{content:"..."}}
.c details.think.live .thb{max-height:38vh;overflow-y:auto;overscroll-behavior:contain}
.c table{border-collapse:collapse;display:block;overflow:auto;max-width:100%}
.c th,.c td{border:1px solid ${c.border};padding:4px 8px}
.c hr{border:none;border-top:1px solid ${c.border}}
.c h1,.c h2,.c h3{margin:.5em 0 .3em;line-height:1.25}
.spoiler{background:${c.text};color:transparent;border-radius:4px;cursor:pointer;transition:.2s}
.spoiler.open{background:${c.card2};color:${c.text}}
.math.display{display:block;text-align:center;margin:.5em 0}
.sw{display:inline-flex;align-items:center;gap:2px;margin-top:10px;color:${c.sub};font-size:.78em;user-select:none;border:1px solid ${c.border};border-radius:999px;padding:0 4px}
.sw span{padding:3px 6px}
.sw .a{font-size:1.25em;padding:0 8px;color:${c.text}}
.ft{display:flex;align-items:center;gap:8px;margin-top:8px}
.meta{font-size:.72em;color:${c.dim};letter-spacing:.2px;user-select:none}
.ft .sw{margin-top:0}
.m.user .ft{justify-content:flex-end;margin-top:4px}
.dots{display:inline-flex;align-items:center;justify-content:center;width:34px;height:26px;border-radius:13px;color:${c.sub};font-size:1.1em;letter-spacing:1px;user-select:none;border:1px solid transparent}
.dots.tr{font-size:.78em;letter-spacing:0;width:auto;padding:0 8px;font-weight:600}
.dots.tr.on{color:${c.text};border-color:${c.border}}
.dots.tr.busy{animation:trp 1s ease-in-out infinite}
@keyframes trp{50%{opacity:.3}}
.dots:active{background:${c.card2};border-color:${c.border}}
#down{position:fixed;right:14px;bottom:14px;width:42px;height:42px;border-radius:21px;background:${c.card};border:1px solid ${c.border};color:${c.text};display:flex;align-items:center;justify-content:center;font-size:20px;box-shadow:0 6px 18px rgba(0,0,0,.45);opacity:0;transform:translateY(12px) scale(.9);pointer-events:none;transition:opacity .2s,transform .2s}
#down.on{opacity:1;transform:none;pointer-events:auto}
.cursor::after{content:"▍";animation:blink 1s infinite;color:${c.sub}}
@keyframes blink{50%{opacity:0}}
.pin{font-size:.85em}
.c iframe.ifr{display:block;width:100%;border:0;height:24px;background:transparent;overflow:hidden}
`;
}

/** JS for sandboxed author frames (frameDoc/fillC/post + resize & link relay). */
function frameRuntime(nonce: string, frameCss: string, onResize: string) {
  return `  var TOKEN=${JSON.stringify(nonce)};
  function post(o){o.t=TOKEN;window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(o));}
  // Author HTML/CSS/JS runs in a sandboxed frame (own opaque origin: no access to this page, the app bridge token,
  // storage or network). The frame only reports its height and asks to open links.
  var FCSS=${JSON.stringify(frameCss).replace(/</g, '\\u003c')};
  function shim(ID){
    var mem={},st={getItem:function(k){return Object.prototype.hasOwnProperty.call(mem,k)?mem[k]:null},setItem:function(k,v){mem[k]=String(v)},removeItem:function(k){delete mem[k]},clear:function(){mem={}},key:function(i){return Object.keys(mem)[i]||null}};
    Object.defineProperty(st,'length',{get:function(){return Object.keys(mem).length}});
    try{window.localStorage.length}catch(e){try{Object.defineProperty(window,'localStorage',{value:st,configurable:true});Object.defineProperty(window,'sessionStorage',{value:st,configurable:true})}catch(_){}}
    var last=-1;function size(){var r=document.getElementById('r');if(!r)return;var h=Math.ceil(r.getBoundingClientRect().height);if(h!==last){last=h;parent.postMessage({__airp:'h',id:ID,h:h},'*');}}
    document.addEventListener('DOMContentLoaded',function(){size();try{new ResizeObserver(size).observe(document.getElementById('r'))}catch(e){setInterval(size,400)}});
    window.addEventListener('load',size);
    // Card -> AI: a hidden request, only from a real tap (no auto-send loops).
    var send=function(t){t=String(t==null?'':t).slice(0,8000);if(!t.trim())return false;var ua=navigator.userActivation;if(ua&&!ua.isActive)return false;parent.postMessage({__airp:'ai',id:ID,text:t},'*');return true;};
    window.sendToAI=send;window.AIRP={send:send};
    window.triggerSlash=function(c){var t=String(c||'').replace(/\\|\\s*\\/trigger\\s*$/i,'').replace(/^\\s*\\/(send|sendas\\s+\\S+|sys|gen)\\s+/i,'');return send(t);};
    document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[href]');if(!a)return;var h=a.getAttribute('href')||'';if(h.charAt(0)==='#'||/^javascript:/i.test(h))return;e.preventDefault();parent.postMessage({__airp:'link',id:ID,href:h},'*');},true);
  }
  function frameDoc(id,raw){return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+FCSS+'</style><script>('+shim.toString()+')('+JSON.stringify(id)+')<\\/script></head><body><div id="r" class="c">'+raw+'</div></body></html>';}
  function fillC(cc,m){
    if(m.frame==null){
      var live=cc.querySelector('.think.live');
      if(m.streaming && live && cc.children.length===1){
        var next=document.createElement('template');
        next.innerHTML=m.html;
        var nextBody=next.content.querySelector('.think.live .thb');
        var body=live.querySelector('.thb');
        if(body && nextBody && next.content.children.length===1){
          body.innerHTML=nextBody.innerHTML;
          return;
        }
      }
      cc.innerHTML=m.html;
      return;
    }
    cc.innerHTML='';var f=document.createElement('iframe');f.className='ifr';f.setAttribute('sandbox','allow-scripts');f.setAttribute('scrolling','no');f.setAttribute('loading','eager');f.setAttribute('allow','autoplay; fullscreen');f.setAttribute('allowfullscreen','');f.setAttribute('data-fid',m.id);
    f.srcdoc=frameDoc(m.id,m.frame);cc.appendChild(f);
  }
  window.addEventListener('message',function(e){
    var d=e.data;if(!d||typeof d!=='object'||!d.__airp)return;
    var f=document.querySelector('iframe.ifr[data-fid="'+String(d.id).replace(/"/g,'')+'"]');if(!f||e.source!==f.contentWindow)return;
    if(d.__airp==='h'){var near=document.body.scrollHeight-(window.innerHeight+window.scrollY)<140;f.style.height=Math.max(0,Math.min(20000,+d.h||0))+'px';${onResize}}
    else if(d.__airp==='link')post({type:'link',href:String(d.href)});
    else if(d.__airp==='ai'){var now=Date.now();if(now-(window.__aiT||0)<1500)return;window.__aiT=now;post({type:'ai',id:String(d.id),text:String(d.text||'').slice(0,8000)});}
  });
`;
}

export function chatShell(c: Theme, fontScale: number, bubbles: boolean, nonce: string, customCss: string) {
  const fs = Math.round(15 * fontScale);
  const css = baseCss(c, fs, bubbles);
  // Base look for author HTML frames: same fonts/colors as a message, transparent page.
  const frameCss = css + 'html,body{background:transparent!important;overflow:hidden}#r{display:flow-root}';
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data: blob:; media-src https: data: blob:; style-src 'unsafe-inline' https:; font-src https: data:; script-src 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://unpkg.com https://code.jquery.com; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/highlight.js@11.10.0/styles/github-dark.min.css">
<style>
${css}${customCss}
</style></head><body><div id="list"></div><div id="down" aria-label="down">↓</div>
<script nonce="${nonce}" src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"></script>
<script nonce="${nonce}" src="https://cdn.jsdelivr.net/npm/highlight.js@11.10.0/highlight.min.js"></script>
<script nonce="${nonce}">
(function(){
  var list=document.getElementById('list'), avatars={}, cache={}, shapes={}, atts={};
${frameRuntime(nonce, frameCss, 'if(near)window.scrollTo(0,document.body.scrollHeight);updDown();')}  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]});}
  function enhance(el){
    if(window.hljs) el.querySelectorAll('pre code').forEach(function(b){try{hljs.highlightElement(b)}catch(e){}});
    if(window.katex) el.querySelectorAll('.math').forEach(function(m){try{katex.render(m.textContent,m,{throwOnError:false,displayMode:m.classList.contains('display')})}catch(e){}});
  }
  function node(m){
    var d=document.createElement('div');
    d.className='m '+(m.role==='user'?'user':'ai')+(m.excluded?' excluded':'');d.id='m-'+m.id;
    var av=avatars[m.avatarKey];
    var avh=av?'<img class="av" src="'+esc(av)+'">':'<div class="av">'+esc((m.name||'?').slice(0,1).toUpperCase())+'</div>';
    var sw=(m.swipes>1||(m.canSwipe&&!m.streaming))&&m.role!=='user'?'<div class="sw"><span class="a" data-act="swl">‹</span><span>'+(m.si+1)+'/'+m.swipes+'</span><span class="a" data-act="swr">›</span></div>':'';
    var ft='<div class="ft">'+(m.role==='user'?'':sw)+(m.meta&&m.role==='user'?'<span class="meta">'+esc(m.meta)+'</span>':'')+(m.streaming||m.role!=='assistant'?'':'<span class="dots tr'+(m.trb?' busy':'')+(m.tro?' on':'')+'" data-act="tr">文A</span>')+'<span class="dots" data-act="menu">•••</span>'+(m.meta&&m.role!=='user'?'<span class="meta">'+esc(m.meta)+'</span>':'')+'</div>';
    var flags=(m.pinned?' <span class="pin">📌</span>':'')+(m.excluded?' <span class="pin">⊘</span>':'');
    if(m.att!==undefined) atts[m.id]=m.att;
    var ah=atts[m.id]?'<div class="atts">'+atts[m.id]+'</div>':'';
    if(m.role==='user') d.innerHTML=ah+(m.html.trim()?'<div class="b"><div class="c">'+m.html+'</div></div>':'')+(flags?'<div class="n" style="margin:4px 4px 0">'+flags+'</div>':'')+ft;
    else d.innerHTML='<div class="n">'+avh+'<span>'+esc(m.name)+'</span>'+flags+'</div><div class="b"><div class="c'+(m.streaming?' cursor':'')+'">'+m.html+'</div></div>'+ah+ft;
    if(m.frame!=null){var c0=d.querySelector('.c');if(c0)fillC(c0,m);}
    enhance(d);
    return d;
  }
  window.setAvatars=function(a){avatars=a;};
  // Lightweight update for the currently streaming answer: only its HTML changes, so the rest of the
  // transcript and its controls stay untouched while tokens arrive.
  window.stream=function(id,html){
    var ex=document.getElementById('m-'+id);var cc=ex&&ex.querySelector('.c');if(!cc)return false;
    var box=cc.querySelector('.think.live .thb');var top=box?box.scrollTop:0;var atEnd=box?box.scrollHeight-box.clientHeight-box.scrollTop<8:false;
    fillC(cc,{id:id,html:html,frame:null,streaming:true});
    var nb=cc.querySelector('.think.live .thb');if(nb&&box){nb.scrollTop=atEnd?nb.scrollHeight:top;}
    return true;
  };
  window.render=function(msgs,scroll){
    var ids={}, thoughts=new Map();
    list.querySelectorAll('.think.live .thb').forEach(function(box){
      thoughts.set(box.closest('.m').id,{
        top:box.scrollTop,
        atEnd:box.scrollHeight-box.clientHeight-box.scrollTop<8,
        open:box.parentElement.open
      });
    });
    msgs.forEach(function(m,i){
      ids[m.id]=1;
      var key=m.html+'|'+(m.frame==null?'':'F'+m.frame)+'|'+m.si+'|'+m.swipes+'|'+m.pinned+'|'+m.excluded+'|'+m.streaming+'|'+m.canSwipe+'|'+(m.trb?1:0)+(m.tro?1:0)+'|'+(m.att||'');
      var shape=m.si+'|'+m.swipes+'|'+m.pinned+'|'+m.excluded+'|'+m.streaming+'|'+m.canSwipe+'|'+(m.att!==undefined?'a':'')+'|'+(m.meta||'')+'|'+(m.trb?1:0)+(m.tro?1:0)+'|'+(m.att||'');
      var ex=document.getElementById('m-'+m.id);
      if(ex&&cache[m.id]===key&&ex===list.children[i]) return;
      // Only the text changed (streaming): update it in place, no node swap → no flicker, avatar not reloaded.
      if(ex&&ex===list.children[i]&&shapes[m.id]===shape){var cc=ex.querySelector('.c');if(cc){fillC(cc,m);cache[m.id]=key;if(!m.streaming)enhance(cc);return;}}
      cache[m.id]=key;shapes[m.id]=shape;
      var n=node(m);
      if(ex) list.replaceChild(n,ex); else if(list.children[i]) list.insertBefore(n,list.children[i]); else list.appendChild(n);
    });
    Array.prototype.slice.call(list.children).forEach(function(c){if(!ids[c.id.slice(2)]) list.removeChild(c);});
    // Only jump when asked (opening the chat, sending a message) — never follow the stream on its own.
    list.querySelectorAll('.think .thb').forEach(function(box){
      var previous=thoughts.get(box.closest('.m').id);
      if(previous) box.parentElement.open=previous.open;
      if(box.parentElement.open && (previous || box.parentElement.classList.contains('live'))) {
        box.scrollTop=previous && !previous.atEnd ? previous.top : box.scrollHeight;
      }
    });
    if(scroll) window.scrollTo(0,document.body.scrollHeight);
    updDown();
  };
  var down=document.getElementById('down');
  function updDown(){var far=document.body.scrollHeight-(window.innerHeight+window.scrollY)>240;down.classList.toggle('on',far);}
  window.addEventListener('scroll',updDown,{passive:true});
  down.addEventListener('click',function(){window.scrollTo({top:document.body.scrollHeight,behavior:'smooth'});});
  var tx=0,ty=0,tid=null,lp=null,moved=false;
  document.addEventListener('click',function(e){
    var t=e.target;
    if(t.classList&&t.classList.contains('spoiler')){t.classList.toggle('open');return;}
    var a=t.closest&&t.closest('a'); if(a){e.preventDefault();post({type:'link',href:a.getAttribute('href')});return;}
    var control=t.closest&&t.closest('[data-act]');
    var act=control&&control.getAttribute('data-act');
    var m=t.closest&&t.closest('.m'); if(!m) return;
    var id=m.id.slice(2);
    if(act==='file'){post({type:'file',id:id,attachmentId:control.getAttribute('data-attachment')});return;}
    if(act==='swl') post({type:'swipe',id:id,dir:-1}); else if(act==='swr') post({type:'swipe',id:id,dir:1}); else if(act==='menu') post({type:'menu',id:id}); else if(act==='tr') post({type:'tr',id:id});
  });
  document.addEventListener('touchstart',function(e){var m=e.target.closest&&!e.target.closest('.thb')&&e.target.closest('.m');tid=m?m.id.slice(2):null;tx=e.touches[0].clientX;ty=e.touches[0].clientY;moved=false;
},{passive:true});
  document.addEventListener('touchmove',function(e){var dx=e.touches[0].clientX-tx,dy=e.touches[0].clientY-ty;if(Math.abs(dx)>10||Math.abs(dy)>10){moved=true;clearTimeout(lp);}},{passive:true});
  document.addEventListener('touchend',function(e){clearTimeout(lp);if(!tid)return;var dx=e.changedTouches[0].clientX-tx,dy=e.changedTouches[0].clientY-ty;
    if(Math.abs(dx)>70&&Math.abs(dy)<40){post({type:'swipe',id:tid,dir:dx<0?1:-1});}});
  post({type:'ready'});
})();
</script></body></html>`;
}

/**
 * Standalone document for one block of card text (description, greeting, creator notes): sanitized HTML, or the
 * sandboxed author frame when the text has scripts/controls. Reports its height so the RN view can size itself.
 */
export function blockDoc(c: Theme, fontScale: number, nonce: string, color: string, content: { html: string; frame?: string }) {
  const fs = Math.round(15 * fontScale);
  const css = baseCss(c, fs, false) + `html,body{background:transparent!important;color:${color};overflow:hidden}#r{display:flow-root}`;
  const frameCss = css;
  const M = JSON.stringify({ id: 'b', html: content.html, frame: content.frame ?? null }).replace(/<\//g, '<\\/');
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data: blob:; media-src https: data: blob:; style-src 'unsafe-inline' https:; font-src https: data:; script-src 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://unpkg.com https://code.jquery.com; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'">
<style>${css}</style></head><body><div id="r" class="c"></div>
<script>
(function(){
${frameRuntime(nonce, frameCss, 'size();')}
  var r=document.getElementById('r'), last=-1;
  function size(){var h=Math.ceil(r.getBoundingClientRect().height);if(h!==last){last=h;post({type:'h',h:h});}}
  fillC(r, ${M});
  document.addEventListener('click',function(e){var t=e.target;if(t.classList&&t.classList.contains('spoiler')){t.classList.toggle('open');return;}var a=t.closest&&t.closest('a');if(a){e.preventDefault();post({type:'link',href:a.getAttribute('href')});}});
  try{new ResizeObserver(size).observe(r)}catch(e){setInterval(size,400)}
  window.addEventListener('load',size);size();
})();
</script></body></html>`;
}
