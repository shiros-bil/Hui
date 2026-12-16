import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chubImportCharacter, chubImportLorebook, chubPath } from '../chub';
import { exportLorebookST, importLorebook, newLorebook } from '../lorebook';

const node = { id: 42, fullPath: 'lorebooks/author/book', name: 'Book', tagline: '', description: '', topics: [], starCount: 0, downloads: 0, avatar: 'https://example.org/cover.webp', nsfw: false };

test('standalone lorebook downloads repository JSON with GET and retains cover', async () => {
  const calls: string[] = [];
  const book = await chubImportLorebook(node, async (url, init) => {
    calls.push(url);
    assert.notEqual(init.method, 'POST');
    if (url.includes('/api/lorebooks/author/book?')) return { ok: true, json: async () => ({ node: { id: 99 } }) };
    assert.ok(url.includes('/api/v4/projects/99/repository/files/raw%252Fsillytavern_raw.json/raw'));
    return { ok: true, json: async () => ({ entries: { 0: { key: ['forest'], content: 'Green trees' } } }) };
  });
  assert.equal(calls.length, 2);
  assert.equal(book.entries[0].content, 'Green trees');
  assert.equal(book.cover, node.avatar);
});

test('metadata failure can use the known search project ID', async () => {
  const book = await chubImportLorebook(node, async (url) => {
    if (url.includes('/api/lorebooks/')) return { ok: false, status: 405 };
    assert.ok(url.includes('/projects/42/'));
    return { ok: true, json: async () => ({ entries: [] }) };
  });
  assert.equal(book.name, 'Book');
});

test('character metadata and public URLs normalize namespace exactly once', async () => {
  assert.equal(chubPath('https://chub.ai/characters/author/card?x=1'), 'author/card');
  assert.equal(chubPath('lorebooks/author/book'), 'author/book');
  const c = await chubImportCharacter({ ...node, fullPath: 'characters/author/card' }, async (url) => {
    assert.ok(url.includes('/api/characters/author/card?full=true'));
    return { ok: true, json: async () => ({ node: { definition: { name: 'Card', first_message: 'Hello' } } }) };
  });
  assert.equal(c.firstMessage, 'Hello');
});

test('cover survives SillyTavern export and import', () => {
  const original = newLorebook({ cover: node.avatar });
  assert.equal(importLorebook(exportLorebookST(original)).cover, node.avatar);
});

test('405 repository route falls back to single-encoded path', async () => {
  const calls: string[] = [];
  const book = await chubImportLorebook(node, async (url) => {
    calls.push(url);
    if (url.includes('/api/lorebooks/')) return { ok: true, json: async () => ({ node: { id: 99 } }) };
    if (url.includes('raw%252F')) return { ok: false, status: 405 };
    assert.ok(url.includes('raw%2Fsillytavern_raw.json'));
    return { ok: true, json: async () => ({ entries: [] }) };
  });
  assert.equal(calls.length, 3);
  assert.equal(book.name, 'Book');
});

test('legacy download fallback receives namespace and correct HTTP method', async () => {
  const book = await chubImportLorebook(node, async (url, init) => {
    if (!url.endsWith('/download')) return { ok: false, status: 405 };
    assert.equal(init.method, 'POST');
    assert.equal(JSON.parse(init.body).fullPath, 'lorebooks/author/book');
    return { ok: true, json: async () => ({ data: { entries: [{ keys: ['k'], content: 'v' }] } }) };
  });
  assert.equal(book.entries[0].content, 'v');
});

test('serialized metadata avoids download calls entirely', async () => {
  const book = await chubImportLorebook(node, async (url) => {
    assert.ok(url.includes('/api/lorebooks/author/book'));
    return { ok: true, json: async () => ({ node: { definition: JSON.stringify({ entries: [] }) } }) };
  });
  assert.equal(book.entries.length, 0);
});

test('access denial is reported without trying other routes', async () => {
  let calls = 0;
  await assert.rejects(chubImportLorebook(node, async () => {
    calls++;
    return { ok: false, status: 403 };
  }), /Доступ Chub запрещён/);
  assert.equal(calls, 1);
});

test('catalog cover wins over empty or stale metadata image URLs', async () => {
  for (const max_res_url of ['', 'https://example.org/stale.webp']) {
    const book = await chubImportLorebook(node, async () => ({ ok: true, json: async () => ({ node: { max_res_url, definition: { entries: [] } } }) }));
    assert.equal(book.cover, node.avatar);
  }
});
