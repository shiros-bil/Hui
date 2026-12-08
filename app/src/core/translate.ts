// Google Translate (public web endpoint translate.googleapis.com, client=gtx). Macros like {{char}} and
// <START> are protected with placeholders so they survive translation unchanged.
import type { FetchFn } from './providers';

const ENDPOINT = 'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t';

/** Two-letter language of the phone (e.g. 'ru', 'en', 'uk'), from the JS engine's locale. */
// Hermes' Intl often reports en-US regardless of the phone, so the OS language comes from expo-localization.
let langCache: string | null = null;
export function deviceLang(): string {
  if (langCache) return langCache;
  let l = '';
  try { l = require('expo-localization').getLocales?.()[0]?.languageCode ?? ''; } catch { /* not in tests */ }
  if (!l) l = 'ru';
  langCache = l.toLowerCase();
  return langCache;
}

/** Cheap check whether text is probably already in `lang` (only reliable for Cyrillic vs Latin scripts). */
export function looksLike(s: string, lang: string): boolean {
  const letters = s.match(/\p{L}/gu) ?? [];
  if (letters.length < 3) return true;
  const cyr = letters.filter((ch) => /[Ѐ-ӿ]/.test(ch)).length / letters.length;
  if (['ru', 'uk', 'be', 'bg', 'sr', 'kk', 'mk'].includes(lang)) return cyr > 0.3;
  if (['en', 'de', 'fr', 'es', 'it', 'pt', 'pl', 'nl', 'tr', 'cs', 'sv', 'da', 'fi', 'no', 'ro', 'hu', 'id', 'vi'].includes(lang)) return lang === 'en' && cyr < 0.05 && /^[\x00-\x7F\u2000-\u206F]*$/.test(s.replace(/\s/g, ' ').slice(0, 400)) ? true : false;
  return false;
}

export function isMostlyCyrillic(s: string): boolean {
  const letters = s.match(/\p{L}/gu) ?? [];
  if (letters.length < 3) return true; // nothing meaningful to translate
  const cyr = letters.filter((ch) => /[Ѐ-ӿ]/.test(ch)).length;
  return cyr / letters.length > 0.3;
}

// Code, styles and scripts are kept whole; then macros and single tags.
const PROTECT = /\/(?:red|blue|green|yellow|purple)\/|```[\s\S]*?```|`[^`\n]+`|<(style|script|svg)\b[\s\S]*?<\/\1\s*>|\{\{[^}]+\}\}|<START>|<\/?[a-zA-Z][^>]*>/gi;

export function protect(text: string): { text: string; tokens: string[] } {
  const tokens: string[] = [];
  return { text: text.replace(PROTECT, (m) => `[[${tokens.push(m) - 1}]]`), tokens };
}

/**
 * Google breaks Markdown around translated text: "* текст *", "** жирный **", "« цитата »", "|| спойлер ||".
 * Pull the markers back onto the words; list bullets ("* пункт") are left alone.
 */
export function fixMarkup(text: string): string {
  return text.split('\n').map((line) => {
    let bullet = /^(\s*(?:[*+-]|\d+[.)])\s+)/.exec(line)?.[1] ?? '';
    // "* Она улыбнулась. *" is broken italics, not a list item: the rest of the line closes it.
    if (/^\s*\*\s/.test(bullet) && ((line.slice(bullet.length).match(/\*/g) ?? []).length % 2 === 1)) bullet = '';
    let t = line.slice(bullet.length);
    t = t.replace(/(\*{1,3}|~~|\|\|)[ \t]*([^*~|\n]*?[^*~|\s])[ \t]*\1(?!\*)/g, (m, mk, body) => (/\p{L}/u.test(body) ? mk + body + mk : m));
    t = t.replace(/«[ \t]+/g, '«').replace(/[ \t]+»/g, '»').replace(/“[ \t]+/g, '“').replace(/[ \t]+”/g, '”');
    t = t.replace(/"[ \t]*([^"\n]*?[^"\s])[ \t]*"/g, '"$1"');
    t = t.replace(/([\p{L}\d*»”"])[ \t]+([.,!?;:…])/gu, '$1$2');
    return bullet + t;
  }).join('\n');
}

export function restore(text: string, tokens: string[]): string {
  return text.replace(/\[\s*\[\s*(\d+)\s*\]\s*\]/g, (m, i) => tokens[Number(i)] ?? m);
}

/** Split on paragraph boundaries into chunks below the endpoint's size limit. */
export function chunk(text: string, max = 1800): string[] {
  const parts = text.split(/(\n+)/);
  const out: string[] = [];
  let cur = '';
  for (const p of parts) {
    if ((cur + p).length > max && cur) { out.push(cur); cur = ''; }
    if (p.length > max) { for (let i = 0; i < p.length; i += max) out.push(p.slice(i, i + max)); continue; }
    cur += p;
  }
  if (cur) out.push(cur);
  return out;
}

// Batch endpoint: many `q=` in one POST, answer is [[translation, srcLang], ...]. Far fewer requests than one
// per string, which keeps Google from rate-limiting the phone's IP (it then answers with a captcha page).
const BATCH = [
  'https://translate.googleapis.com/translate_a/t?client=gtx',
  'https://clients5.google.com/translate_a/t?client=dict-chrome-ex',
];
const MAX_BATCH_CHARS = 4500;

async function postBatch(url: string, items: string[], f: FetchFn): Promise<string[]> {
  const res = await f(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: items.map((q) => 'q=' + encodeURIComponent(q)).join('&'),
  });
  if (!res.ok) throw new Error(`translate HTTP ${res.status}`);
  const raw = await res.text();
  let j: any;
  try { j = JSON.parse(raw); } catch { throw new Error('translate: blocked (captcha)'); }
  const arr: any[] = Array.isArray(j) ? j : [j];
  const out = arr.map((x) => (typeof x === 'string' ? x : Array.isArray(x) ? (typeof x[0] === 'string' ? x[0] : '') : ''));
  if (out.length !== items.length) throw new Error('translate: bad answer');
  return out;
}

async function postSingle(text: string, f: FetchFn, target: string): Promise<string> {
  const res = await f(`${ENDPOINT}&sl=auto&tl=${target}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: 'q=' + encodeURIComponent(text),
  });
  if (!res.ok) throw new Error(`translate HTTP ${res.status}`);
  let j: any;
  try { j = JSON.parse(await res.text()); } catch { throw new Error('translate: blocked (captcha)'); }
  return (j?.[0] ?? []).map((seg: any) => seg?.[0] ?? '').join('');
}

/** Translate plain strings (no macro protection) in as few requests as possible. */
async function rawMany(items: string[], f: FetchFn, target: string): Promise<string[]> {
  const out: string[] = new Array(items.length);
  let group: number[] = [], size = 0;
  const flush = async () => {
    if (!group.length) return;
    const qs = group.map((i) => items[i]);
    let res: string[] | null = null, lastErr: unknown;
    for (const base of BATCH) {
      try { res = await postBatch(`${base}&sl=auto&tl=${target}`, qs, f); break; } catch (e) { lastErr = e; }
    }
    if (!res) { // last resort: old single endpoint, one by one
      res = [];
      for (const q of qs) { try { res.push(await postSingle(q, f, target)); } catch (e) { lastErr = e; res.push(q); } }
      if (res.every((r, k) => r === qs[k])) throw lastErr ?? new Error('translate failed');
    }
    group.forEach((i, k) => { out[i] = res![k] || items[i]; });
    group = []; size = 0;
  };
  for (let i = 0; i < items.length; i++) {
    if (size + items[i].length > MAX_BATCH_CHARS) await flush();
    group.push(i); size += items[i].length;
  }
  await flush();
  return out;
}

/** Translate several texts at once, keeping {{macros}} / <tags> intact. Texts already in `target` pass through. */
export async function translateMany(texts: string[], f: FetchFn, target = 'ru'): Promise<string[]> {
  const pieces: string[] = [];
  const plan: { tokens: string[]; parts: { lead: string; trail: string; idx: number; raw: string }[] }[] = texts.map((text) => {
    if (!text.trim() || looksLike(text, target)) return { tokens: [], parts: [{ lead: '', trail: '', idx: -1, raw: text }] };
    const { text: safe, tokens } = protect(text);
    return {
      tokens,
      parts: chunk(safe).map((part) => {
        if (!part.trim()) return { lead: '', trail: '', idx: -1, raw: part };
        const lead = part.match(/^\s*/)![0], trail = part.match(/\s*$/)![0];
        pieces.push(part.trim());
        return { lead, trail, idx: pieces.length - 1, raw: part };
      }),
    };
  });
  const done = pieces.length ? await rawMany(pieces, f, target) : [];
  return plan.map((p, n) => {
    if (p.parts.length === 1 && p.parts[0].idx === -1 && !p.tokens.length) return texts[n];
    return restore(p.parts.map((x) => (x.idx < 0 ? x.raw : x.lead + fixMarkup(done[x.idx].trim()) + x.trail)).join(''), p.tokens);
  });
}

export async function translateText(text: string, f: FetchFn, target = 'ru'): Promise<string> {
  return (await translateMany([text], f, target))[0];
}

const memo = new Map<string, string>();
const pending = new Map<string, Promise<string>>();
let waiting: { text: string; target: string; f: FetchFn; resolve: (s: string) => void }[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let chain: Promise<void> = Promise.resolve();

/** Cached translation for UI lists: requests made within ~60 ms are sent together. Resolves with the original on failure. */
export function translateCached(text: string, f: FetchFn, target = 'ru'): Promise<string> {
  if (!text || looksLike(text, target)) return Promise.resolve(text);
  const key = target + '|' + text;
  const hit = memo.get(key);
  if (hit !== undefined) return Promise.resolve(hit);
  const p = pending.get(key);
  if (p) return p;
  const pr = new Promise<string>((resolve) => {
    waiting.push({ text, target, f, resolve });
    if (!timer) timer = setTimeout(() => {
      timer = null;
      const batch = waiting; waiting = [];
      chain = chain.then(async () => {
        const byLang = new Map<string, typeof batch>();
        for (const w of batch) byLang.set(w.target, [...(byLang.get(w.target) ?? []), w]);
        for (const [lang, ws] of byLang) {
          let res: string[] | null = null;
          try { res = await translateMany(ws.map((w) => w.text), ws[0].f, lang); } catch { /* keep originals */ }
          ws.forEach((w, i) => {
            const k = lang + '|' + w.text;
            pending.delete(k);
            if (res && res[i] !== w.text) memo.set(k, res[i]);
            w.resolve(res ? res[i] : w.text);
          });
        }
      });
    }, 60);
  });
  pending.set(key, pr);
  return pr;
}

/**
 * Translate a chat message on demand: every line that is not in `target` yet is translated, even when the
 * message as a whole already looks translated (fixes leftovers). Code, styles, scripts, tags and macros stay intact.
 */
export async function translateMessage(text: string, f: FetchFn, target = 'ru'): Promise<string> {
  const { text: safe, tokens } = protect(text);
  const lines = safe.split(/(\n)/);
  const idx: number[] = [];
  lines.forEach((l, i) => {
    const bare = l.replace(/\[\[\d+\]\]/g, ' ');
    if (l === '\n' || !/\p{L}/u.test(bare)) return;
    if (looksLike(bare, target) && (bare.match(/\p{L}/gu) ?? []).length >= 3) return;
    idx.push(i);
  });
  if (!idx.length) return text;
  // Long lines are split so each piece fits the endpoint.
  const pieces: string[] = []; const map: { i: number; parts: number[]; lead: string; trail: string }[] = [];
  for (const i of idx) {
    const l = lines[i]; const lead = l.match(/^\s*/)![0], trail = l.match(/\s*$/)![0];
    const parts = chunk(l.trim(), 1800).map((p) => pieces.push(p) - 1);
    map.push({ i, parts, lead, trail });
  }
  const done = await rawMany(pieces, f, target);
  for (const m of map) lines[m.i] = m.lead + fixMarkup(m.parts.map((k) => done[k].trim()).join(' ')) + m.trail;
  return restore(lines.join(''), tokens);
}
