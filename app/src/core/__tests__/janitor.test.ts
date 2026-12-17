import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { clearJanitorCache, janitorAuthorProjects, janitorImportCharacter, janitorProfile, janitorSearchPage, resolveJanitorTagIds, stripHtml, toJanitorNode } from '../janitor';

const identify = { ok: true, status: 200, json: async () => ({ success: true, sessionToken: 'tok' }) };

beforeEach(() => clearJanitorCache());

test('Janitor tag filter resolves names, slugs and numeric ids', () => {
  assert.deepEqual(resolveJanitorTagIds('male, Enemies to Lovers, 9, unknown-tag'), [1, 45, 9]);
  assert.deepEqual(resolveJanitorTagIds(''), []);
});

test('Janitor archive nodes map public metadata without inventing fields', () => {
  const node = toJanitorNode({
    characterId: 'b0aa567e-a60f-4224-b1af-7bcfc72b9dda',
    name: 'Roan Kade',
    creatorName: 'SpicySphynx',
    creatorId: 'creator-1',
    rawDescription: '<p>Hello <strong>world</strong></p>',
    avatarDisplayUrl: 'https://media.example/card.webp',
    isNsfw: true,
    stats: { chat: 1234, favoritesCount: 55 },
    totalTokens: 900,
    tags: [{ id: 1, slug: 'male', name: '👨 Male' }],
    first_published_at: '2026-01-02T03:04:05Z',
  })!;
  assert.equal(node.id, 'b0aa567e-a60f-4224-b1af-7bcfc72b9dda');
  assert.equal(node.author, 'SpicySphynx');
  assert.equal(node.authorId, 'creator-1');
  assert.equal(node.chats, 1234);
  assert.equal(node.favorites, 55);
  assert.equal(node.nsfw, true);
  assert.equal(node.avatar, 'https://media.example/card.webp');
  assert.deepEqual(node.topics, ['male']);
  assert.equal(node.tagline, 'Hello world');
  assert.equal(node.description, '<p>Hello <strong>world</strong></p>');
  assert.equal(stripHtml('<p>a &amp; b</p><br>c'), 'a & b c');
  assert.equal(toJanitorNode({ name: 'no id' }), undefined);
});

test('Janitor search sends search, sort and resolved tag ids and fills a full SFW page', async () => {
  let listUrls: string[] = [];
  let listHeaders: any = {};
  const makeBatch = (prefix: string, sfwCount: number) => [
    ...Array.from({ length: 50 - sfwCount }, (_, i) => ({ characterId: `${prefix}-n${i}`, name: 'NSFW card', isNsfw: true })),
    ...Array.from({ length: sfwCount }, (_, i) => ({ characterId: `${prefix}-s${i}`, name: `${prefix} SFW ${i}`, isNsfw: false, creatorName: 'Writer', stats: { chat: 100 + i, favoritesCount: 2 } })),
  ];
  const page = await janitorSearchPage({ search: '  roan ', tags: 'male', sort: 'chat_count', page: 1, perPage: 24, nsfw: false }, async (url, init) => {
    if (url.includes('/api/liberator/identify')) return identify;
    listUrls.push(url);
    listHeaders = init.headers;
    const offset = new URL(url).searchParams.get('offset');
    return {
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        hasMore: true,
        characters: offset === '0' ? makeBatch('a', 10) : makeBatch('b', 14),
      }),
    };
  });
  assert.equal(listUrls.length, 2);
  const params = new URL(listUrls[0]).searchParams;
  assert.equal(params.get('sort'), 'chat_count');
  assert.equal(params.get('search'), 'roan');
  assert.equal(params.get('tagIds'), '1');
  assert.equal(params.get('limit'), '50');
  assert.equal(params.get('offset'), '0');
  assert.equal(new URL(listUrls[1]).searchParams.get('offset'), '50');
  assert.equal(listHeaders['X-Session-Token'], 'tok');
  assert.equal(page.nodes.length, 24);
  assert.ok(page.nodes.every((node) => !node.nsfw));
  assert.equal(page.nodes[0].name, 'a SFW 0');
  assert.equal(page.nodes[0].chats, 100);
  assert.equal(page.hasNext, true);
});

test('Janitor SFW paging keeps consistent pages and reuses cached batches', async () => {
  let calls = 0;
  const fetchPage = async (url: string) => {
    if (url.includes('/api/liberator/identify')) return identify;
    calls++;
    const offset = Number(new URL(url).searchParams.get('offset'));
    const batchIndex = offset / 50;
    const characters = Array.from({ length: 50 }, (_, i) => ({
      characterId: `${batchIndex}-${i}`,
      name: `Card ${batchIndex}-${i}`,
      isNsfw: i >= 12,
    }));
    return { ok: true, status: 200, json: async () => ({ success: true, hasMore: true, characters }) };
  };
  const query = { search: 'sfw-paging', tags: '', sort: 'chat_count' as const, page: 1, perPage: 24, nsfw: false };
  const first = await janitorSearchPage(query, fetchPage);
  assert.equal(first.nodes.length, 24);
  assert.equal(first.hasNext, true);
  assert.equal(calls, 2);

  const second = await janitorSearchPage({ ...query, page: 2 }, fetchPage);
  assert.equal(second.nodes.length, 24);
  assert.equal(calls, 4);
  assert.notEqual(first.nodes[0].id, second.nodes[0].id);

  const cachedFirst = await janitorSearchPage(query, fetchPage);
  assert.equal(cachedFirst.nodes.length, 24);
  assert.equal(cachedFirst.nodes[0].id, first.nodes[0].id);
  assert.equal(calls, 4);
});

test('Janitor random page uses only parallel offset-0 queries and keeps SFW filtering', async () => {
  const urls: string[] = [];
  const page = await janitorSearchPage({ search: 'random-test', tags: '', sort: 'random', page: 1, perPage: 24, nsfw: false }, async (url) => {
    if (url.includes('/api/liberator/identify')) return identify;
    urls.push(url);
    const params = new URL(url).searchParams;
    const sort = params.get('sort') || 's';
    const chars = [
      ...Array.from({ length: 45 }, (_, i) => ({ characterId: `${sort}-n${i}`, name: 'NSFW', isNsfw: true })),
      ...Array.from({ length: 5 }, (_, i) => ({ characterId: `${sort}-s${i}`, name: `SFW ${sort} ${i}`, isNsfw: false })),
    ];
    return { ok: true, status: 200, json: async () => ({ success: true, hasMore: true, characters: chars }) };
  });
  assert.equal(urls.length, 5);
  for (const url of urls) {
    const params = new URL(url).searchParams;
    assert.equal(params.get('offset'), '0');
    assert.equal(params.get('limit'), '50');
    assert.equal(params.get('search'), 'random-test');
    assert.equal(params.get('countOnly'), null);
  }
  assert.equal(new Set(urls.map((url) => new URL(url).searchParams.get('sort'))).size, 5);
  assert.equal(page.nodes.length, 24);
  assert.ok(page.nodes.every((node) => !node.nsfw));
  assert.equal(new Set(page.nodes.map((node) => node.id)).size, 24);
  assert.equal(page.hasNext, true);
});

test('Janitor author profile and works load from DataCat creator endpoints', async () => {
  const urls: string[] = [];
  const fetchMock = async (url: string) => {
    if (url.includes('/api/liberator/identify')) return identify;
    urls.push(url);
    if (/\/api\/creators\/creator-1$/.test(url)) {
      return {
        ok: true, status: 200, json: async () => ({ success: true, creator: {
          creatorId: 'creator-1', userName: 'Writer', avatarDisplayUrl: 'https://media.example/avatar.webp',
          aboutMeHtml: '<p>Hello bio</p>', followersCount: '42', charCount: 2, totalChats: '900',
        } }),
      };
    }
    if (url.includes('/api/creators/creator-1/characters')) {
      const offset = Number(new URL(url).searchParams.get('offset'));
      const list = offset === 0 ? [
        { characterId: 'a1', name: 'A1', creatorName: 'Writer', creatorId: 'creator-1', avatar: 'https://media.example/a1.webp', isNsfw: false, chatCount: '123', tags: [{ slug: 'fluff' }] },
        { characterId: 'a2', name: 'A2', creatorName: 'Writer', creatorId: 'creator-1', avatar: 'https://media.example/a2.webp', isNsfw: true, stats: { chat: 456 } },
      ] : [];
      return { ok: true, status: 200, json: async () => ({ success: true, total: 2, list }) };
    }
    throw new Error(`unexpected URL ${url}`);
  };
  const profile = await janitorProfile('creator-1', fetchMock);
  assert.equal(profile.id, 'creator-1');
  assert.equal(profile.username, 'Writer');
  assert.equal(profile.avatar, 'https://media.example/avatar.webp');
  assert.equal(profile.description, '<p>Hello bio</p>');
  assert.equal(profile.followers, 42);
  assert.equal(profile.characters, 2);
  assert.equal(profile.chats, 900);

  const works = await janitorAuthorProjects('creator-1', fetchMock);
  assert.equal(works.length, 2);
  assert.equal(works[0].id, 'a1');
  assert.equal(works[0].authorId, 'creator-1');
  assert.equal(works[0].chats, 123);
  assert.deepEqual(works[0].topics, ['fluff']);
  assert.equal(works[1].chats, 456);
  assert.equal(works[1].nsfw, true);
  assert.ok(urls.some((url) => url.includes('/api/creators/creator-1/characters?')));
  assert.ok(urls.some((url) => url.includes('limit=100') && url.includes('availability=all')));
});

test('Janitor import converts archived Character Card V2 fields', async () => {
  const node = toJanitorNode({ characterId: 'u1', name: 'Roan', creatorName: 'SpicySphynx' })!;
  const detail = {
    success: true,
    character: {
      character_id: 'u1',
      name: 'Roan Kade',
      creator_name: 'SpicySphynx',
      description: '<p>Public HTML bio</p>',
      personality: 'PERSONALITY',
      scenario: 'SCENARIO',
      first_message: 'FIRST MESSAGE',
      example_dialogs: 'EXAMPLES',
      system_prompt: 'SYSTEM',
      post_history_instructions: 'POST',
      blurb: 'Short blurb',
      tags: [{ id: 1, slug: 'male', name: '👨 Male' }],
      avatarDisplayUrl: 'https://media.example/card.webp',
      downloads_disabled: false,
      creator_chat_download_policy: 'allow',
      chara_card_v2_json: { data: { name: 'Roan', alternate_greetings: ['ALT'], extensions: { foo: 'bar' } } },
    },
  };
  const character = await janitorImportCharacter(node, async (url) => {
    if (url.includes('/api/liberator/identify')) return identify;
    assert.ok(url.endsWith('/api/characters/u1'));
    return { ok: true, status: 200, json: async () => detail };
  });
  assert.equal(character.name, 'Roan Kade');
  assert.equal(character.description, 'PERSONALITY');
  assert.equal(character.firstMessage, 'FIRST MESSAGE');
  assert.equal(character.scenario, 'SCENARIO');
  assert.equal(character.exampleMessages, 'EXAMPLES');
  assert.equal(character.systemPrompt, 'SYSTEM');
  assert.equal(character.postHistoryInstructions, 'POST');
  assert.deepEqual(character.tags, ['male']);
  assert.deepEqual(character.alternateGreetings, ['ALT']);
  assert.equal(character.creator, 'SpicySphynx');
  assert.equal(character.creatorNotes, '<p>Public HTML bio</p>');
  assert.equal(character.avatar, 'https://media.example/card.webp');
  assert.equal(character.shortDescription, 'Short blurb');
  assert.deepEqual(character.extensions, { foo: 'bar' });
  assert.equal(character.source, 'janitor:u1');
});

test('Janitor import respects creator download restrictions', async () => {
  const locked = toJanitorNode({ characterId: 'u2', name: 'Locked', downloads_disabled: true })!;
  await assert.rejects(janitorImportCharacter(locked, async () => { throw new Error('should not fetch'); }), /запретил/);
  const node = toJanitorNode({ characterId: 'u3', name: 'Restricted' })!;
  await assert.rejects(janitorImportCharacter(node, async (url) => {
    if (url.includes('/api/liberator/identify')) return identify;
    return { ok: true, status: 200, json: async () => ({ success: true, character: { name: 'Restricted', creator_chat_download_policy: 'redirect' } }) };
  }), /ограничил/);
});
