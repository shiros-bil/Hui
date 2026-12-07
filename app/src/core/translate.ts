// Google Translate (public web endpoint translate.googleapis.com, client=gtx). Macros like {{char}} and
// <START> are protected with placeholders so they survive translation unchanged.
import type { FetchFn } from './providers';

const ENDPOINT = 'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t';

export function isMostlyCyrillic(s: string): boolean {
  const letters = s.match(/\p{L}/gu) ?? [];
  if (letters.length < 3) return true; // nothing meaningful to translate
  const cyr = letters.filter((ch) => /[Ѐ-ӿ]/.test(ch)).length;
  return cyr / letters.length > 0.3;
}

const PROTECT = /\{\{[^}]+\}\}|<START>|<\/?[a-zA-Z][^>]*>/g;

export function protect(text: string): { text: string; tokens: string[] } {
  const tokens: string[] = [];
  return { text: text.replace(PROTECT, (m) => `[[${tokens.push(m) - 1}]]`), tokens };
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

export async function translateText(text: string, f: FetchFn, target = 'ru'): Promise<string> {
  if (!text.trim() || isMostlyCyrillic(text)) return text;
  const { text: safe, tokens } = protect(text);
  let out = '';
  for (const part of chunk(safe)) {
    if (!part.trim()) { out += part; continue; }
    const lead = part.match(/^\s*/)![0], trail = part.match(/\s*$/)![0];
    const res = await f(`${ENDPOINT}&sl=auto&tl=${target}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: 'q=' + encodeURIComponent(part),
    });
    if (!res.ok) throw new Error(`translate HTTP ${res.status}`);
    const j = await res.json();
    const t = (j?.[0] ?? []).map((seg: any) => seg?.[0] ?? '').join('');
    out += lead + t.trim() + trail;
  }
  return restore(out, tokens);
}

const memo = new Map<string, string>();
const queue: (() => Promise<void>)[] = [];
let running = 0;
function pump() {
  while (running < 4 && queue.length) {
    const job = queue.shift()!;
    running++;
    job().finally(() => { running--; pump(); });
  }
}

/** Cached, concurrency-limited translation for UI lists. Resolves with the original text on failure. */
export function translateCached(text: string, f: FetchFn): Promise<string> {
  if (!text || isMostlyCyrillic(text)) return Promise.resolve(text);
  const hit = memo.get(text);
  if (hit !== undefined) return Promise.resolve(hit);
  const p = pending.get(text);
  if (p) return p;
  const pr = new Promise<string>((resolve) => {
    queue.push(async () => {
      try { const t = await translateText(text, f); memo.set(text, t); resolve(t); } catch { resolve(text); } finally { pending.delete(text); }
    });
    pump();
  });
  pending.set(text, pr);
  return pr;
}
const pending = new Map<string, Promise<string>>();
