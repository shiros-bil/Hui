// Lorebook / World Info engine (SillyTavern-compatible semantics).
import type { LoreEntry, Lorebook, LoreLogic, LorePosition } from './types';
import { estimateTokens, parseRegexLiteral, uid } from './util';

export interface ActivatedEntry { entry: LoreEntry; book: string; reason: string }

function escapeRe(s: string) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

export function keyMatches(key: string, text: string, e: Pick<LoreEntry, 'caseSensitive' | 'matchWholeWords'>): boolean {
  const k = key.trim();
  if (!k) return false;
  const re = parseRegexLiteral(k);
  if (re) { re.lastIndex = 0; return re.test(text); }
  const flags = e.caseSensitive ? '' : 'i';
  if (e.matchWholeWords) {
    // Unicode-aware word boundary (works for Cyrillic too).
    return new RegExp(`(?<![\\p{L}\\p{N}_])${escapeRe(k)}(?![\\p{L}\\p{N}_])`, flags + 'u').test(text);
  }
  return e.caseSensitive ? text.includes(k) : text.toLowerCase().includes(k.toLowerCase());
}

function secondaryOk(e: LoreEntry, text: string): boolean {
  const keys = e.secondaryKeys.filter((k) => k.trim());
  if (!e.selective || keys.length === 0) return true;
  const hits = keys.map((k) => keyMatches(k, text, e));
  const logic: LoreLogic = e.selectiveLogic;
  switch (logic) {
    case 'AND_ANY': return hits.some(Boolean);
    case 'AND_ALL': return hits.every(Boolean);
    case 'NOT_ANY': return !hits.some(Boolean);
    case 'NOT_ALL': return !hits.every(Boolean);
  }
}

export interface ScanOptions {
  messages: string[]; // oldest -> newest
  books: Lorebook[];
  extraText?: string; // e.g. character description when scanning it is enabled
  charsPerToken?: number;
  random?: () => number;
  maxRecursion?: number;
}

/**
 * Activation algorithm:
 * 1. take last N messages (per-book/per-entry scan depth); 2. scan; 3. primary key match;
 * 4. secondary logic + probability; 5. sort by priority; 6. apply token budget;
 * 7. optional recursive scan over activated content.
 */
export function activateLore(opts: ScanOptions): ActivatedEntry[] {
  const rnd = opts.random ?? Math.random;
  const result = new Map<string, ActivatedEntry>();
  const candidates: { e: LoreEntry; b: Lorebook }[] = [];
  for (const b of opts.books) {
    if (!b.enabled) continue;
    for (const e of b.entries) if (e.enabled && e.content.trim()) candidates.push({ e, b });
  }
  const windowText = (depth: number) => opts.messages.slice(-Math.max(1, depth)).join('\n') + (opts.extraText ? '\n' + opts.extraText : '');

  let recursionText = '';
  const maxRec = opts.maxRecursion ?? 3;
  for (let pass = 0; pass <= maxRec; pass++) {
    let added = false;
    for (const { e, b } of candidates) {
      if (result.has(e.id)) continue;
      if (pass > 0 && !b.recursive) continue;
      let reason = '';
      if (e.constant) reason = 'constant';
      else {
        const text = (pass === 0 ? windowText(e.scanDepth ?? b.scanDepth) : recursionText);
        const key = e.keys.find((k) => keyMatches(k, text, e));
        if (!key || !secondaryOk(e, text)) continue;
        reason = pass === 0 ? `key: ${key}` : `recursive: ${key}`;
      }
      if (e.probability < 100 && rnd() * 100 >= e.probability) continue;
      result.set(e.id, { entry: e, book: b.name, reason });
      recursionText += '\n' + e.content;
      added = true;
    }
    if (!added) break;
  }

  // Priority + budget per book (constant entries first, then higher priority).
  const sorted = [...result.values()].sort((a, b) =>
    (Number(b.entry.constant) - Number(a.entry.constant)) || (b.entry.priority - a.entry.priority));
  const used = new Map<string, number>();
  const out: ActivatedEntry[] = [];
  for (const a of sorted) {
    const book = opts.books.find((b) => b.name === a.book);
    const budget = book?.tokenBudget || Infinity;
    const t = estimateTokens(a.entry.content, opts.charsPerToken);
    const u = used.get(a.book) ?? 0;
    if (u + t > budget) continue;
    used.set(a.book, u + t);
    out.push(a);
  }
  // Insertion order: lower priority first so the highest-priority entry is nearest the history.
  return out.sort((a, b) => a.entry.priority - b.entry.priority);
}

export function groupByPosition(list: ActivatedEntry[]): Record<LorePosition, ActivatedEntry[]> {
  const g: Record<LorePosition, ActivatedEntry[]> = { before_char: [], after_char: [], before_an: [], after_an: [], at_depth: [] };
  for (const a of list) g[a.entry.position].push(a);
  return g;
}

export function newEntry(p: Partial<LoreEntry> = {}): LoreEntry {
  return {
    id: uid(), title: '', content: '', keys: [], secondaryKeys: [], selectiveLogic: 'AND_ANY', selective: false,
    constant: false, enabled: true, caseSensitive: false, matchWholeWords: false, priority: 100,
    probability: 100, position: 'before_char', depth: 4, ...p,
  };
}

export function newLorebook(p: Partial<Lorebook> = {}): Lorebook {
  return { id: uid(), name: 'Новый лорбук', description: '', enabled: true, global: false, scanDepth: 4, tokenBudget: 2048, recursive: false, entries: [], ...p };
}

// ---------- Import / export ----------
const POS_FROM_ST: LorePosition[] = ['before_char', 'after_char', 'before_an', 'after_an', 'at_depth'];
const LOGIC_FROM_ST: LoreLogic[] = ['AND_ANY', 'NOT_ALL', 'NOT_ANY', 'AND_ALL'];

/** Accepts SillyTavern world file ({entries:{uid:{...}}}), Card V2/V3 character_book ({entries:[...]}) or our own format. */
export function importLorebook(raw: any, fallbackName = 'Импортированный лорбук'): Lorebook {
  if (raw?.format === 'airp-lorebook' && raw.lorebook) return { ...raw.lorebook, id: uid() };
  const book = newLorebook({ name: raw?.name || fallbackName, description: raw?.description || '', cover: raw?.cover ?? raw?.extensions?.airp_cover });
  if (typeof raw?.scan_depth === 'number') book.scanDepth = raw.scan_depth;
  if (typeof raw?.token_budget === 'number') book.tokenBudget = raw.token_budget;
  if (typeof raw?.recursive_scanning === 'boolean') book.recursive = raw.recursive_scanning;
  const list: any[] = Array.isArray(raw?.entries) ? raw.entries : Object.values(raw?.entries ?? {});
  for (const x of list) {
    const ext = x.extensions ?? {};
    const isST = 'key' in x; // ST world file vs card book
    const posNum = isST ? x.position : ext.position;
    const pos: LorePosition = typeof posNum === 'number' ? (POS_FROM_ST[posNum] ?? 'before_char')
      : x.position === 'after_char' ? 'after_char' : 'before_char';
    book.entries.push(newEntry({
      title: x.comment || x.name || '',
      content: x.content || '',
      keys: (isST ? x.key : x.keys) ?? [],
      secondaryKeys: (isST ? x.keysecondary : x.secondary_keys) ?? [],
      selective: !!x.selective,
      selectiveLogic: LOGIC_FROM_ST[(isST ? x.selectiveLogic : ext.selectiveLogic) ?? 0] ?? 'AND_ANY',
      constant: !!x.constant,
      enabled: isST ? !x.disable : x.enabled !== false,
      caseSensitive: !!(x.case_sensitive ?? x.caseSensitive ?? ext.case_sensitive),
      matchWholeWords: !!(x.matchWholeWords ?? ext.match_whole_words),
      priority: x.order ?? x.insertion_order ?? x.priority ?? 100,
      probability: (x.useProbability ?? ext.useProbability ?? true) ? (x.probability ?? ext.probability ?? 100) : 100,
      depth: x.depth ?? ext.depth ?? 4,
      scanDepth: x.scanDepth ?? ext.scan_depth ?? undefined,
      position: pos,
    }));
  }
  return book;
}

/** Export in SillyTavern world-info format (importable by ST and by us). */
export function exportLorebookST(b: Lorebook) {
  const entries: Record<string, any> = {};
  b.entries.forEach((e, i) => {
    entries[i] = {
      uid: i, key: e.keys, keysecondary: e.secondaryKeys, comment: e.title, content: e.content,
      constant: e.constant, selective: e.selective, selectiveLogic: LOGIC_FROM_ST.indexOf(e.selectiveLogic),
      order: e.priority, position: POS_FROM_ST.indexOf(e.position), disable: !e.enabled, depth: e.depth,
      probability: e.probability, useProbability: true, caseSensitive: e.caseSensitive,
      matchWholeWords: e.matchWholeWords, scanDepth: e.scanDepth ?? null,
    };
  });
  return { name: b.name, description: b.description, extensions: { airp_cover: b.cover }, entries };
}

/** Export as Card V2 character_book. */
export function toCharacterBook(b: Lorebook) {
  return {
    name: b.name, description: b.description, scan_depth: b.scanDepth, token_budget: b.tokenBudget,
    recursive_scanning: b.recursive, extensions: { airp_cover: b.cover },
    entries: b.entries.map((e, i) => ({
      keys: e.keys, content: e.content, extensions: { position: POS_FROM_ST.indexOf(e.position), depth: e.depth, probability: e.probability, selectiveLogic: LOGIC_FROM_ST.indexOf(e.selectiveLogic), match_whole_words: e.matchWholeWords },
      enabled: e.enabled, insertion_order: e.priority, case_sensitive: e.caseSensitive, name: e.title, priority: e.priority,
      id: i, comment: e.title, selective: e.selective, secondary_keys: e.secondaryKeys, constant: e.constant,
      position: e.position === 'after_char' ? 'after_char' : 'before_char',
    })),
  };
}
