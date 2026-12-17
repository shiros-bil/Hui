// Markdown (CommonMark + GFM) -> sanitized HTML. Sanitization uses an allow-list (js-xss):
// no <script>, no event handlers, no javascript: URLs, no iframes/forms; inline CSS is filtered per property.
import { Marked } from 'marked';
import { FilterXSS, getDefaultWhiteList, type IWhiteList } from 'xss';

const marked = new Marked({ gfm: true, breaks: true });
const markedNoHtml = new Marked({ gfm: true, breaks: true });
markedNoHtml.use({ renderer: { html(tok: any) { return escapeHtml(tok.text ?? tok.raw ?? ''); } } });

/** Links to pictures / GIFs / videos are shown inline. */
export const MEDIA_URL = /https?:\/\/[^\s<>()"'\]]+?\.(gif|png|jpe?g|webp|avif|svg|mp4|webm|mov|m4v|mp3|ogg|oga|wav|m4a|opus|flac)(\?[^\s<>()"'\]]*?)?(?=[.,!?;:]*(?:$|[\s<>()"'\]]))/i;
export const isVideoUrl = (u: string) => /\.(mp4|webm|mov|m4v)(\?|$)/i.test(u);
export const isAudioUrl = (u: string) => /\.(mp3|ogg|oga|wav|m4a|opus|flac)(\?|$)/i.test(u);
function mediaHtml(url: string, alt = '') {
  const u = escapeHtml(url);
  if (isAudioUrl(url)) return `<audio class="media-audio" src="${u}" controls preload="metadata"></audio>`;
  return isVideoUrl(url)
    ? `<video class="media" src="${u}" controls playsinline loop preload="metadata"></video>`
    : `<img class="media" src="${u}" alt="${escapeHtml(alt)}" loading="lazy">`;
}
const mediaRenderer = { image(tok: any) { return /^https?:|^data:image\//i.test(tok.href ?? '') ? mediaHtml(tok.href, tok.text) : escapeHtml(tok.raw ?? ''); } };

const ext = {
  extensions: [{
    name: 'media', level: 'inline',
    start(src: string) { const m = MEDIA_URL.exec(src); return m ? m.index : -1; },
    tokenizer(src: string) {
      const m = MEDIA_URL.exec(src);
      if (!m || m.index !== 0) return undefined;
      return { type: 'media', raw: m[0], url: m[0] };
    },
    renderer(tok: any) { return mediaHtml(tok.url); },
  }, {
    name: 'spoiler', level: 'inline',
    start(src: string) { return src.indexOf('||'); },
    tokenizer(src: string) {
      const m = /^\|\|([^|\n]+?)\|\|/.exec(src);
      if (m) return { type: 'spoiler', raw: m[0], text: m[1] };
      return undefined;
    },
    renderer(tok: any) { return `<span class="spoiler">${escapeHtml(tok.text)}</span>`; },
  }, {
    // Boundary tokens let Markdown parse emphasis before colors are applied to text nodes.
    name: 'color', level: 'inline',
    start(src: string) { const m = /\\?\/[ \t]*(red|blue|green|yellow|purple)[ \t]*\\?\//i.exec(src); return m ? m.index : -1; },
    tokenizer(src: string) {
      const m = /^\\?\/[ \t]*(red|blue|green|yellow|purple)[ \t]*\\?\//i.exec(src);
      return m ? { type: 'color', raw: m[0], color: m[1].toLowerCase() } : undefined;
    },
    renderer(tok: any) { return `<!--airp-color:${tok.color}-->`; },
  }, {
    name: 'math', level: 'inline',
    start(src: string) { return src.indexOf('$'); },
    tokenizer(src: string) {
      const m = /^\$\$([\s\S]+?)\$\$/.exec(src) ?? /^\$([^\s$][^$\n]*?)\$/.exec(src);
      if (m) return { type: 'math', raw: m[0], text: m[1], display: m[0].startsWith('$$') };
      return undefined;
    },
    renderer(tok: any) { return `<span class="math${tok.display ? ' display' : ''}">${escapeHtml(tok.text)}</span>`; },
  }],
};
marked.use(ext as any, { renderer: mediaRenderer } as any);
markedNoHtml.use(ext as any, { renderer: mediaRenderer } as any);

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

const wl: IWhiteList = getDefaultWhiteList();
const common = ['class', 'style', 'title', 'align'];
for (const t of Object.keys(wl)) wl[t] = Array.from(new Set([...(wl[t] ?? []), ...common]));
Object.assign(wl, {
  details: common.concat('open'), summary: common, mark: common, kbd: common, sup: common, sub: common,
  input: ['type', 'checked', 'disabled'], ruby: common, rt: common, rp: common, s: common, del: common, ins: common,
  hr: common, br: [], center: common, figure: common, figcaption: common,
});
(wl as any).audio = ['src', 'controls', 'loop', 'preload', 'class', 'style'];
(wl as any).video = ['src', 'controls', 'playsinline', 'loop', 'muted', 'autoplay', 'preload', 'poster', 'class', 'style', 'width', 'height'];
(wl as any).source = ['src', 'type'];
(wl as any).img = Array.from(new Set([...((wl as any).img ?? []), 'loading']));

const sanitizer = new FilterXSS({
  whiteList: wl,
  stripIgnoreTag: false, // unknown tags are shown escaped, not executed
  stripIgnoreTagBody: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'noscript', 'template'],
  onTagAttr(tag, name, value) {
    if (tag === 'input' && name === 'type') return value === 'checkbox' ? 'type="checkbox"' : '';
    return undefined;
  },
  safeAttrValue(tag, name, value, cssFilter) {
    if ((name === 'href' || name === 'src')) {
      const v = value.trim();
      if (!/^(https?:|data:image\/(png|jpe?g|gif|webp|avif|svg\+xml);|#|mailto:)/i.test(v)) return '';
      return escapeHtml(v);
    }
    if (name === 'style') {
      const css = cssFilter.process(value);
      if (/url\s*\(|expression|@import|position\s*:\s*fixed/i.test(css)) return '';
      return css;
    }
    return escapeHtml(value);
  },
});

export function sanitizeHtml(html: string): string { return sanitizer.process(html); }

/** Does this message carry author HTML that needs scripts/styles/controls (menus, tabs, status panels…)? */
export function isInteractive(src: string): boolean {
  const s = src.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  return /<script[\s>]|<style[\s>]|<(button|input|select|textarea|canvas|svg|form)\b|\son[a-z]+\s*=\s*["']/i.test(s);
}

/**
 * Content that the plain sanitized renderer can't show faithfully — scripts and controls, but also SVG, video/audio
 * with their own attributes, <picture>/<source>, CSS images (url(...)), SVG data images. It goes to the sandboxed frame.
 */
export function needsFrame(src: string): boolean {
  if (isInteractive(src)) return true;
  const s = src.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  return /<(svg|audio|video|picture|source|math)\b|url\s*\(|<img\b[^>]*\bsrc\s*=\s*["']?data:image\/svg/i.test(s);
}

/** HTML for the sandboxed frame; without scripts allowed, author JS is removed (the frame still isolates everything). */
export function renderFrameHtml(src: string, scripts: boolean): string {
  const h = renderMarkdownRaw(src);
  if (scripts) return h;
  return h.replace(/<script\b[\s\S]*?<\/script\s*>/gi, '').replace(/<script\b[^>]*>/gi, '').replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '').replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1="#"');
}

/** Markdown → HTML WITHOUT sanitizing. Only for the sandboxed author frame (scripts there cannot reach the app). */
/** Wrap text nodes rather than whole Markdown fragments, so spans never cross strong/p/block boundaries. */
function decorateColors(html: string): string {
  const remaining: Record<string, number> = {};
  for (const match of html.matchAll(/<!--airp-color:(red|blue|green|yellow|purple)-->/g)) remaining[match[1]] = (remaining[match[1]] ?? 0) + 1;
  let color: string | null = null;
  let literalDepth = 0;
  return html.replace(/<!--airp-color:(red|blue|green|yellow|purple)-->|<!--[\s\S]*?-->|<[^>]*>|[^<]+|</g, (part, boundary: string | undefined) => {
    if (boundary) {
      remaining[boundary]--;
      if (color === boundary) color = null;
      else if (remaining[boundary] > 0) color = boundary;
      return '';
    }
    if (part.startsWith('<')) {
      if (/^<(code|pre|script|style)\b/i.test(part)) literalDepth++;
      else if (/^<\/(code|pre|script|style)\s*>/i.test(part)) literalDepth = Math.max(0, literalDepth - 1);
      return part;
    }
    return color && !literalDepth && part.trim() ? `<span class="clr clr-${color}">${part}</span>` : part;
  });
}

export function renderMarkdownRaw(src: string): string {
  return decorateColors(marked.parse(src, { async: false }) as string);
}

export function renderMarkdown(src: string, allowHtml = true): string {
  const html = (allowHtml ? marked : markedNoHtml).parse(src, { async: false }) as string;
  return sanitizeHtml(decorateColors(html))
    .replace(/<blockquote>\s*<p>✓ Выбрано: ([\s\S]*?)<\/p>\s*<\/blockquote>/g, (_all, action: string) => `<div class="blitz-result"><span class="blitz-result-icon" aria-hidden="true">✓</span><div class="blitz-result-body"><span class="blitz-result-label">ВЫБРАНО</span><div class="blitz-result-action">${action}</div></div></div>`)
    .replace(/<blockquote>\s*<p>⏱ Не успел среагировать<\/p>\s*<\/blockquote>/g, '<div class="blitz-result blitz-expired"><span class="blitz-result-icon" aria-hidden="true">⌛</span><div class="blitz-result-body"><span class="blitz-result-label">ВРЕМЯ ВЫШЛО</span><div class="blitz-result-action">Не успел среагировать</div></div></div>');
}
