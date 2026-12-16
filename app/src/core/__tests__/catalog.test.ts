import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toNode, chubProfile, chubSearch } from '../chub';
import { splitLinks, webUrl } from '../links';
import { renderMarkdown } from '../markdown';

test('authors resolve from API metadata and explicit anonymous status wins', () => {
  assert.equal(toNode({ id: 1, fullPath: 'characters/writer/card' }).author, 'writer');
  assert.equal(toNode({ id: 1, fullPath: 'writer/card', user: { username: 'api-writer' } }).author, 'api-writer');
  assert.equal(toNode({ id: 1, fullPath: 'writer/card', is_anonymous: true }).author, undefined);
  assert.equal(toNode({ id: 1, fullPath: 'Anonymous/card' }).anonymous, true);
});

test('profile retains public avatar and counts without inventing unavailable fields', async () => {
  const profile = await chubProfile('writer', async (url) => {
    assert.ok(url.includes('/api/users/writer?'));
    return { ok: true, json: async () => ({ id: 17, username: 'writer', avatar_url: 'https://example.org/avatar.webp', bio: 'Hello', followers_count: 0 }) };
  });
  assert.equal(profile.avatar, 'https://example.org/avatar.webp');
  assert.equal(profile.followers, 0);
  assert.equal(profile.following, undefined);
});

test('author works use paginated creator filtering', async () => {
  await chubSearch({ search: '', tags: '', excludeTags: '', sort: 'created_at', page: 2, perPage: 24, nsfw: false, kind: 'characters', creatorId: '17' }, async (url) => {
    const query = new URL(url).searchParams;
    assert.equal(query.get('creator'), '17');
    assert.equal(query.get('page'), '2');
    return { ok: true, json: async () => ({ data: { nodes: [] } }) };
  });
});

test('search page reports more results from API count so the UI can paginate', async () => {
  const { chubSearchPage } = await import('../chub');
  const nodes = Array.from({ length: 24 }, (_, i) => ({ id: i + 1, fullPath: `writer/card-${i}`, name: `Card ${i}`, topics: [] }));
  const last = await chubSearchPage({ search: '', tags: '', excludeTags: '', sort: 'download_count', page: 1, perPage: 24, nsfw: false, kind: 'characters' }, async () => ({
    ok: true, json: async () => ({ data: { count: 25, nodes } }),
  }));
  assert.equal(last.nodes.length, 24);
  assert.equal(last.hasNext, true);
  const end = await chubSearchPage({ search: '', tags: '', excludeTags: '', sort: 'download_count', page: 2, perPage: 24, nsfw: false, kind: 'characters' }, async () => ({
    ok: true, json: async () => ({ data: { count: 25, nodes: [{ id: 25, fullPath: 'writer/card-24', name: 'Card 24', topics: [] }] } }),
  }));
  assert.equal(end.nodes.length, 1);
  assert.equal(end.hasNext, false);
});

test('plain URLs and labeled links are clickable while other schemes remain text', () => {
  const links = splitLinks('Открой [нажать](https://example.org/path) или https://example.org/next.');
  assert.deepEqual(links.filter((p) => p.url).map((p) => [p.text, p.url]), [
    ['нажать', 'https://example.org/path'],
    ['https://example.org/next', 'https://example.org/next'],
  ]);
  assert.equal(webUrl('javascript:alert(1)'), undefined);
  assert.equal(webUrl('file:///etc/passwd'), undefined);
  assert.match(renderMarkdown('[нажать](https://example.org)'), /<a href="https:\/\/example.org"/);
});

test('author projects load from the profile even when catalog search finds nothing', async () => {
  const { chubAuthorProjects } = await import('../chub');
  const projects = await chubAuthorProjects('writer', 'characters', async (url) => {
    assert.ok(url.includes('/api/users/writer?'));
    assert.equal(new URL(url).searchParams.get('include_projects'), 'true');
    assert.equal(new URL(url).searchParams.get('nsfw'), 'true');
    return { ok: true, json: async () => ({ projects: { nodes: [
      { id: 1, fullPath: 'writer/card', name: 'Card', topics: [] },
      { id: 2, fullPath: 'lorebooks/writer/book', name: 'Book', topics: [] },
      { id: 3, fullPath: 'writer/hidden', name: 'Hidden', nsfw: true, topics: [] },
    ] } }) };
  });
  assert.deepEqual(projects.map((p) => p.name), ['Card', 'Hidden']);
});

test('missing author projects is an API error rather than an empty list', async () => {
  const { chubAuthorProjects } = await import('../chub');
  await assert.rejects(chubAuthorProjects('writer', 'characters', async () => ({
    ok: true, json: async () => ({ id: 1, username: 'writer' }),
  })), /не вернул список/);
});

test('author projects fetch later server pages and deduplicate cards', async () => {
  const { chubAuthorProjects } = await import('../chub');
  const requested: number[] = [];
  const projects = await chubAuthorProjects('writer', 'characters', async (url) => {
    const page = Number(new URL(url).searchParams.get('page'));
    requested.push(page);
    const nodes = page === 1
      ? [{ id: 1, fullPath: 'writer/first', name: 'First', topics: [] }]
      : page === 2
        ? [{ id: 1, fullPath: 'writer/first', topics: [] }, { id: 2, fullPath: 'writer/second', name: 'Second', topics: [] }]
        : [];
    return { ok: true, json: async () => ({ projects: { nodes } }) };
  });
  assert.deepEqual(requested, [1, 2, 3]);
  assert.deepEqual(projects.map((p) => p.name), ['First', 'Second']);
});

test('author project pagination stops when server ignores page', async () => {
  const { chubAuthorProjects } = await import('../chub');
  let calls = 0;
  const projects = await chubAuthorProjects('writer', 'characters', async () => {
    calls++;
    assert.ok(calls <= 2);
    return { ok: true, json: async () => ({ projects: { nodes: [{ id: 1, fullPath: 'writer/card', topics: [] }] } }) };
  });
  assert.equal(calls, 2);
  assert.equal(projects.length, 1);
});
