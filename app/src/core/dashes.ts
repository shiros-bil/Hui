// Removes dashes used as punctuation from a model reply (models love "—" even when told not to).
// Hyphens inside words (кто-то), markdown list markers, number ranges, code, styles, scripts, tags and macros are kept.
import { protect, restore } from './translate';

export function stripDashes(text: string): string {
  if (!/[—–]|\s-\s/.test(text)) return text;
  const { text: safe, tokens } = protect(text);
  let t = safe;
  t = t.replace(/(\d)[ \t]*[—–][ \t]*(?=\d)/g, '$1-'); // 10–20 → 10-20
  t = t.replace(/^([ \t]*(?:>[ \t]*)*(?:[*_]+[ \t]*)?)[—–][ \t]*/gm, '$1'); // dialogue dash at line start
  t = t.replace(/([«"“*_])[ \t]*[—–][ \t]*/g, '$1'); // dash right after an opening quote / asterisk
  t = t.replace(/[ \t]*[—–][ \t]*(?=[ \t]*(?:$|[»"”*_]))/gm, '…'); // trailing dash = broken-off speech
  t = t.replace(/([,.;:!?…])[ \t]*(?:[—–]|-(?=[ \t]))[ \t]*/g, '$1 '); // ", — " → ", "
  t = t.replace(/[ \t]*[—–][ \t]*|[ \t]+-[ \t]+/g, ', '); // a — b, a—b, a - b → a, b
  t = t.replace(/,(\s*,)+/g, ',').replace(/…{2,}/g, '…').replace(/,[ \t]*([.!?…])/g, '$1');
  return restore(t, tokens);
}
