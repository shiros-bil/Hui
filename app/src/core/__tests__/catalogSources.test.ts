import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { janitorToCatalogItem, searchCatalogPage } from '../catalog';
import { clearJanitorCache } from '../janitor';

const identify = { ok: true, status: 200, json: async () => ({ success: true, sessionToken: 'tok' }) };
const query = { source: 'all' as const, kind: 'characters' as const, search: '', tags: '', sort: 'popular' as const, page: 1, perPage: 24, nsfw: false };

beforeEach(() => clearJanitorCache());

test('combined catalog merges Chub and Janitor AI pages and reports pagination', async () => {
  let chubParams: URLSearchParams | undefined;
  let datacatParams: URLSearchParams | undefined;
  const page = await searchCatalogPage(query, async (url) => {
    if (url.startsWith('https://api.chub.ai/search?')) {
      chubParams = new URL(url).searchParams;
      return { ok: true, json: async () => ({ data: { count: 50, nodes: [
        { id: 1, fullPath: 'writer/one', name: 'One', topics: [] },
        { id: 2, fullPath: 'writer/two', name: 'Two', topics: [] },
      ] } }) };
    }
    if (url.includes('/api/liberator/identify')) return identify;
    if (url.includes('/api/characters/recent-public')) {
      datacatParams = new URL(url).searchParams;
      return { ok: true, json: async () => ({ success: true, hasMore: false, characters: [
        { characterId: 'j1', name: 'J1', isNsfw: false },
        { characterId: 'j2', name: 'J2', isNsfw: false },
      ] }) };
    }
    throw new Error(`unexpected URL ${url}`);
  });
  assert.equal(chubParams?.get('sort'), 'download_count');
  assert.equal(chubParams?.get('nsfw'), 'false');
  assert.equal(datacatParams?.get('sort'), 'chat_count');
  assert.deepEqual(page.items.map((item) => item.name), ['One', 'J1', 'Two', 'J2']);
  assert.deepEqual(page.items.map((item) => item.source), ['chub', 'janitor', 'chub', 'janitor']);
  assert.equal(page.items[0].key, 'chub:characters:writer/one');
  assert.equal(page.items[1].key, 'janitor:j1');
  assert.equal(page.hasNext, true);
  assert.equal(page.errors, undefined);
});

test('combined catalog supports random sort on both sources', async () => {
  let chubSort = '';
  let chubNonce = '';
  const datacatUrls: string[] = [];
  const page = await searchCatalogPage({ ...query, sort: 'random' }, async (url) => {
    if (url.startsWith('https://api.chub.ai/search?')) {
      const params = new URL(url).searchParams;
      chubSort = params.get('sort') ?? '';
      chubNonce = params.get('_') ?? '';
      return { ok: true, json: async () => ({ data: { count: 10, nodes: [{ id: 1, fullPath: 'writer/rand', name: 'Rand', topics: [] }] } }) };
    }
    if (url.includes('/api/liberator/identify')) return identify;
    if (url.includes('/api/characters/recent-public')) {
      datacatUrls.push(url);
      return { ok: true, json: async () => ({ success: true, hasMore: true, characters: [{ characterId: 'jr1', name: 'Janitor Rand', isNsfw: false }] }) };
    }
    throw new Error(`unexpected URL ${url}`);
  });
  assert.equal(chubSort, 'random');
  assert.ok(chubNonce.length > 0);
  assert.equal(datacatUrls.length, 6);
  for (const url of datacatUrls) {
    const params = new URL(url).searchParams;
    assert.equal(params.get('offset'), '0');
    assert.equal(params.get('limit'), '50');
    assert.equal(params.get('countOnly'), null);
  }
  assert.deepEqual(page.items.map((item) => item.name), ['Rand', 'Janitor Rand']);
});

test('Janitor catalog items keep author id for the in-app author profile', () => {
  const item = janitorToCatalogItem({
    id: 'j1', name: 'J1', description: '', tagline: '', author: 'Writer', authorId: 'creator-1',
    avatar: '', nsfw: false, chats: 10, favorites: 2, topics: [], raw: {},
  });
  assert.equal(item.authorId, 'creator-1');
  assert.equal(item.authorUrl, 'https://janitorai.com/profiles/creator-1');
});

test('combined catalog keeps results from the healthy source when one API fails', async () => {
  const page = await searchCatalogPage(query, async (url) => {
    if (url.startsWith('https://api.chub.ai/search?')) return { ok: false, status: 503 };
    if (url.includes('/api/liberator/identify')) return identify;
    if (url.includes('/api/characters/recent-public')) {
      return { ok: true, json: async () => ({ success: true, hasMore: false, characters: [{ characterId: 'j1', name: 'J1', isNsfw: false }] }) };
    }
    throw new Error(`unexpected URL ${url}`);
  });
  assert.deepEqual(page.items.map((item) => item.name), ['J1']);
  assert.match(page.errors?.chub ?? '', /Chub недоступен/);
  assert.equal(page.errors?.janitor, undefined);
});

test('combined catalog fails only when both APIs fail', async () => {
  await assert.rejects(searchCatalogPage(query, async (url) => {
    if (url.includes('/api/liberator/identify')) return { ok: false, status: 500 };
    return { ok: false, status: 502 };
  }), /Chub недоступен.*Janitor AI/);
});

test('combined lorebooks mode queries Chub only', async () => {
  let touchedDatacat = false;
  const page = await searchCatalogPage({ ...query, kind: 'lorebooks' }, async (url) => {
    if (url.startsWith('https://api.chub.ai/search?')) {
      assert.equal(new URL(url).searchParams.get('namespace'), 'lorebooks');
      return { ok: true, json: async () => ({ data: { count: 1, nodes: [{ id: 7, fullPath: 'lorebooks/writer/book', name: 'Book', topics: [] }] } }) };
    }
    touchedDatacat = true;
    throw new Error(`unexpected URL ${url}`);
  });
  assert.equal(touchedDatacat, false);
  assert.deepEqual(page.items.map((item) => [item.name, item.kind]), [['Book', 'lorebooks']]);
  assert.equal(page.hasNext, false);
});
