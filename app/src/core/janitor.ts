// Janitor AI catalog through the open DataCat archive (datacat.run).
// Janitor's own public API hides character definitions and gates search / page 2+ behind login,
// while DataCat exposes a read-only anonymous archive with full Janitor cards (Character Card V2).
import type { Character } from './types';
import { cardToCharacter } from './cards';
import { APP_USER_AGENT, type FetchFn } from './providers';
import { sessionId } from './util';

export const DATACAT_API = 'https://datacat.run';
export const JANITOR_URL = 'https://janitorai.com/characters/';
export const JANITOR_PROFILE_URL = 'https://janitorai.com/profiles/';

/** DataCat archive sort values supported by /characters/recent-public (plus client-side random). */
export type JanitorSort = 'chat_count' | 'fresh' | 'first_published' | 'score' | 'messages_per_chat' | 'random';

export interface JanitorQuery { search: string; tags: string; sort: JanitorSort; page: number; perPage: number; nsfw: boolean }

export interface JanitorNode {
  id: string;
  name: string;
  description: string; // HTML bio / definition preview
  tagline: string; // plain text snippet for cards
  author?: string;
  authorId?: string;
  avatar: string;
  nsfw: boolean;
  chats: number;
  favorites: number;
  tokens?: number;
  topics: string[];
  createdAt?: string;
  importDisabled?: boolean;
  raw: any;
}

/**
 * Janitor's fixed tag taxonomy (also used by DataCat): id, slug, display name.
 * Embedded so tag filters work without downloading the several-megabyte faceted tag index.
 */
const TAGS: [number, string, string][] = [
  [1, 'male', '👨 Male'], [28, 'dominant', '⛓️ Dominant'], [2, 'female', '👩‍🦰 Female'], [6, 'fictional', '📚 Fictional'],
  [5, 'oc', '🧑‍🎨 OC'], [46, 'smut', '❤️‍🔥 Smut'], [29, 'submissive', '🙇 Submissive'], [8, 'game', '🎮 Game'],
  [9, 'anime', '📺 Anime'], [16, 'nonhuman', '🦄 Non-human'], [42, 'anypov', '👤 AnyPOV'], [49, 'deaddove', '🕊🗡 Dead Dove'],
  [56, 'switch', '🌗 Switch'], [50, 'fluff', '❤️‍🩹 Fluff'], [26, 'multiplepeople', '👭 Multiple'], [15, 'magical', '🔮 Magical'],
  [14, 'villain', '🦹‍♂️ Villain'], [47, 'mlm', '👨‍❤️‍👨 MLM'], [30, 'scenario', '🪢 Scenario'], [55, 'malepov', '👨 MalePov'],
  [54, 'fempov', '👩 FemPov'], [13, 'hero', '🦸 Hero'], [43, 'angst', '💔 Angst'], [11, 'royalty', '👑 Royalty'],
  [17, 'monster', '👹 Monster'], [10, 'historical', '🏰 Historical'], [45, 'enemiestolovers', '⚔️ Enemies to Lovers'], [34, 'nonenglish', '🌎 Non-English'],
  [53, 'furry', '🐺 Furry'], [23, 'giant', '🧖 Giant'], [3, 'nonbinary', '🌈 Non-binary'], [48, 'wlw', '👩‍❤️‍👩 WLW'],
  [44, 'demihuman', '🧬 Demi-Human'], [38, 'rpg', '🎲 RPG'], [51, 'horror', '🔦 Horror'], [18, 'monstergirl', '👧 Monster Girl'],
  [20, 'robot', '🤖 Robot'], [52, 'comedy', '😂 Comedy'], [22, 'vampire', '🧛 Vampire'], [41, 'books', '📚 Books'],
  [31, 'pokemon', '🐙 Pokemon'], [19, 'alien', '👽 Alien'], [57, 'trans', '🏳️‍⚧️ Trans'], [12, 'detective', '🕵 Detective'],
  [25, 'elf', '🧝‍♀️ Elf'], [21, 'politics', '📜 Politics'], [24, 'oai', '🤐 OpenAI'], [39, 'religion', '⛪ Religion'],
  [59, 'thebeginning', '🐉 The Beginning'], [61, 'musicmania', '💽 Music Mania'], [32, 'assistant', '💁 Assistant'], [36, 'philosophy', '📙 Philosophy'],
  [60, 'scifi', '🛸 Sci-Fi'],
];

function normTag(value: string): string {
  return String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
}

const TAG_INDEX = new Map<string, number>();
for (const [id, slug, name] of TAGS) {
  const s = normTag(slug);
  const n = normTag(name);
  if (s && !TAG_INDEX.has(s)) TAG_INDEX.set(s, id);
  if (n && !TAG_INDEX.has(n)) TAG_INDEX.set(n, id);
}

/** Turns a comma-separated tag filter ("male, enemies to lovers, 9") into Janitor/DataCat tag IDs. */
export function resolveJanitorTagIds(tags: string): number[] {
  const out: number[] = [];
  for (const part of String(tags ?? '').split(/[,;\n]+/)) {
    const key = normTag(part);
    if (!key) continue;
    const id = TAG_INDEX.get(key) ?? (/^\d+$/.test(part.trim()) ? Number(part.trim()) : undefined);
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** Plain-text preview of an HTML description. */
export function stripHtml(value: unknown): string {
  return typeof value === 'string'
    ? value
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/(p|div|li|h[1-6])>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/\s+/g, ' ')
      .trim()
    : '';
}

function numeric(value: unknown): number | undefined {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

export function toJanitorNode(raw: any): JanitorNode | undefined {
  const id = str(raw?.characterId ?? raw?.character_id ?? raw?.id);
  if (!id) return undefined;
  const descriptionHtml = str(raw.rawDescription ?? raw.raw_description ?? raw.description);
  const plain = str(raw.description) || stripHtml(descriptionHtml);
  const stats = raw.stats && typeof raw.stats === 'object'
    ? raw.stats
    : raw.rawData?.stats && typeof raw.rawData.stats === 'object' ? raw.rawData.stats : {};
  const favRaw = stats.favoritesCount ?? raw.favoritesCount ?? raw.favoriteCount;
  const favCount = typeof favRaw === 'number'
    ? favRaw
    : typeof favRaw?.favoritesCount === 'number'
      ? favRaw.favoritesCount
      : numeric(raw.favoritesCount ?? raw.favoriteCount) ?? 0;
  const topics = Array.isArray(raw.tags)
    ? raw.tags.map((tag: any) => (typeof tag === 'string' ? tag : str(tag?.slug || tag?.name))).filter(Boolean)
    : [];
  const author = str(raw.creatorName ?? raw.creator_name) || undefined;
  const authorId = str(raw.creatorId ?? raw.creator_id) || undefined;
  const avatar = str(raw.avatarDisplayUrl ?? raw.avatar_display_url ?? raw.avatar) || (typeof raw.avatarVariantUrls?.card === 'string' ? raw.avatarVariantUrls.card : '');
  const chats = numeric(stats.chat) ?? numeric(raw.chatCount) ?? numeric(raw.chats) ?? 0;
  const tokens = numeric(raw.totalTokens) ?? numeric(raw.total_tokens) ?? numeric(raw.projectedTotalTokens) ?? numeric(raw.tokenCounts?.total_tokens);
  return {
    id,
    name: str(raw.name ?? raw.chatName ?? raw.chat_name) || 'Без имени',
    description: descriptionHtml || plain,
    tagline: plain.slice(0, 180),
    author,
    authorId,
    avatar,
    nsfw: !!(raw.isNsfw ?? raw.is_nsfw ?? raw.isNsfwImage ?? raw.is_image_nsfw),
    chats,
    favorites: favCount,
    tokens,
    topics,
    createdAt: str(raw.first_published_at ?? raw.source_posted_at ?? raw.created_at ?? raw.createdAt) || undefined,
    importDisabled: raw.downloads_disabled === true || raw.downloadsDisabled === true,
    raw,
  };
}

let deviceToken = sessionId();
let sessionPromise: Promise<string> | null = null;

async function getSession(f: FetchFn): Promise<string> {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const res = await f(`${DATACAT_API}/api/liberator/identify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': APP_USER_AGENT },
        body: JSON.stringify({ deviceToken }),
      });
      if (!res.ok) throw new Error(`Каталог Janitor AI недоступен (HTTP ${res.status})`);
      const data = await res.json().catch(() => null);
      const token = typeof data?.sessionToken === 'string' ? data.sessionToken : '';
      if (!data?.success || !token) throw new Error('Каталог Janitor AI не выдал сессию');
      return token;
    })().catch((error) => { sessionPromise = null; throw error; });
  }
  return sessionPromise;
}

async function dataCatFetch(url: string, init: any, f: FetchFn): Promise<any> {
  const headers = init?.headers ?? {};
  let token = await getSession(f);
  let res = await f(url, { ...init, headers: { ...headers, Accept: 'application/json', 'X-Session-Token': token, 'User-Agent': APP_USER_AGENT } });
  if (res.status === 401) {
    // Expired / revoked anonymous session: mint a new one once.
    sessionPromise = null;
    token = await getSession(f);
    res = await f(url, { ...init, headers: { ...headers, Accept: 'application/json', 'X-Session-Token': token, 'User-Agent': APP_USER_AGENT } });
  }
  return res;
}

export interface JanitorProfile {
  id: string;
  username: string;
  name: string;
  avatar?: string;
  description: string;
  followers?: number;
  characters?: number;
  chats?: number;
}

function firstHtml(...values: unknown[]): string {
  for (const value of values) if (typeof value === 'string' && stripHtml(value)) return value;
  return '';
}

function creatorAvatar(c: any): string | undefined {
  const candidates = [
    c?.avatarDisplayUrl, c?.avatar_display_url, c?.avatarSelfArchiveUrl, c?.avatar_self_archive_url,
    c?.avatarVariantUrls?.card, c?.avatar_variant_urls?.card, c?.avatarSourceUrl, c?.avatar_source_url,
  ];
  for (const candidate of candidates) {
    const url = str(candidate);
    if (url) return url;
  }
  const raw = str(c?.avatar);
  if (!raw) return undefined;
  if (/^(?:https?:)?\/\//i.test(raw)) return raw;
  return `https://ella.janitorai.com/avatars/${raw.replace(/^\/+/, '')}`;
}

/** Author profile from the DataCat creator endpoint (same fields the archive site displays). */
export async function janitorProfile(authorId: string, f: FetchFn): Promise<JanitorProfile> {
  const res = await dataCatFetch(`${DATACAT_API}/api/creators/${encodeURIComponent(authorId)}`, {}, f);
  if (!res.ok) throw new Error(`Не удалось загрузить профиль (HTTP ${res.status})`);
  const json = await res.json().catch(() => null);
  const creator = json?.creator;
  if (!json?.success || !creator) throw new Error('Профиль автора не найден');
  const id = firstText(creator.creatorId, creator.creator_id, creator.id, authorId);
  const username = firstText(creator.userName, creator.user_name, creator.rawProfile?.user_name, id);
  return {
    id,
    username,
    name: firstText(creator.displayName, creator.userName, creator.user_name, username),
    avatar: creatorAvatar(creator),
    description: firstHtml(
      creator.aboutMeHtml, creator.about_me_html, creator.rawProfile?._rendered_about_me,
      creator.rawProfile?._raw_about_me, creator.aboutMe, creator.rawProfile?.about_me,
    ),
    followers: numeric(creator.followersCount ?? creator.followers_count ?? creator.rawProfile?.followers_count),
    characters: numeric(creator.charCount ?? creator.characterCount ?? creator.materialsCount),
    chats: numeric(creator.totalChats ?? creator.total_chats),
  };
}

/** All public characters of a Janitor AI creator, loaded page by page from DataCat. */
export async function janitorAuthorProjects(authorId: string, f: FetchFn): Promise<JanitorNode[]> {
  const all = new Map<string, JanitorNode>();
  const PAGE = 100;
  for (let offset = 0; offset < 10000; offset += PAGE) {
    const params = new URLSearchParams({
      limit: String(PAGE), offset: String(offset), order: 'creation_date', sortBy: 'creation_date',
      sortDir: 'desc', availability: 'all',
    });
    const res = await dataCatFetch(`${DATACAT_API}/api/creators/${encodeURIComponent(authorId)}/characters?${params}`, {}, f);
    if (!res.ok) throw new Error(`Не удалось загрузить работы автора (HTTP ${res.status})`);
    const json = await res.json().catch(() => null);
    if (!json?.success) throw new Error('Janitor AI вернул ошибку загрузки работ автора');
    const rows = Array.isArray(json.list) ? json.list : Array.isArray(json.characters) ? json.characters : null;
    if (!rows) throw new Error('Janitor AI не вернул список работ автора');
    let added = 0;
    for (const raw of rows) {
      const node = toJanitorNode(raw);
      if (node && !all.has(node.id)) { all.set(node.id, node); added++; }
    }
    const total = numeric(json.total);
    if (rows.length === 0 || added === 0) break;
    if (total !== undefined ? offset + rows.length >= total : rows.length < PAGE) break;
  }
  return [...all.values()];
}

export interface JanitorPage { nodes: JanitorNode[]; hasNext: boolean }

const RAW_BATCH_SIZE = 50; // DataCat caps recent-public at 50 items per request
const MAX_SFW_BATCHES_PER_PAGE = 20;
const MAX_SFW_CACHES = 4;

interface RawBatch { nodes: JanitorNode[]; rawCount: number; hasMore: boolean }

interface SfwCache {
  pages: JanitorNode[][];
  buffer: JanitorNode[];
  seen: Set<string>;
  rawOffset: number;
  hasMoreRaw: boolean;
  stopped: boolean;
}

const sfwCaches = new Map<string, SfwCache>();

/** Drops cached SFW pages; mainly useful between catalog queries in tests. */
export function clearJanitorCache(): void {
  sfwCaches.clear();
}

function sfwCacheKey(q: JanitorQuery): string {
  return JSON.stringify([q.search.trim().toLowerCase(), q.tags.trim().toLowerCase(), q.sort, q.perPage]);
}

function recentPublicParams(q: JanitorQuery, tagIds: number[], offset: number, limit: number, countOnly = false): URLSearchParams {
  const params = new URLSearchParams({
    limit: String(limit), offset: String(offset), summary: '1',
    // DataCat does not support random sorting; random pages pick a random raw offset instead.
    sort: q.sort === 'random' ? 'chat_count' : q.sort,
  });
  if (countOnly) params.set('countOnly', '1');
  else params.set('skipCount', '1');
  const search = q.search.trim();
  if (search) params.set('search', search);
  if (tagIds.length) {
    params.set('tagIds', tagIds.join(','));
    if (tagIds.length > 1) params.set('tagMatch', 'all');
  }
  return params;
}

async function fetchJanitorBatch(q: JanitorQuery, tagIds: number[], offset: number, limit: number, f: FetchFn): Promise<RawBatch> {
  const params = recentPublicParams(q, tagIds, offset, limit);
  const res = await dataCatFetch(`${DATACAT_API}/api/characters/recent-public?${params}`, {}, f);
  if (!res.ok) throw new Error(`Каталог Janitor AI недоступен (HTTP ${res.status})`);
  const json = await res.json().catch(() => null);
  if (!json?.success || !Array.isArray(json.characters)) throw new Error('Каталог Janitor AI вернул некорректный ответ');
  const nodes = json.characters.map(toJanitorNode).filter((node: JanitorNode | undefined): node is JanitorNode => !!node);
  return { nodes, rawCount: json.characters.length, hasMore: !!json.hasMore };
}

const RANDOM_SORTS = ['chat_count', 'fresh', 'first_published', 'score', 'messages_per_chat'] as const;
type RandomServerSort = typeof RANDOM_SORTS[number];
const RANDOM_TAG_IDS = TAGS.map(([id]) => id);
const RANDOM_VARIANTS = 6;

function shuffled<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function buildRandomVariants(q: JanitorQuery, tagIds: number[]): { sort: RandomServerSort; tagIds: number[] }[] {
  const hasFilter = !!q.search.trim() || tagIds.length > 0;
  if (hasFilter) {
    // Keep the user's search/tags and sample several orderings at offset 0 (DataCat rate-limits deep pages).
    return shuffled([...RANDOM_SORTS]).slice(0, RANDOM_SORTS.length).map((sort) => ({ sort, tagIds }));
  }
  const variants: { sort: RandomServerSort; tagIds: number[] }[] = [];
  const seen = new Set<string>();
  for (let guard = 0; variants.length < RANDOM_VARIANTS && guard < RANDOM_VARIANTS * 10; guard++) {
    const sort = RANDOM_SORTS[Math.floor(Math.random() * RANDOM_SORTS.length)];
    const tagId = RANDOM_TAG_IDS[Math.floor(Math.random() * RANDOM_TAG_IDS.length)];
    const key = `${tagId}|${sort}`;
    if (seen.has(key)) continue;
    seen.add(key);
    variants.push({ sort, tagIds: [tagId] });
  }
  return variants;
}

/**
 * Random Janitor page. DataCat blocks deep pagination after a few pages (HTTP 429), so instead of
 * scanning random offsets we fire several parallel first-page requests with varied sorts/tags, drop
 * NSFW locally and shuffle the result. This is fast and never consumes the pagination rate limit.
 */
async function janitorRandomPage(q: JanitorQuery, tagIds: number[], perPage: number, f: FetchFn): Promise<JanitorPage> {
  const variants = buildRandomVariants(q, tagIds);
  const results = await Promise.allSettled(variants.map((variant) =>
    fetchJanitorBatch({ ...q, sort: variant.sort }, variant.tagIds, 0, RAW_BATCH_SIZE, f)));
  const seen = new Set<string>();
  const nodes: JanitorNode[] = [];
  let okCount = 0;
  let firstError: unknown;
  for (const result of results) {
    if (result.status === 'rejected') {
      if (!firstError) firstError = result.reason;
      continue;
    }
    okCount++;
    for (const node of result.value.nodes) {
      if (!q.nsfw && node.nsfw) continue;
      if (seen.has(node.id)) continue;
      seen.add(node.id);
      nodes.push(node);
    }
  }
  if (okCount === 0) throw firstError ?? new Error('Каталог Janitor AI недоступен');
  return { nodes: shuffled(nodes).slice(0, perPage), hasNext: true };
}

/**
 * DataCat has no server-side SFW filter, so a single raw batch can contain only a couple of safe cards.
 * Scan consecutive raw batches until the page is full (usually 6 batches for ~24 SFW cards) and cache the
 * result so paging back/forward does not re-download or shift cards between pages.
 */
async function janitorSfwPage(q: JanitorQuery, tagIds: number[], targetPage: number, f: FetchFn): Promise<JanitorPage> {
  const key = sfwCacheKey(q);
  let entry = sfwCaches.get(key);
  if (!entry) {
    entry = { pages: [], buffer: [], seen: new Set(), rawOffset: 0, hasMoreRaw: true, stopped: false };
    if (sfwCaches.size >= MAX_SFW_CACHES) {
      const oldest = sfwCaches.keys().next().value;
      if (oldest !== undefined) sfwCaches.delete(oldest);
    }
    sfwCaches.set(key, entry);
  }
  const perPage = Math.max(1, q.perPage);

  while (entry.pages.length < targetPage && !entry.stopped) {
    let batches = 0;
    while (entry.buffer.length < perPage && entry.hasMoreRaw && batches < MAX_SFW_BATCHES_PER_PAGE) {
      const batch = await fetchJanitorBatch(q, tagIds, entry.rawOffset, RAW_BATCH_SIZE, f);
      batches++;
      if (batch.rawCount > 0) entry.rawOffset += batch.rawCount;
      entry.hasMoreRaw = batch.hasMore && batch.rawCount > 0;
      for (const node of batch.nodes) {
        if (node.nsfw || entry.seen.has(node.id)) continue;
        entry.seen.add(node.id);
        entry.buffer.push(node);
      }
    }
    if (entry.buffer.length >= perPage) {
      entry.pages.push(entry.buffer.splice(0, perPage));
    } else if (!entry.hasMoreRaw) {
      if (entry.buffer.length) entry.pages.push(entry.buffer.splice(0, entry.buffer.length));
      entry.stopped = true;
    } else if (entry.buffer.length > 0) {
      // Safety cap reached: expose what we found as this page so the next page never skips cards.
      entry.pages.push(entry.buffer.splice(0, entry.buffer.length));
    } else {
      // Safety cap reached with zero SFW cards; stop instead of scanning the whole archive.
      entry.stopped = true;
    }
  }

  const nodes = entry.pages[targetPage - 1] ?? [];
  const hasNext = entry.pages.length > targetPage || (!entry.stopped && (entry.hasMoreRaw || entry.buffer.length > 0));
  return { nodes, hasNext };
}

/** One page of Janitor AI characters from the DataCat open archive. */
export async function janitorSearchPage(q: JanitorQuery, f: FetchFn): Promise<JanitorPage> {
  const tagIds = resolveJanitorTagIds(q.tags);
  const targetPage = Math.max(1, q.page);
  const perPage = Math.max(1, q.perPage);

  if (q.sort === 'random') return janitorRandomPage(q, tagIds, perPage, f);
  if (!q.nsfw) return janitorSfwPage(q, tagIds, targetPage, f);

  const batch = await fetchJanitorBatch(q, tagIds, (targetPage - 1) * perPage, Math.min(perPage, RAW_BATCH_SIZE), f);
  return { nodes: batch.nodes.slice(0, perPage), hasNext: batch.hasMore };
}

function firstText(...values: unknown[]): string {
  for (const value of values) if (typeof value === 'string' && value.trim()) return value;
  return '';
}

/** Fetch the full archived Janitor AI card and convert it into the app's Character model. */
export async function janitorImportCharacter(node: JanitorNode, f: FetchFn): Promise<Character> {
  if (node.importDisabled) throw new Error('Автор запретил скачивание карточки.');
  const res = await dataCatFetch(`${DATACAT_API}/api/characters/${encodeURIComponent(node.id)}`, {}, f);
  if (!res.ok) throw new Error(`Не удалось получить карточку Janitor AI (HTTP ${res.status})`);
  const json = await res.json().catch(() => null);
  const ch = json?.character;
  if (!json?.success || !ch) throw new Error('Архив Janitor AI не вернул карточку');
  if (ch.downloads_disabled === true || ch.downloadsDisabled === true) throw new Error('Автор запретил скачивание карточки.');
  const policy = String(ch.creator_chat_download_policy ?? ch.creatorChatDownloadPolicy ?? 'allow').toLowerCase();
  if (policy && policy !== 'allow') throw new Error('Автор ограничил скачивание карточки.');

  const v2 = ch.chara_card_v2_json?.data && typeof ch.chara_card_v2_json.data === 'object' ? ch.chara_card_v2_json.data : {};
  const name = firstText(ch.name, v2.name, node.name);
  if (!name) throw new Error('В карточке нет имени персонажа');
  const description = firstText(ch.personality, v2.description, stripHtml(ch.description));
  const firstMessages: any[] = Array.isArray(ch.first_messages) ? ch.first_messages : [];
  const firstFromList = firstMessages.length
    ? firstText(firstMessages[0]?.message, typeof firstMessages[0] === 'string' ? firstMessages[0] : '')
    : '';
  const firstMessage = firstText(ch.first_message, ch.first_mes, v2.first_mes, firstFromList);
  const scenario = firstText(ch.scenario, v2.scenario);
  const exampleMessages = firstText(ch.example_dialogs, v2.mes_example);
  const systemPrompt = firstText(ch.system_prompt, v2.system_prompt);
  const postHistory = firstText(ch.post_history_instructions, v2.post_history_instructions);
  const tags: string[] = Array.isArray(ch.tags)
    ? ch.tags.map((tag: any) => (typeof tag === 'string' ? tag : str(tag?.slug || tag?.name))).filter(Boolean)
    : Array.isArray(v2.tags) ? v2.tags.filter((tag: unknown): tag is string => typeof tag === 'string') : [];
  const extraFromList = firstMessages.slice(1).map((entry: any) => (typeof entry === 'string' ? entry : str(entry?.message))).filter(Boolean);
  const alternateGreetings: string[] = Array.isArray(ch.alternate_greetings) && ch.alternate_greetings.length
    ? ch.alternate_greetings.filter((line: unknown): line is string => typeof line === 'string')
    : Array.isArray(v2.alternate_greetings) && v2.alternate_greetings.length ? v2.alternate_greetings : extraFromList;
  const avatar = firstText(ch.avatarDisplayUrl, ch.avatar_display_url, v2.avatar, node.avatar);
  const tagline = str(ch.blurb) || node.tagline || stripHtml(ch.description).slice(0, 180);
  const character = cardToCharacter({
    name,
    description,
    personality: '',
    scenario,
    first_mes: firstMessage,
    mes_example: exampleMessages,
    system_prompt: systemPrompt,
    post_history_instructions: postHistory,
    alternate_greetings: alternateGreetings,
    creator_notes: firstText(ch.creator_notes, ch.description, v2.creator_notes),
    tags,
    creator: firstText(ch.creator_name, v2.creator),
    character_version: firstText(ch.character_version, v2.character_version),
    character_book: ch.character_book ?? v2.character_book,
    tagline,
    extensions: v2.extensions && typeof v2.extensions === 'object' ? v2.extensions : {},
  }, avatar || undefined);
  return { ...character, source: `janitor:${node.id}`, shortDescription: tagline || character.shortDescription };
}
