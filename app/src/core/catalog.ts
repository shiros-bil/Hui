// Unified catalog layer: Chub, Janitor AI (open DataCat archive) and the combined "all sites" feed.
import type { Character, Lorebook } from './types';
import { chubImportCharacter, chubImportLorebook, chubSearchPage, type ChubNode, type ChubSort } from './chub';
import { JANITOR_PROFILE_URL, JANITOR_URL, janitorImportCharacter, janitorSearchPage, type JanitorNode, type JanitorSort } from './janitor';
import type { FetchFn } from './providers';

export type CatalogSource = 'all' | 'chub' | 'janitor';
export type CatalogSingleSource = 'chub' | 'janitor';
export type CatalogKind = 'characters' | 'lorebooks';
export type CatalogSort = 'popular' | 'stars' | 'trending' | 'latest' | 'random';

export interface CatalogItem {
  key: string;
  source: CatalogSingleSource;
  kind: CatalogKind;
  id: string;
  fullPath?: string;
  name: string;
  tagline: string;
  description: string;
  topics: string[];
  author?: string;
  authorId?: string;
  anonymous?: boolean;
  authorUrl?: string;
  externalUrl?: string;
  stars: number;
  downloads: number;
  favorites?: number;
  tokens?: number;
  avatar: string;
  nsfw: boolean;
  importDisabled?: boolean;
  raw: ChubNode | JanitorNode;
}

export interface CatalogPage {
  items: CatalogItem[];
  hasNext: boolean;
  errors?: Partial<Record<CatalogSingleSource, string>>;
}

export interface CatalogQuery {
  source: CatalogSource;
  kind: CatalogKind;
  search: string;
  tags: string;
  sort: CatalogSort;
  page: number;
  perPage: number;
  nsfw: boolean;
}

const CHUB_SORTS: Record<CatalogSort, ChubSort> = {
  popular: 'download_count',
  stars: 'star_count',
  trending: 'last_activity_at',
  latest: 'created_at',
  random: 'random',
};

const JANITOR_SORTS: Record<CatalogSort, JanitorSort> = {
  popular: 'chat_count',
  stars: 'chat_count',
  trending: 'fresh',
  latest: 'first_published',
  random: 'random',
};

export function chubToCatalogItem(n: ChubNode, kind: CatalogKind): CatalogItem {
  return {
    key: `chub:${kind}:${n.fullPath || n.id}`,
    source: 'chub',
    kind,
    id: String(n.fullPath || n.id),
    fullPath: n.fullPath,
    name: n.name || 'Без имени',
    tagline: n.tagline ?? '',
    description: n.description ?? '',
    topics: Array.isArray(n.topics) ? n.topics : [],
    author: n.author,
    anonymous: n.anonymous,
    stars: n.starCount ?? 0,
    downloads: n.downloads ?? 0,
    tokens: n.tokens,
    avatar: n.avatar ?? '',
    nsfw: !!n.nsfw,
    raw: n,
  };
}

export function janitorToCatalogItem(n: JanitorNode): CatalogItem {
  const author = n.author;
  return {
    key: `janitor:${n.id}`,
    source: 'janitor',
    kind: 'characters',
    id: n.id,
    name: n.name || 'Без имени',
    tagline: n.tagline ?? '',
    description: n.description ?? '',
    topics: Array.isArray(n.topics) ? n.topics : [],
    author,
    authorId: n.authorId,
    anonymous: !author,
    authorUrl: n.authorId ? `${JANITOR_PROFILE_URL}${encodeURIComponent(n.authorId)}` : undefined,
    externalUrl: `${JANITOR_URL}${encodeURIComponent(n.id)}`,
    stars: 0,
    downloads: n.chats ?? 0,
    favorites: n.favorites,
    tokens: n.tokens,
    avatar: n.avatar ?? '',
    nsfw: !!n.nsfw,
    importDisabled: n.importDisabled,
    raw: n,
  };
}

/** Alternates items from two sources so the combined catalog mixes sites on every page. */
export function interleaveCatalog(first: CatalogItem[], second: CatalogItem[]): CatalogItem[] {
  const out: CatalogItem[] = [];
  const max = Math.max(first.length, second.length);
  for (let i = 0; i < max; i++) {
    if (i < first.length) out.push(first[i]);
    if (i < second.length) out.push(second[i]);
  }
  return out;
}

function errorMessage(error: unknown): string {
  return String((error as any)?.message ?? error ?? 'Ошибка');
}

async function searchChub(q: CatalogQuery, f: FetchFn): Promise<CatalogPage> {
  const page = await chubSearchPage({
    search: q.search,
    tags: q.tags,
    excludeTags: '',
    sort: CHUB_SORTS[q.sort] ?? 'download_count',
    page: q.page,
    perPage: q.perPage,
    nsfw: q.nsfw,
    kind: q.kind,
  }, f);
  return { items: page.nodes.map((node) => chubToCatalogItem(node, q.kind)), hasNext: page.hasNext };
}

async function searchJanitor(q: CatalogQuery, f: FetchFn): Promise<CatalogPage> {
  if (q.kind !== 'characters') return { items: [], hasNext: false };
  const page = await janitorSearchPage({
    search: q.search,
    tags: q.tags,
    sort: JANITOR_SORTS[q.sort] ?? 'chat_count',
    page: q.page,
    perPage: q.perPage,
    nsfw: q.nsfw,
  }, f);
  return { items: page.nodes.map(janitorToCatalogItem), hasNext: page.hasNext };
}

/** One page from the selected catalog source; in "all" mode both catalogs are merged. */
export async function searchCatalogPage(q: CatalogQuery, f: FetchFn): Promise<CatalogPage> {
  if (q.source === 'chub') return searchChub(q, f);
  if (q.source === 'janitor') return searchJanitor(q, f);

  const chubPromise = searchChub(q, f);
  const janitorPromise = q.kind === 'characters' ? searchJanitor(q, f) : Promise.resolve<CatalogPage>({ items: [], hasNext: false });
  const [chubResult, janitorResult] = await Promise.allSettled([chubPromise, janitorPromise]);

  const errors: Partial<Record<CatalogSingleSource, string>> = {};
  let chubPage: CatalogPage | null = null;
  let janitorPage: CatalogPage | null = null;
  if (chubResult.status === 'fulfilled') chubPage = chubResult.value;
  else errors.chub = errorMessage(chubResult.reason);
  if (janitorResult.status === 'fulfilled') janitorPage = janitorResult.value;
  else errors.janitor = errorMessage(janitorResult.reason);

  if (!chubPage && !janitorPage) {
    throw new Error([errors.chub, errors.janitor].filter(Boolean).join(' · ') || 'Каталоги недоступны');
  }
  const items = interleaveCatalog(chubPage?.items ?? [], janitorPage?.items ?? []);
  const hasNext = !!(chubPage?.hasNext || janitorPage?.hasNext);
  const page: CatalogPage = { items, hasNext };
  if (Object.keys(errors).length) page.errors = errors;
  return page;
}

export async function catalogImportCharacter(item: CatalogItem, f: FetchFn): Promise<Character> {
  if (item.source === 'chub') return chubImportCharacter(item.raw as ChubNode, f);
  if (item.source === 'janitor') return janitorImportCharacter(item.raw as JanitorNode, f);
  throw new Error('Неизвестный источник каталога');
}

export async function catalogImportLorebook(item: CatalogItem, f: FetchFn): Promise<Lorebook> {
  if (item.source === 'chub') return chubImportLorebook(item.raw as ChubNode, f);
  throw new Error('Лорбуки есть только в каталоге Chub');
}
