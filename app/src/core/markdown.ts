// Markdown (CommonMark + GFM) -> sanitized HTML. Sanitization uses an allow-list (js-xss):
// no <script>, no event handlers, no javascript: URLs, no iframes/forms; inline CSS is filtered per property.
import { Marked } from 'marked';
import { FilterXSS, getDefaultWhiteList, type IWhiteList } from 'xss';

const marked = new Marked({ gfm: true, breaks: true });
const markedNoHtml = new Marked({ gfm: true, breaks: true });
markedNoHtml.use({ renderer: { html(tok: any) { return escapeHtml(tok.text ?? tok.raw ?? ''); } } });

const ext = {
  extensions: [{
    name: 'spoiler', level: 'inline',
    start(src: string) { return src.indexOf('||'); },
    tokenizer(src: string) {
      const m = /^\|\|([^|\n]+?)\|\|/.exec(src);
      if (m) return { type: 'spoiler', raw: m[0], text: m[1] };
      return undefined;
    },
    renderer(tok: any) { return `<span class="spoiler">${escapeHtml(tok.text)}</span>`; },
  }, {
    // Colored text: /blue/text/blue/ — the closing tag must repeat the color, so normal slashes are safe.
    name: 'color', level: 'inline',
    start(src: string) { const m = /\/(red|blue|green|yellow|purple)\//i.exec(src); return m ? m.index : -1; },
    tokenizer(this: any, src: string) {
      const m = /^\/(red|blue|green|yellow|purple)\/([\s\S]+?)\/\1\//i.exec(src);
      if (!m || /\n\s*\n/.test(m[2])) return undefined;
      return { type: 'color', raw: m[0], color: m[1].toLowerCase(), tokens: this.lexer.inlineTokens(m[2]) };
    },
    renderer(this: any, tok: any) { return `<span class="clr clr-${tok.color}">${this.parser.parseInline(tok.tokens)}</span>`; },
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
marked.use(ext as any);
markedNoHtml.use(ext as any);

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
delete (wl as any).audio; delete (wl as any).video;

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
      if (!/^(https?:|data:image\/(png|jpe?g|gif|webp);|#|mailto:)/i.test(v)) return '';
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

export function renderMarkdown(src: string, allowHtml = true): string {
  const html = (allowHtml ? marked : markedNoHtml).parse(src, { async: false }) as string;
  return sanitizeHtml(html);
}
