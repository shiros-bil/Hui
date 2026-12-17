// Chub catalog. Endpoints: search (api.chub.ai/search), details (api.chub.ai/api/{characters|lorebooks}/{path}?full=true,
// listed at api.chub.ai/docs), card PNG CDN (avatars.charhub.io). Same mechanisms SillyTavern / KoboldCpp importers use. Every call has a fallback; on failure the UI offers manual file import.
import type { Character, Lorebook } from './types';
import { characterFromPng, cardToCharacter } from './cards';
import { importLorebook } from './lorebook';
import { APP_USER_AGENT, type FetchFn } from './providers';

export const CHUB_API = 'https://api.chub.ai';
export const CHUB_AVATARS = 'https://avatars.charhub.io/avatars';

export interface ChubNode {
  id: number; fullPath: string; name: string; tagline: string; description: string; topics: string[];
  author?: string; anonymous?: boolean;
  starCount: number; downloads: number; avatar: string; nsfw: boolean; tokens?: number;
}

export type ChubSort = 'download_count' | 'star_count' | 'last_activity_at' | 'created_at' | 'rating' | 'n_tokens' | 'random';

export interface ChubQuery { search: string; tags: string; excludeTags: string; sort: ChubSort; page: number; perPage: number; nsfw: boolean; kind: 'characters' | 'lorebooks'; creatorId?: string }

const H = { 'User-Agent': APP_USER_AGENT, Accept: 'application/json' };

export function chubPath(path: string): string {
  const value = path.replace(/^https?:\/\/(?:www\.)?(?:chub\.ai|characterhub\.org)\//i, '').split(/[?#]/)[0];
  return value.replace(/^\/+|\/+$/g, '').replace(/^(characters|lorebooks)\//i, '')
    .split('/').map((part) => encodeURIComponent(decodeURIComponent(part))).join('/');
}

export function toNode(n: any): ChubNode {
  const fullPath = n.fullPath ?? n.full_path ?? '';
  const explicitAuthor = n.user?.username ?? n.creator?.username ?? (typeof n.creator === 'string' ? n.creator : undefined) ?? n.author?.username;
  const author = explicitAuthor ?? decodeURIComponent(chubPath(fullPath).split('/')[0] ?? '');
  const anonymous = !!(n.is_anonymous ?? n.isAnonymous ?? n.anonymous ?? n.user?.is_anonymous) || !author || /^(anonymous|anon)$/i.test(author);
  return {
    author: anonymous ? undefined : author, anonymous,
    id: n.id, fullPath: n.fullPath ?? n.full_path, name: n.name ?? '', tagline: n.tagline ?? '', description: n.description ?? '',
    topics: n.topics ?? [], starCount: n.starCount ?? n.star_count ?? 0, downloads: n.nChats ?? n.downloadCount ?? n.n_downloads ?? 0,
    avatar: n.avatar_url ?? n.max_res_url ?? `${CHUB_AVATARS}/${chubPath(n.fullPath ?? n.full_path)}/avatar.webp`, nsfw: !!(n.nsfw || n.is_nsfw || n.nsfw_image || n.nsfwImage || (n.topics ?? []).some((topic: string) => /^nsfw$/i.test(topic))), tokens: n.nTokens,
  };
}

export interface ChubPage { nodes: ChubNode[]; hasNext: boolean }

/** One search page plus whether the API reports more results after it. */
export async function chubSearchPage(q: ChubQuery, f: FetchFn): Promise<ChubPage> {
  const p = new URLSearchParams({
    search: q.search, first: String(q.perPage), page: String(q.page), sort: q.sort, asc: 'false',
    nsfw: String(q.nsfw), nsfl: String(q.nsfw), include_forks: 'true', namespace: q.kind, venus: 'false', chub: 'true',
  });
  if (q.creatorId) p.set('creator', q.creatorId);
  if (q.tags.trim()) p.set('topics', q.tags.trim());
  if (q.excludeTags.trim()) p.set('excludetopics', q.excludeTags.trim());
  // Chub caches identical search URLs; a per-request nonce makes every random page actually random.
  if (q.sort === 'random') p.set('_', `${Date.now()}${Math.random().toString(36).slice(2, 6)}`);
  const res = await f(`${CHUB_API}/search?${p}`, { headers: H });
  if (!res.ok) throw new Error(`Chub недоступен (HTTP ${res.status})`);
  const j = await res.json();
  const nodes = j?.data?.nodes ?? j?.nodes ?? [];
  const count = j?.data?.count ?? j?.count;
  const pageInfo = j?.data?.pageInfo ?? j?.pageInfo;
  // Real API returns data.count (total matches); pageInfo/count fallbacks cover older deployments.
  const hasNext = typeof pageInfo?.hasNextPage === 'boolean' ? pageInfo.hasNextPage
    : typeof count === 'number' && Number.isFinite(count) ? q.page * q.perPage < count
    : nodes.length >= q.perPage;
  return { nodes: nodes.map(toNode), hasNext };
}

export async function chubSearch(q: ChubQuery, f: FetchFn): Promise<ChubNode[]> {
  return (await chubSearchPage(q, f)).nodes;
}

export async function chubDetails(fullPath: string, kind: 'characters' | 'lorebooks', f: FetchFn): Promise<any> {
  const res = await f(`${CHUB_API}/api/${kind}/${chubPath(fullPath)}?full=true`, { headers: H });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return data?.node ?? data?.data?.node ?? data?.data ?? data;
}

async function bytesOf(res: any): Promise<Uint8Array> { return new Uint8Array(await res.arrayBuffer()); }

function defToCharacter(n: any, node: ChubNode): Character {
  const d = n?.definition ?? {};
  return cardToCharacter({
    name: d.name ?? n?.name ?? node.name, description: d.personality ?? d.description ?? '', personality: d.tavern_personality ?? '', scenario: d.scenario ?? '',
    first_mes: d.first_message ?? '', mes_example: d.example_dialogs ?? '', system_prompt: d.system_prompt ?? '', post_history_instructions: d.post_history_instructions ?? '',
    alternate_greetings: d.alternate_greetings ?? [], creator_notes: n?.description ?? '', tags: n?.topics ?? node.topics, character_book: d.embedded_lorebook,
    creator: String(node.fullPath).split('/')[0], tagline: n?.tagline ?? node.tagline, character_version: d.character_version ?? '',
  }, n?.max_res_url ?? n?.avatar_url ?? node.avatar);
}

/**
 * Import a character. Primary: GET api.chub.ai/api/characters/{fullPath}?full=true — current definition
 * (SillyTavern switched to it because card PNGs can carry stale metadata; the old POST /api/characters/download was removed).
 * Fallback: the card PNG from the avatar CDN.
 */
export async function chubImportCharacter(node: ChubNode, f: FetchFn): Promise<Character> {
  let firstErr: unknown;
  try {
    const n = await chubDetails(node.fullPath, 'characters', f);
    if (n?.definition) return { ...defToCharacter(n, node), source: `chub:${node.fullPath}` };
  } catch (e) { firstErr = e; }
  const res = await f(`${CHUB_AVATARS}/${chubPath(node.fullPath)}/chara_card_v2.png`, { headers: { 'User-Agent': APP_USER_AGENT } });
  if (!res.ok) throw new Error(`Не удалось получить карточку (API: ${String((firstErr as any)?.message ?? 'нет данных')}; PNG: HTTP ${res.status})`);
  const c = characterFromPng(await bytesOf(res));
  return { ...c, source: `chub:${node.fullPath}`, shortDescription: c.shortDescription || node.tagline };
}

/** Chub metadata may embed the book as JSON text, a definition, or a card character_book. */
export function chubLorebookData(value: any): any | undefined {
  let data = value;
  if (typeof data === 'string') {
    try { data = JSON.parse(data); } catch { return undefined; }
  }
  if (!data || typeof data !== 'object' || data.error) return undefined;
  if (data.entries && typeof data.entries === 'object') return data;
  for (const key of ['embedded_lorebook', 'character_book', 'lorebook', 'definition', 'data', 'node']) {
    if (data[key] !== undefined && data[key] !== value) {
      const book = chubLorebookData(data[key]);
      if (book) return book;
    }
  }
  return undefined;
}

/**
 * Current Chub importer: SillyTavern src/endpoints/content-manager.js.
 * Repository file paths follow GitLab v4 URL encoding. Older Chub deployments use the download POST.
 */
export async function chubImportLorebook(node: ChubNode, f: FetchFn): Promise<Lorebook> {
  let details: any;
  let raw: any;
  const errors: string[] = [];
  const path = chubPath(node.fullPath);
  const metadataUrl = `${CHUB_API}/api/lorebooks/${path}?full=true`;
  try {
    const response = await f(metadataUrl, { method: 'GET', headers: H });
    if (response.status === 401 || response.status === 403) throw new Error(`Доступ Chub запрещён (HTTP ${response.status}): GET /api/lorebooks/${path}`);
    if (response.ok) {
      const data = await response.json();
      details = data?.node ?? data?.data?.node ?? data?.data ?? data;
      raw = chubLorebookData(details);
    } else {
      errors.push(`GET metadata: HTTP ${response.status}`);
    }
  } catch (error: any) {
    if (/Доступ Chub запрещён/.test(error?.message ?? '')) throw error;
    errors.push(`GET metadata: ${String(error?.message ?? error)}`);
  }
  const projectId = details?.project_id ?? details?.projectId ?? details?.id ?? node.id;
  const candidates: { url: string; init: any; label: string }[] = [];
  if (Number.isSafeInteger(Number(projectId)) && Number(projectId) > 0) {
    const root = `${CHUB_API}/api/v4/projects/${Number(projectId)}/repository/files/`;
    for (const file of ['raw%252Fsillytavern_raw.json', 'raw%2Fsillytavern_raw.json']) {
      candidates.push({
        url: root + file + '/raw',
        init: { method: 'GET', headers: H },
        label: `GET project ${projectId}/${file}`,
      });
    }
  }
  candidates.push({
    url: `${CHUB_API}/api/lorebooks/download`,
    init: { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullPath: 'lorebooks/' + decodeURIComponent(path), format: 'SILLYTAVERN' }) },
    label: 'POST /api/lorebooks/download',
  });
  for (const candidate of candidates) {
    if (raw) break;
    try {
      const response = await f(candidate.url, candidate.init);
      if (response.status === 401 || response.status === 403) throw new Error(`Доступ Chub запрещён (HTTP ${response.status}): ${candidate.label}`);
      if (!response.ok) {
        errors.push(`${candidate.label}: HTTP ${response.status}`);
        continue;
      }
      raw = chubLorebookData(await response.json());
      if (!raw) errors.push(`${candidate.label}: ответ не содержит записей`);
    } catch (error: any) {
      if (/Доступ Chub запрещён/.test(error?.message ?? '')) throw error;
      errors.push(`${candidate.label}: ${String(error?.message ?? error)}`);
    }
  }
  if (!raw) throw new Error('Не удалось импортировать лорбук Chub.\n' + errors.join('\n'));
  return { ...importLorebook(raw, node.name), name: raw.name || node.name,
    cover: node.avatar || details?.max_res_url || details?.avatar_url || raw.cover || raw.extensions?.airp_cover, source: `chub:${node.fullPath}` };
}

/** Download avatar image as data URI so it is stored locally. */
export async function fetchAsDataUri(url: string, f: FetchFn): Promise<string | undefined> {
  try {
    const res = await f(url, { headers: { 'User-Agent': APP_USER_AGENT } });
    if (!res.ok) return undefined;
    const { bytesToBase64 } = await import('./bytes');
    const type = res.headers.get?.('content-type') ?? 'image/png';
    return `data:${type};base64,${bytesToBase64(await bytesOf(res))}`;
  } catch { return undefined; }
}

export interface ChubProfile {
  id?: string;
  username: string;
  name: string;
  avatar?: string;
  description: string;
  followers?: number;
  following?: number;
}

export async function chubProfile(username: string, f: FetchFn): Promise<ChubProfile> {
  const response = await f(`${CHUB_API}/api/users/${encodeURIComponent(username)}?include_projects=false&nsfw=false&nsfl=false`, { headers: H });
  if (!response.ok) throw new Error(`Не удалось загрузить профиль (HTTP ${response.status})`);
  const data = await response.json();
  if (!data || data.error || !data.id) throw new Error('Профиль автора не найден');
  const number = (...values: unknown[]) => values.find((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0) as number | undefined;
  return {
    id: String(data.id),
    username: data.username ?? data.user_name ?? username,
    name: data.name || data.username || username,
    avatar: data.avatar_url,
    description: data.bio ?? data.description ?? '',
    followers: number(data.followers_count, data.follower_count, data.n_followers, data.followers?.length, data.followers),
    following: number(data.following_count, data.n_following, data.following?.length, data.following),
  };
}

/** User projects come from the profile API, independently of catalog search ranking. */
export async function chubAuthorProjects(username: string, kind: 'characters' | 'lorebooks', f: FetchFn): Promise<ChubNode[]> {
  const all = new Map<string, any>();
  for (let page = 1; ; page++) {
    const query = new URLSearchParams({
      include_projects: 'true', exclude_mine: 'false', nsfw: 'true', nsfl: 'false',
      first: '100', page: String(page),
    });
    const response = await f(`${CHUB_API}/api/users/${encodeURIComponent(username)}?${query}`, { headers: H });
    if (!response.ok) throw new Error(`Не удалось загрузить работы автора (HTTP ${response.status}, страница ${page})`);
    const data = await response.json();
    if (data?.error) throw new Error('Chub вернул ошибку загрузки работ автора');
    const projects = data?.projects ?? data?.data?.projects;
    const nodes = Array.isArray(projects) ? projects : projects?.nodes;
    if (!Array.isArray(nodes)) throw new Error('Chub не вернул список работ автора');
    let added = 0;
    for (const node of nodes) {
      const path = node.fullPath ?? node.full_path;
      const key = path || (node.id !== undefined ? String(node.id) : undefined);
      if (key && !all.has(key)) { all.set(key, node); added++; }
    }
    // Some deployments return all projects and ignore page. Stop when no new projects arrive.
    if (nodes.length === 0 || added === 0 || projects?.pageInfo?.hasNextPage === false) break;
    const count = projects?.count ?? projects?.totalCount;
    if (typeof count === 'number' && count >= 0 && all.size >= count) break;
  }
  return [...all.values()].filter((raw: any) => {
    const path = String(raw.fullPath ?? raw.full_path ?? '');
    const namespace = raw.namespace ?? (/^lorebooks\//i.test(path) ? 'lorebooks' : 'characters');
    return namespace === kind;
  }).map(toNode);
}
