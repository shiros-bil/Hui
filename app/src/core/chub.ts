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
  starCount: number; downloads: number; avatar: string; nsfw: boolean; tokens?: number;
}

export type ChubSort = 'download_count' | 'star_count' | 'last_activity_at' | 'created_at' | 'rating' | 'n_tokens';

export interface ChubQuery { search: string; tags: string; excludeTags: string; sort: ChubSort; page: number; perPage: number; nsfw: boolean; kind: 'characters' | 'lorebooks' }

const H = { 'User-Agent': APP_USER_AGENT, Accept: 'application/json' };

function toNode(n: any): ChubNode {
  return {
    id: n.id, fullPath: n.fullPath ?? n.full_path, name: n.name ?? '', tagline: n.tagline ?? '', description: n.description ?? '',
    topics: n.topics ?? [], starCount: n.starCount ?? n.star_count ?? 0, downloads: n.nChats ?? n.downloadCount ?? n.n_downloads ?? 0,
    avatar: n.avatar_url ?? n.max_res_url ?? `${CHUB_AVATARS}/${n.fullPath}/avatar.webp`, nsfw: !!(n.nsfw_image || (n.topics ?? []).includes('NSFW')), tokens: n.nTokens,
  };
}

export async function chubSearch(q: ChubQuery, f: FetchFn): Promise<ChubNode[]> {
  const p = new URLSearchParams({
    search: q.search, first: String(q.perPage), page: String(q.page), sort: q.sort, asc: 'false',
    nsfw: String(q.nsfw), nsfl: String(q.nsfw), include_forks: 'true', namespace: q.kind, venus: 'false', chub: 'true',
  });
  if (q.tags.trim()) p.set('topics', q.tags.trim());
  if (q.excludeTags.trim()) p.set('excludetopics', q.excludeTags.trim());
  const res = await f(`${CHUB_API}/search?${p}`, { headers: H });
  if (!res.ok) throw new Error(`Chub недоступен (HTTP ${res.status})`);
  const j = await res.json();
  const nodes = j?.data?.nodes ?? j?.nodes ?? [];
  return nodes.map(toNode);
}

export async function chubDetails(fullPath: string, kind: 'characters' | 'lorebooks', f: FetchFn): Promise<any> {
  const res = await f(`${CHUB_API}/api/${kind}/${fullPath}?full=true`, { headers: H });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json())?.node;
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
  const res = await f(`${CHUB_AVATARS}/${node.fullPath}/chara_card_v2.png`, { headers: { 'User-Agent': APP_USER_AGENT } });
  if (!res.ok) throw new Error(`Не удалось получить карточку (API: ${String((firstErr as any)?.message ?? 'нет данных')}; PNG: HTTP ${res.status})`);
  const c = characterFromPng(await bytesOf(res));
  return { ...c, source: `chub:${node.fullPath}`, shortDescription: c.shortDescription || node.tagline };
}

/** Lorebook: details API first (definition.embedded_lorebook), then the legacy download endpoint. */
export async function chubImportLorebook(node: ChubNode, f: FetchFn): Promise<Lorebook> {
  let raw: any;
  try {
    const n = await chubDetails(node.fullPath, 'lorebooks', f);
    raw = n?.definition?.embedded_lorebook ?? (n?.definition?.entries ? n.definition : undefined);
  } catch { /* fall through */ }
  if (!raw) {
    const res = await f(`${CHUB_API}/api/lorebooks/download`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ fullPath: node.fullPath, format: 'SILLYTAVERN', version: 'main' }) });
    if (!res.ok) throw new Error(`Не удалось скачать лорбук (HTTP ${res.status})`);
    raw = await res.json();
  }
  return { ...importLorebook(raw, node.name), name: raw?.name || node.name, source: `chub:${node.fullPath}` };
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
