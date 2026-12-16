export const LINK_COLOR = '#4D9FFF';

export function webUrl(value: string): string | undefined {
  try {
    const url = new URL(value.trim());
    return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined;
  } catch { return undefined; }
}

export interface InlineLink { text: string; url?: string }

export function splitLinks(text: string): InlineLink[] {
  const result: InlineLink[] = [];
  const pattern = /\[([^\]\n]+)\]\((https?:\/\/[^\s]+?)(?:\s+"[^"]*")?\)|https?:\/\/[^\s<>"\u0000-\u001f]+/gi;
  let previous = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index!;
    if (start > previous) result.push({ text: text.slice(previous, start) });
    const target = match[2] ?? match[0].replace(/[.,!?;:]+$/, '');
    const label = match[1] ?? target;
    const url = webUrl(target);
    result.push({ text: url ? label : match[0], url });
    if (!match[1] && target.length < match[0].length) result.push({ text: match[0].slice(target.length) });
    previous = start + match[0].length;
  }
  if (previous < text.length) result.push({ text: text.slice(previous) });
  return result.length ? result : [{ text }];
}
