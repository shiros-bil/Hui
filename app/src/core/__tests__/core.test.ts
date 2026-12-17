import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activateLore, importLorebook, exportLorebookST, newEntry, newLorebook } from '../lorebook';
import { blankCharacter, characterFromPng, characterToPng, cardToCharacter, BLANK_PNG_B64, readPngText } from '../cards';
import { base64ToBytes, b64ToUtf8, utf8ToB64 } from '../bytes';
import { renderMarkdown, isInteractive, renderMarkdownRaw } from '../markdown';
import { buildPrompt, defaultPreset, pickSpeaker, formatThinking } from '../prompt';
import { buildOpenAIBody, buildAnthropicBody, newProvider, sessionHeaders, formatFor, sseEvents, runChat, DEFAULT_PARAMS, ApiError } from '../providers';
import { windowsFromHeaders, windowsFromUsageJson } from '../opencode';
import { applyMacros, sessionId } from '../util';
import type { Chat } from '../types';

const chatWith = (texts: [string, string][], extra: Partial<Chat> = {}): Chat => ({
  id: 'c', title: 't', characterIds: ['a'], lorebookIds: [], disabledLorebookIds: [], sessionId: 's', authorsNote: '', authorsNoteDepth: 2,
  chatInstructions: '', summary: '', memory: '', contextDepth: 0, createdAt: 0, updatedAt: 0,
  messages: texts.map(([role, t], i) => ({ id: 'm' + i, role: role as any, name: role === 'user' ? 'Bob' : 'Alice', characterId: role === 'user' ? undefined : 'a', swipes: [{ text: t, createdAt: 0 }], swipeIndex: 0, pinned: false, excluded: false, createdAt: 0 })),
  ...extra,
});

test('lorebook: keys, regex, secondary logic, constant, scan depth, budget', () => {
  const b = newLorebook({ scanDepth: 2, tokenBudget: 1000 });
  b.entries = [
    newEntry({ id: 'dragon', keys: ['дракон'], content: 'Драконы живут в горах', priority: 10 }),
    newEntry({ id: 're', keys: ['/sw(or|ord)d?/i'], content: 'Меч', priority: 5 }),
    newEntry({ id: 'sel', keys: ['king'], secondaryKeys: ['queen'], selective: true, selectiveLogic: 'AND_ANY', content: 'Royal' }),
    newEntry({ id: 'const', constant: true, content: 'Мир Эйра' }),
    newEntry({ id: 'old', keys: ['ancient'], content: 'Old' }),
    newEntry({ id: 'off', keys: ['дракон'], content: 'X', enabled: false }),
    newEntry({ id: 'whole', keys: ['cat'], matchWholeWords: true, content: 'Cat' }),
  ];
  const r = activateLore({ messages: ['ancient ruins', 'Я вижу ДРАКОНА и SWORD', 'the king alone, concatenate'], books: [b] });
  const ids = r.map((x) => x.entry.id);
  assert.ok(ids.includes('dragon'));
  assert.ok(ids.includes('re'));
  assert.ok(ids.includes('const'));
  assert.ok(!ids.includes('sel'), 'secondary key missing');
  assert.ok(!ids.includes('old'), 'outside scan depth');
  assert.ok(!ids.includes('off'));
  assert.ok(!ids.includes('whole'), 'whole word only');
  const r2 = activateLore({ messages: ['the king and queen', 'a cat'], books: [b] });
  assert.ok(r2.some((x) => x.entry.id === 'sel'));
  assert.ok(r2.some((x) => x.entry.id === 'whole'));
  // probability
  b.entries[0].probability = 0;
  assert.ok(!activateLore({ messages: ['дракон'], books: [b], random: () => 0.5 }).some((x) => x.entry.id === 'dragon'));
});

test('lorebook: recursion and token budget', () => {
  const b = newLorebook({ recursive: true, tokenBudget: 10 });
  b.entries = [newEntry({ id: 'a', keys: ['alpha'], content: 'mentions beta', priority: 2 }), newEntry({ id: 'b', keys: ['beta'], content: 'x'.repeat(200), priority: 1 })];
  const r = activateLore({ messages: ['alpha'], books: [b], charsPerToken: 4 });
  assert.deepEqual(r.map((x) => x.entry.id), ['a']); // b activated recursively but exceeds budget
  b.tokenBudget = 1000;
  assert.equal(activateLore({ messages: ['alpha'], books: [b] }).length, 2);
});

test('lorebook: SillyTavern import/export roundtrip', () => {
  const st = { entries: { 0: { uid: 0, key: ['a', 'b'], keysecondary: ['c'], comment: 'T', content: 'C', constant: false, selective: true, selectiveLogic: 3, order: 50, position: 4, disable: false, depth: 2, probability: 70, useProbability: true } } };
  const b = importLorebook(st, 'X');
  const e = b.entries[0];
  assert.deepEqual([e.keys, e.secondaryKeys, e.selectiveLogic, e.priority, e.position, e.depth, e.probability], [['a', 'b'], ['c'], 'AND_ALL', 50, 'at_depth', 2, 70]);
  const back = importLorebook(exportLorebookST(b));
  assert.equal(back.entries[0].selectiveLogic, 'AND_ALL');
  assert.equal(back.entries[0].position, 'at_depth');
});

test('cards: PNG V2/V3 roundtrip with unicode and embedded lorebook', () => {
  const lb = newLorebook({ name: 'LB' });
  lb.entries.push(newEntry({ keys: ['замок'], content: 'Старый замок' }));
  const c = blankCharacter({ name: 'Алиса 🐇', description: 'Описание', firstMessage: 'Привет, {{user}}!', tags: ['фэнтези'], lorebook: lb, alternateGreetings: ['Hi'] });
  const png = characterToPng(c, base64ToBytes(BLANK_PNG_B64));
  const t = readPngText(png);
  assert.ok(t.chara && t.ccv3);
  assert.equal(JSON.parse(b64ToUtf8(t.ccv3)).spec, 'chara_card_v3');
  const back = characterFromPng(png);
  assert.equal(back.name, 'Алиса 🐇');
  assert.equal(back.firstMessage, 'Привет, {{user}}!');
  assert.deepEqual(back.alternateGreetings, ['Hi']);
  assert.equal(back.lorebook?.entries[0].content, 'Старый замок');
  // re-export replaces chunks instead of duplicating
  const png2 = characterToPng(back, png);
  assert.equal(Object.keys(readPngText(png2)).length, 2);
});

test('cards: V1 flat JSON', () => {
  const c = cardToCharacter({ name: 'Bob', description: 'd', personality: 'p', first_mes: 'hi', mes_example: '<START>' });
  assert.equal(c.firstMessage, 'hi');
  assert.throws(() => cardToCharacter({ foo: 1 }));
});

test('bytes: utf8 base64 roundtrip', () => {
  const s = 'Тест ✓ 𝄞 emoji 🐇';
  assert.equal(b64ToUtf8(utf8ToB64(s)), s);
});

test('markdown: GFM rendered, XSS stripped', () => {
  const h = renderMarkdown('# T\n\n**b** *i* ||spoil|| $x^2$\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```js\nlet a\n```\n> q\n- [x] done');
  for (const s of ['<h1', '<strong>', '<em>', 'class="spoiler"', 'class="math"', '<table', '<pre>', '<blockquote', 'type="checkbox"']) assert.ok(h.includes(s), s);
  const evil = renderMarkdown('<img src=x onerror=alert(1)><script>alert(1)</script><a href="javascript:alert(1)">l</a><iframe src="https://x"></iframe><div style="color:red;background:url(https://evil)">s</div><span style="color: red">ok</span>');
  assert.ok(!/onerror|<script|javascript:|<iframe|url\(/i.test(evil), evil);
  assert.ok(evil.includes('color:red') || evil.includes('color: red'));
  const noHtml = renderMarkdown('<b>x</b> **y**', false);
  assert.ok(noHtml.includes('&lt;b&gt;') && noHtml.includes('<strong>'));
});

test('prompt: macros, persona, lore, author note depth, pinned, context trimming', () => {
  const ch = blankCharacter({ id: 'a', name: 'Alice', description: '{{char}} likes {{user}}', scenario: 'Forest', exampleMessages: '<START>\n{{char}}: hi' });
  ch.lorebook = newLorebook({ name: 'cb' });
  ch.lorebook.entries.push(newEntry({ keys: ['sword'], content: 'The sword of {{char}}', position: 'at_depth', depth: 1 }));
  const msgs: [string, string][] = Array.from({ length: 40 }, (_, i) => [i % 2 ? 'assistant' : 'user', `msg ${i} ` + 'x'.repeat(200)]);
  msgs.push(['user', 'I raise my sword']);
  const chat = chatWith(msgs, { authorsNote: 'Be dark', authorsNoteDepth: 2 });
  chat.messages[0].pinned = true;
  const out = buildPrompt({ chat, characters: [ch], speaker: ch, persona: { id: 'p', name: 'Bob', description: 'A knight', appearance: '', personality: '', biography: '', age: '30', speakingStyle: '', extra: '' }, userName: 'U', preset: defaultPreset(), lorebooks: [], regex: [], maxContext: 3000, maxResponse: 300, charsPerToken: 4 });
  const all = out.messages.map((m) => m.content).join('\n');
  assert.ok(all.includes('Alice likes Bob'));
  assert.ok(all.includes('A knight'));
  assert.ok(all.includes('The sword of Alice'));
  assert.ok(out.droppedMessages > 0);
  assert.ok(all.includes('msg 0 '), 'pinned message kept');
  const an = out.messages.findIndex((m) => m.content.includes('Be dark'));
  assert.ok(an >= 0);
  assert.ok(out.messages.slice(an + 1).filter(m => m.role !== 'system').length <= 2, 'author note keeps its history depth despite extra reminders');
  assert.ok(out.totalTokens <= 3000);
});

test('group speaker selection', () => {
  const a = blankCharacter({ id: 'a', name: 'Alice' }), b = blankCharacter({ id: 'b', name: 'Bob' });
  const chat = chatWith([['user', 'hey Bob, what do you think?']], { characterIds: ['a', 'b'] });
  assert.equal(pickSpeaker(chat, [a, b]).id, 'b');
});

test('providers: capability-aware bodies and session header', () => {
  const oai = newProvider('openai');
  const body = buildOpenAIBody(oai, { messages: [{ role: 'user', content: 'hi' }], params: { ...DEFAULT_PARAMS, topK: 40, repetitionPenalty: 1.1 }, model: 'm', stream: true, kind: 'chat' });
  assert.equal(body.top_k, undefined);
  assert.equal(body.repetition_penalty, undefined);
  const orr = buildOpenAIBody(newProvider('openrouter'), { messages: [], params: { ...DEFAULT_PARAMS, topK: 40, repetitionPenalty: 1.1 }, model: 'm', stream: false, kind: 'chat' });
  assert.equal(orr.top_k, 40);
  const an = buildAnthropicBody(newProvider('anthropic'), { messages: [{ role: 'system', content: 'S' }, { role: 'assistant', content: 'a' }, { role: 'user', content: 'u1' }, { role: 'user', content: 'u2' }], params: DEFAULT_PARAMS, model: 'c', stream: false, kind: 'chat' });
  assert.equal(an.system[0].text, 'S');
  assert.equal(an.messages[0].role, 'user');
  assert.equal(an.messages[an.messages.length - 1].content, 'u1\n\nu2');
  const go = newProvider('opencode-go');
  assert.deepEqual(sessionHeaders(go, { kind: 'chat', sessionId: 'abc' }), { 'x-opencode-session': 'abc' });
  assert.deepEqual(sessionHeaders(go, { kind: 'summary', sessionId: 'abc' }), { 'x-opencode-session': 'abc' });
  assert.equal(formatFor(go, 'qwen3.8-max'), 'anthropic');
  assert.equal(formatFor(go, 'minimax-m3'), 'anthropic');
  assert.equal(formatFor(go, 'kimi-k3'), 'openai');
  assert.equal(formatFor(oai, 'qwen3'), 'openai');
  assert.deepEqual(sessionHeaders(go, { kind: 'models', sessionId: 'abc' }), {});
  assert.deepEqual(sessionHeaders(oai, { kind: 'chat', sessionId: 'abc' }), {});
});

function fakeStream(chunks: string[], status = 200, headers: Record<string, string> = {}) {
  const enc = new TextEncoder();
  return {
    ok: status < 400, status,
    headers: new Map(Object.entries(headers)),
    body: new ReadableStream({ start(c) { for (const ch of chunks) c.enqueue(enc.encode(ch)); c.close(); } }),
    text: async () => chunks.join(''), json: async () => JSON.parse(chunks.join('')),
  };
}

test('providers: OpenAI SSE streaming split across chunk boundaries + headers', async () => {
  const p = newProvider('opencode-go'); p.model = 'm';
  let seen: any;
  const f = async (url: string, init: any) => { seen = { url, init }; return fakeStream(['data: {"choices":[{"delta":{"content":"Hel"}}]}\n', '\ndata: {"choices":[{"delta":{"content":"lo"}}]}\n\ndata: {"choices":[],"usage":{"prompt_tokens":5,"completion_tokens":2}}\n\ndata: [DONE]\n\n'], 200, { 'x-ratelimit-remaining-requests': '9' }); };
  const toks: string[] = [];
  const r = await runChat(p, 'k', { messages: [{ role: 'user', content: 'hi' }], params: DEFAULT_PARAMS, model: 'm', stream: true, kind: 'chat', sessionId: 'S1', onToken: (d) => toks.push(d) }, f);
  assert.equal(r.text, 'Hello');
  assert.deepEqual(toks, ['Hel', 'lo']);
  assert.equal(r.completionTokens, 2);
  assert.equal(seen.init.headers['x-opencode-session'], 'S1');
  assert.equal(seen.init.headers['User-Agent'], 'ai-rp-studio/1.0');
  assert.equal(seen.url, 'https://opencode.ai/zen/go/v1/chat/completions');
});

test('providers: anthropic stream + error classification', async () => {
  const p = newProvider('anthropic');
  const f = async () => fakeStream(['event: message_start\ndata: {"type":"message_start","message":{"usage":{"input_tokens":3}}}\n\n', 'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hi"}}\n\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":1}}\n\n']);
  const r = await runChat(p, 'k', { messages: [{ role: 'user', content: 'x' }], params: DEFAULT_PARAMS, model: 'c', stream: true, kind: 'chat' }, f);
  assert.equal(r.text, 'Hi');
  const bad = async () => ({ ok: false, status: 429, headers: new Map([['retry-after', '30']]), text: async () => '{"error":{"message":"Rate limit"}}' });
  await assert.rejects(runChat(p, 'k', { messages: [], params: DEFAULT_PARAMS, model: 'c', stream: false, kind: 'chat' }, bad), (e: any) => e instanceof ApiError && e.kind === 'rate' && e.retryAfter === 30);
  const auth = async () => ({ ok: false, status: 401, headers: new Map(), text: async () => 'invalid key' });
  await assert.rejects(runChat(p, 'k', { messages: [], params: DEFAULT_PARAMS, model: 'c', stream: false, kind: 'chat' }, auth), (e: any) => e.kind === 'auth');
});

test('sse: whole-body fallback', async () => {
  const out: string[] = [];
  for await (const d of sseEvents({ text: async () => 'data: a\n\ndata: b\n\n' })) out.push(d);
  assert.deepEqual(out, ['a', 'b']);
});

test('opencode: only real data, parsed from headers / json', () => {
  assert.deepEqual(windowsFromHeaders({ 'content-type': 'x' }), []);
  const w = windowsFromHeaders({ 'x-ratelimit-limit-requests': '100', 'x-ratelimit-remaining-requests': '25', 'x-ratelimit-reset-requests': '60' }, 1000);
  assert.equal(w[0].percent, 75);
  assert.equal(w[0].resetsAt, 61000);
  const j = windowsFromUsageJson({ rolling_5h: { used: 2, limit: 8, resets_at: 1700000000 }, weekly: { percent: 0.5 } }, 0);
  assert.equal(j.length, 2);
  assert.equal(j[0].label, 'Лимит 5 часов');
  assert.equal(j[0].percent, 25);
  assert.equal(j[1].label, 'Недельный лимит');
  assert.equal(j[1].percent, 50);
});

test('util: macros and session id', () => {
  assert.equal(applyMacros('{{char}} & {{ USER }} {{unknown}} <BOT>', { char: 'A', user: 'B' }), 'A & B {{unknown}} A');
  assert.match(sessionId(), /^[0-9a-f-]{36}$/);
});

test('chub: details API first, PNG fallback, lorebook from definition', async () => {
  const { chubImportCharacter, chubImportLorebook } = await import('../chub');
  const node = { id: 1, fullPath: 'u/c', name: 'C', tagline: 't', description: '', topics: [], starCount: 0, downloads: 0, avatar: 'https://a', nsfw: false };
  const calls: string[] = [];
  const f = async (url: string) => {
    calls.push(url);
    if (url.includes('/api/characters/u/c?full=true')) return { ok: true, status: 200, json: async () => ({ node: { name: 'C', topics: ['x'], definition: { name: 'C', personality: 'desc', first_message: 'hi', embedded_lorebook: { entries: [{ keys: ['k'], content: 'v' }] } } } }) };
    if (url.includes('/api/lorebooks/u/c?full=true')) return { ok: true, status: 200, json: async () => ({ node: { definition: { embedded_lorebook: { name: 'LB', entries: [{ keys: ['a'], content: 'b' }] } } } }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const c = await chubImportCharacter(node, f);
  assert.equal(c.description, 'desc');
  assert.equal(c.firstMessage, 'hi');
  assert.equal(c.lorebook?.entries[0].content, 'v');
  assert.equal(calls.length, 1);
  const lb = await chubImportLorebook(node, f);
  assert.equal(lb.name, 'LB');
  const png = characterToPng(blankCharacter({ name: 'P' }), base64ToBytes(BLANK_PNG_B64));
  const f2 = async (url: string) => (url.includes('charhub') ? { ok: true, status: 200, arrayBuffer: async () => png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength) } : { ok: false, status: 500, json: async () => ({}) });
  assert.equal((await chubImportCharacter(node, f2)).name, 'P');
});

test('prompt cache: request prefix is byte-identical between turns (lore + memory + trimming)', () => {
  const ch = blankCharacter({ id: 'a', name: 'Alice', description: 'desc' });
  const lb = newLorebook({ name: 'w' });
  lb.entries.push(newEntry({ keys: ['dragon'], content: 'Dragons are real' }), newEntry({ constant: true, content: 'World: Eyra' }));
  const base: [string, string][] = Array.from({ length: 60 }, (_, i) => [i % 2 ? 'assistant' : 'user', `turn ${i} ` + 'y'.repeat(120)]);
  const build = (msgs: [string, string][], summary = '') => buildPrompt({ chat: chatWith(msgs, { summary }), characters: [ch], speaker: ch, userName: 'U', preset: defaultPreset(), lorebooks: [{ ...lb, global: true }], regex: [], maxContext: 2400, maxResponse: 300, charsPerToken: 4, cacheFriendly: true });
  const sameUntil = (a: string[], b: string[]) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i; };
  let prev = build(base);
  let hits = 0, turns = 0;
  for (let t = 0; t < 12; t++) {
    const next: [string, string][] = [...base, ['user', `new ${t} ${t === 3 ? 'a dragon appears' : ''} ` + 'z'.repeat(100)], ['assistant', `reply ${t} ` + 'z'.repeat(100)]];
    const cur = build(next, t % 3 === 0 ? `summary ${t}` : '');
    const a = prev.messages.map((m) => JSON.stringify(m)), b = cur.messages.map((m) => JSON.stringify(m));
    const histStartPrev = prev.sections.findIndex((s) => s.block.startsWith('История'));
    const same = sameUntil(a, b);
    // System prefix must always be identical; dynamic lore/memory never appear before history.
    assert.ok(same >= histStartPrev, `turn ${t}: system prefix changed`);
    // messages[0] is the hidden formatting guide; sections start at messages[1].
    assert.ok(!cur.messages.slice(1, 1 + cur.sections.findIndex((s) => s.block.startsWith('История'))).some((m) => /Dragons are real|summary \d/.test(m.content)));
    assert.ok(cur.messages[0].content.startsWith('PRIORITY') && !cur.sections.some((s) => s.content.startsWith('PRIORITY')));
    assert.ok(cur.messages[0].content.length > 0 && cur.messages.some((m) => m.content.includes('World: Eyra')));
    turns++;
    if (same >= a.length - 4) hits++; // whole previous history reused
    prev = cur;
    base.push(...next.slice(base.length));
  }
  assert.ok(hits >= turns * 0.7, `history cache reuse too low: ${hits}/${turns}`);
  // anthropic: later system notes do not leak into the system prompt
  const an = buildAnthropicBody(newProvider('anthropic'), { messages: prev.messages, params: DEFAULT_PARAMS, model: 'c', stream: false, kind: 'chat' });
  assert.ok(!JSON.stringify(an.system).includes('Dragons are real'));
  assert.equal(an.system[0].cache_control.type, 'ephemeral');
});

test('translate: protects macros, skips Russian, chunks and joins segments', async () => {
  const { translateText, isMostlyCyrillic, protect, restore } = await import('../translate');
  assert.ok(isMostlyCyrillic('Привет, как дела?'));
  assert.ok(!isMostlyCyrillic('Hello there'));
  const p = protect('Hi {{user}}, I am {{char}}. <START>');
  assert.equal(restore(p.text.replace('[[0]]', '[ [0] ]'), p.tokens), 'Hi {{user}}, I am {{char}}. <START>');
  let calls = 0;
  const f = async (_u: string, init: any) => {
    calls++;
    const qs = String(init.body).split('&').map((x) => decodeURIComponent(x.slice(2)));
    const tr = (q: string) => q.replace('Hello', 'Привет').replace('friend', 'друг');
    return { ok: true, text: async () => JSON.stringify(qs.map((q) => [tr(q), 'en'])) };
  };
  assert.equal(await translateText('*waves* Hello {{user}}, friend', f), '*waves* Привет {{user}}, друг');
  assert.equal(await translateText('Уже по-русски', f), 'Уже по-русски');
  assert.equal(calls, 1);
  // captcha page → falls through endpoints and finally keeps the original
  const blocked = async () => ({ ok: true, text: async () => '<html>sorry</html>' });
  assert.equal(await translateText('Hello friend', blocked as any).catch(() => 'ERR'), 'ERR');
});

test('built-in regex scripts', async () => {
  const re = [
    { pattern: '<(think|thinking|reasoning)>[\\s\\S]*?</\\1>\\s*', flags: 'gi', replace: '' },
    { pattern: '([.!?…*"»”)~])[^.!?…*"»”)~]*$', flags: '', replace: '$1' },
    { pattern: '\\n{3,}', flags: 'g', replace: '\\n\\n' },
  ].map((r, i) => ({ id: String(i), name: '', enabled: true, applyTo: { user: false, ai: true, display: false, prompt: false }, ...r }));
  const { applyRegex } = await import('../prompt');
  assert.equal(applyRegex('<think>plan\nstuff</think>\n*Она улыбается.* "Привет!" Она пошла к', re, 'ai', false), '*Она улыбается.* "Привет!"');
  assert.equal(applyRegex('Всё хорошо.', re, 'ai', false), 'Всё хорошо.');
  assert.equal(applyRegex('без точки вообще', re, 'ai', false), 'без точки вообще');
});

test('thinking blocks', async () => {
  const { stripThinking, formatThinking } = await import('../prompt');
  assert.equal(stripThinking('<think>a\nb</think>\n\nHi'), 'Hi');
  assert.equal(stripThinking('<think>partial'), '');
  assert.ok(formatThinking('<think>x</think>Hi', true).includes('<details class="think">'));
  assert.equal(formatThinking('<think>x</think>Hi', false), 'Hi');
  const { looksLike } = await import('../translate');
  assert.ok(looksLike('Привет, как дела?', 'ru'));
  assert.ok(!looksLike('Hello there friend', 'ru'));
  assert.ok(looksLike('Hello there friend', 'en'));
});

test('stream: plain JSON body / empty answer become errors or text', async () => {
  const { runChat, DEFAULT_PARAMS } = await import('../providers');
  const cfg: any = { id: 'p', name: 'x', kind: 'custom', format: 'openai', baseUrl: 'https://x/v1', model: 'm', models: [], maxContext: 8000, stream: true, params: DEFAULT_PARAMS, extraBody: '', extraHeaders: '' };
  const mk = (body: string) => async () => ({ ok: true, status: 200, headers: new Headers(), text: async () => body, body: null });
  const req: any = { messages: [{ role: 'user', content: 'hi' }], params: { ...DEFAULT_PARAMS, maxTokens: 10 }, model: 'm', stream: true, kind: 'chat', sessionId: 's' };
  assert.equal((await runChat(cfg, 'k', req, mk('{"choices":[{"message":{"content":"Hey"}}]}') as any)).text, 'Hey');
  await assert.rejects(runChat(cfg, 'k', req, mk('{"error":{"message":"No credits"}}') as any), /No credits/);
  await assert.rejects(runChat(cfg, 'k', req, mk('data: [DONE]\n\n') as any), /пустой ответ/);
  assert.equal((await runChat(cfg, 'k', req, mk('data: {"choices":[{"delta":{"reasoning_content":"hmm"}}]}\n\ndata: {"choices":[{"delta":{"content":"Yo"}}]}\n\ndata: [DONE]\n\n') as any)).text, '<think>hmm</think>\n\nYo');
});

test('attachments: text inline, photos as image parts per format', async () => {
  const { buildPrompt, defaultPreset } = await import('../prompt');
  const { buildOpenAIBody, buildAnthropicBody, buildGeminiBody, DEFAULT_PARAMS } = await import('../providers');
  const ch: any = { id: 'c', name: 'A', description: 'd', personality: '', scenario: '', firstMessage: '', alternateGreetings: [], exampleMessages: '', speakingStyle: '', systemPrompt: '', postHistoryInstructions: '', tags: [] };
  const m: any = { id: 'u', role: 'user', name: 'U', swipes: [{ text: 'look', createdAt: 0 }], swipeIndex: 0, pinned: false, excluded: false, createdAt: 0,
    attachments: [{ id: 'i', kind: 'image', name: 'p.jpg', mime: 'image/jpeg', size: 1 }, { id: 't', kind: 'text', name: 'notes.txt', mime: 'text/plain', size: 3, text: 'HELLO_FILE' }] };
  const chat: any = { id: 'x', characterIds: ['c'], lorebookIds: [], disabledLorebookIds: [], messages: [m], sessionId: 's', authorsNote: '', authorsNoteDepth: 4, chatInstructions: '', summary: '', memory: '', contextDepth: 0 };
  const out = buildPrompt({ chat, characters: [ch], speaker: ch, userName: 'U', preset: defaultPreset(), lorebooks: [], regex: [], maxContext: 8000, maxResponse: 500, charsPerToken: 3.5 } as any);
  const last = [...out.messages].reverse().find((x) => x.role === 'user')!;
  assert.ok(last.content.includes('HELLO_FILE') && last.imageRefs?.length === 1);
  const msgs = out.messages.map(({ imageRefs, ...x }) => (imageRefs ? { ...x, images: [{ mime: 'image/jpeg', data: 'QUJD' }] } : x));
  const req: any = { messages: msgs, params: DEFAULT_PARAMS, model: 'm', stream: false, kind: 'chat', sessionId: 's' };
  const cfg: any = { kind: 'custom', params: DEFAULT_PARAMS, extraBody: '' };
  const o = buildOpenAIBody(cfg, req) as any;
  assert.equal(o.messages.find((x: any) => Array.isArray(x.content)).content[1].image_url.url, 'data:image/jpeg;base64,QUJD');
  const a = buildAnthropicBody({ ...cfg, kind: 'anthropic' }, req) as any;
  assert.equal(a.messages.at(-1).content.find((b: any) => b.type === 'image').source.data, 'QUJD');
  const g = buildGeminiBody(cfg, req) as any;
  assert.equal(g.contents.at(-1).parts[1].inline_data.data, 'QUJD');
});

test('colored text markup', async () => {
  const { renderMarkdown } = await import('../markdown');
  assert.equal(renderMarkdown('/blue/hi **there**/blue/').trim(), '<p><span class="clr clr-blue">hi </span><strong><span class="clr clr-blue">there</span></strong></p>');
  assert.ok(!renderMarkdown('and/or red/blue/green').includes('clr'));
  assert.ok(!renderMarkdown('/red/text/blue/').includes('clr'));
  assert.ok(renderMarkdown('/PURPLE/x/purple/', false).includes('clr-purple'));
});

test('V3 card background asset round-trips; media links render inline', () => {
  const ch = cardToCharacter({ spec: 'chara_card_v3', data: { name: 'B', assets: [{ type: 'icon', uri: 'ccdefault:' }, { type: 'background', uri: 'https://x.com/bg.gif', name: 'bg', ext: 'gif' }] } });
  assert.equal(ch.background, 'https://x.com/bg.gif');
  const png = characterToPng(ch, base64ToBytes(BLANK_PNG_B64));
  assert.equal(characterFromPng(png).background, 'https://x.com/bg.gif');
  assert.equal(cardToCharacter({ spec: 'chara_card_v3', data: { name: 'C', assets: [{ type: 'background', uri: 'embeded://a.png' }] } }).background, undefined);
  const html = renderMarkdown('see https://x.com/a.gif and https://x.com/v.mp4.');
  assert.match(html, /<img class="media" src="https:\/\/x.com\/a.gif"/);
  assert.match(html, /<video class="media" src="https:\/\/x.com\/v.mp4" controls/);
});

test('author HTML with scripts/controls goes to the sandboxed frame; plain HTML stays sanitized', () => {
  assert.equal(isInteractive('<div onclick="x()">a</div>'), true);
  assert.equal(isInteractive('<style>.a{}</style>hi'), true);
  assert.equal(isInteractive('Use `<script>` tags like this'), false);
  assert.equal(isInteractive('<b style="color:red">hi</b> *ok*'), false);
  assert.match(renderMarkdownRaw('<script>go()</script>'), /<script>go\(\)<\/script>/);
  assert.doesNotMatch(renderMarkdown('<script>go()</script><b onclick="x">b</b>'), /<script|onclick/);
});

test('card music: V3 audio assets, RisuAI additionalAssets, PNG __asset chunks', () => {
  const ch = cardToCharacter({ spec: 'chara_card_v3', data: { name: 'M', assets: [
    { type: 'icon', uri: 'ccdefault:' },
    { type: 'x-risu-asset', uri: 'https://x.com/rain.mp3', name: 'rain.mp3', ext: 'mp3' },
    { type: 'x-risu-asset', uri: 'https://x.com/pic.png', name: 'pic', ext: 'png' },
    { type: 'audio', uri: 'data:audio/ogg;base64,AAAA', name: 'theme', ext: 'ogg' },
    { type: 'x-risu-asset', uri: 'embeded://assets/a.mp3', name: 'a', ext: 'mp3' },
  ], extensions: { risuai: { additionalAssets: [['bgm.mp3', '__asset:1', 'mp3'], ['img', '__asset:2', 'png']] } } } }, undefined, { 'chara-ext-asset_:1': 'QUJD' });
  assert.deepEqual(ch.music?.map((t) => [t.name, t.uri]), [['rain', 'https://x.com/rain.mp3'], ['theme', 'data:audio/ogg;base64,AAAA'], ['bgm', 'data:audio/mpeg;base64,QUJD']]);
  assert.equal(cardToCharacter({ name: 'N' }).music, undefined);
});

test('detectMechanics: game widgets vs decoration', async () => {
  const { detectMechanics } = await import('../mechanics');
  const { hiddenSystemPrompt } = await import('../prompt');
  assert.equal(detectMechanics('<div><b>HP</b> 40/100<br><b>Gold</b>: 25<br>Inventory: sword</div>').interactive, true);
  assert.equal(detectMechanics('<table><tr><td>Сила</td><td>5</td></tr><tr><td>Ловкость</td><td>3</td></tr></table>').interactive, true);
  assert.equal(detectMechanics('<div>x</div><script>document.onclick=()=>sendToAI("hi")</script>').interactive, true);
  assert.equal(detectMechanics('<div style="font-family:serif"><p>Дорогой друг, уезжай на закате.</p></div>').interactive, false);
  assert.equal(detectMechanics('<style>.t{}</style><div><button onclick="a()">Лето</button><div>Фото</div></div><script>function a(){}</script>').interactive, false);
  assert.equal(detectMechanics('/red/hi/red/ <span style="color:red">HP 5/5 gold: 3</span>').interactive, false);
  assert.equal(detectMechanics('```html\n<div>HP 10/10 Gold: 5</div>\n```').interactive, false);
  assert.match(hiddenSystemPrompt(true, true), /INTERACTIVE WIDGET/);
  assert.doesNotMatch(hiddenSystemPrompt(true, false), /INTERACTIVE WIDGET|sandbox/);
});

test('rich media: SVG/video/audio/CSS images go to the frame; scripts stripped when JS is off', async () => {
  const { needsFrame, renderFrameHtml } = await import('../markdown');
  assert.equal(needsFrame('<svg viewBox="0 0 1 1"><circle r="1"/></svg>'), true);
  assert.equal(needsFrame('<video src="https://x/a.mp4" autoplay muted></video>'), true);
  assert.equal(needsFrame('<div style="background:url(https://x/a.gif)">x</div>'), true);
  assert.equal(needsFrame('<b>hi</b> https://x.com/a.gif'), false);
  const h = renderFrameHtml('<svg><circle r="1"/></svg><script>bad()</script><b onclick="bad()">b</b><a href="javascript:bad()">l</a>', false);
  assert.doesNotMatch(h, /<script|onclick|javascript:/);
  assert.match(h, /<svg>/);
  assert.match(renderMarkdown('https://x.com/song.mp3'), /<audio[^>]+song\.mp3/);
});

test('translateMessage: translates leftover lines only, keeps code/style/macros', async () => {
  const { translateMessage } = await import('../translate');
  const sent: string[] = [];
  const f: any = async (_u: string, init: any) => {
    const qs = String(init.body).split('&').map((x: string) => decodeURIComponent(x.slice(2)));
    sent.push(...qs);
    return { ok: true, text: async () => JSON.stringify(qs.map((q: string) => [q.replace('Hello there', 'Привет').replace('She smiles', 'Она улыбается'), 'en'])) };
  };
  const src = '*Она смотрит на тебя.*\n"Hello there, {{user}}!"\n<style>.a{color:red}</style>\n*She smiles*';
  const out = await translateMessage(src, f, 'ru');
  assert.equal(out, '*Она смотрит на тебя.*\n"Привет, {{user}}!"\n<style>.a{color:red}</style>\n*Она улыбается*');
  assert.equal(sent.length, 2);
  assert.ok(sent.every((q) => !q.includes('color:red') && !q.includes('Она смотрит')));
});

test('stripDashes keeps hyphens, lists, ranges and code', async () => {
  const { stripDashes } = await import('../dashes');
  assert.equal(stripDashes('*Она замерла — словно что-то услышала.*'), '*Она замерла, словно что-то услышала.*');
  assert.equal(stripDashes('— Привет, — сказала она.'), 'Привет, сказала она.');
  assert.equal(stripDashes('Кто-то в 10–12.'), 'Кто-то в 10-12.');
  assert.equal(stripDashes('- пункт\n- второй'), '- пункт\n- второй');
  assert.equal(stripDashes('```\na — b\n```'), '```\na — b\n```');
});

test('thinking budget: request bodies per API and fallback when refused', async () => {
  const P = await import('../providers');
  const base = (kind: any, reasoning: any) => ({ ...P.newProvider(kind), reasoning });
  const req: any = { messages: [{ role: 'user', content: 'hi' }], params: { ...P.newProvider('openai').params, maxTokens: 1000 }, model: 'm', stream: false, kind: 'chat' };
  assert.equal((P.buildOpenAIBody(base('openai', 'off'), req) as any).reasoning_effort, 'none');
  const ds: any = P.buildOpenAIBody(base('deepseek', 'off'), req);
  assert.deepEqual([ds.reasoning_effort, ds.thinking, ds.enable_thinking], ['none', { type: 'disabled' }, false]);
  assert.deepEqual((P.buildOpenAIBody(base('openrouter', 'min'), req) as any).reasoning, { effort: 'minimal' });
  assert.equal((P.buildOpenAIBody(base('openai', undefined), req) as any).reasoning_effort, undefined);
  assert.equal((P.buildOpenAIBody(base('opencode-go', undefined), req) as any).reasoning_effort, 'low');
  const an: any = P.buildAnthropicBody(base('anthropic', 'low'), req);
  assert.deepEqual([an.thinking, an.max_tokens, an.temperature], [{ type: 'enabled', budget_tokens: 2048 }, 3048, 1]);
  const ge: any = P.buildGeminiBody(base('gemini', 'off'), req);
  assert.deepEqual(ge.generationConfig.thinkingConfig, { thinkingBudget: 0 });
  // Refused twice → third request carries no thinking params.
  const bodies: any[] = [];
  const f: any = async (_u: string, init: any) => {
    bodies.push(JSON.parse(init.body));
    if (bodies.length < 3) return { ok: false, status: 400, headers: new Map(), text: async () => JSON.stringify({ error: { message: 'Unrecognized request argument supplied: reasoning_effort' } }) };
    return { ok: true, status: 200, headers: new Map(), json: async () => ({ choices: [{ message: { content: 'OK' } }] }) };
  };
  const r = await P.runChat(base('openai', 'off'), 'k', req, f);
  assert.equal(r.text, 'OK');
  assert.deepEqual(bodies.map((b) => b.reasoning_effort), ['none', 'low', undefined]);
});

test('GLM-5.3 reasoning maps to provider low/high/max and reserves output tokens', async () => {
  const P = await import('../providers');
  const base = (kind: any, reasoning: any) => ({ ...P.newProvider(kind), reasoning });
  const req: any = { messages: [{ role: 'user', content: 'hi' }], params: { ...P.newProvider('openai').params, maxTokens: 1000 }, model: 'glm-5.3', stream: false, kind: 'chat' };

  const mx: any = P.buildOpenAIBody(base('opencode-go', 'max'), req);
  assert.equal(mx.reasoning_effort, 'max');
  assert.equal(mx.max_tokens, 1000 + P.THINK_BUDGET.max);
  assert.equal(mx.thinking, undefined);

  // Highest existing level ("high") is the deepest level for GLM-5.3, not its middle "high".
  const hi: any = P.buildOpenAIBody(base('opencode-go', 'high'), req);
  assert.equal(hi.reasoning_effort, 'max');
  assert.equal(hi.max_tokens, 1000 + P.THINK_BUDGET.max);

  const med: any = P.buildOpenAIBody(base('custom', 'medium'), req);
  assert.equal(med.reasoning_effort, 'high');
  assert.equal(med.max_tokens, 1000 + P.THINK_BUDGET.high);

  // GLM-5.3 cannot be switched off without a provider error — use its shortest mode instead.
  const off: any = P.buildOpenAIBody(base('deepseek', 'off'), req);
  assert.equal(off.reasoning_effort, 'low');
  assert.equal(off.thinking, undefined);
  assert.equal(off.max_tokens, 1000 + P.THINK_BUDGET.low);

  const or: any = P.buildOpenAIBody(base('openrouter', 'max'), { ...req, model: 'z-ai/glm-5.3' });
  assert.deepEqual(or.reasoning, { effort: 'max' });
  assert.equal(or.max_tokens, 1000 + P.THINK_BUDGET.max);

  // Generic OpenAI-compatible max level also gets the reasoning headroom.
  const gm: any = P.buildOpenAIBody(base('openai', 'max'), { ...req, model: 'm' });
  assert.equal(gm.reasoning_effort, 'max');
  assert.equal(gm.max_tokens, 1000 + P.THINK_BUDGET.max);
  // A server that rejects the larger max_tokens is retried without the extra headroom.
  const bodies: any[] = [];
  const f: any = async (_u: string, init: any) => {
    bodies.push(JSON.parse(init.body));
    if (bodies.length === 1) return { ok: false, status: 400, headers: new Map(), text: async () => JSON.stringify({ error: { message: 'max_tokens is too large' } }) };
    return { ok: true, status: 200, headers: new Map(), json: async () => ({ choices: [{ message: { content: 'OK' } }] }) };
  };
  assert.equal((await P.runChat(base('openai', 'max'), 'k', { ...req, model: 'm' }, f)).text, 'OK');
  assert.equal(bodies[0].max_tokens, 1000 + P.THINK_BUDGET.max);
  assert.equal(bodies[1].max_tokens, 1000);
  assert.equal(bodies[1].reasoning_effort, 'max');
});

test('formatThinking respects hidden reasoning during streaming', async () => {
  const { formatThinking } = await import('../prompt');
  assert.equal(formatThinking('<think>hmm', false, true), '');
  assert.match(formatThinking('<think>hmm', true, true), /class="think live" open/);
  assert.equal(formatThinking('<think>hmm</think>\n\nHi', false, true), 'Hi');
  assert.match(formatThinking('<think>hmm</think>\n\nHi', true, false), /<details class="think"><summary>/);
});

test('fixMarkup repairs Markdown broken by the translator', async () => {
  const { fixMarkup, protect } = await import('../translate');
  assert.equal(fixMarkup('* Она улыбнулась. * « Привет , друг ! »'), '*Она улыбнулась.* «Привет, друг!»');
  assert.equal(fixMarkup('** Жирный ** и || секрет ||'), '**Жирный** и ||секрет||');
  assert.equal(fixMarkup('* пункт с *курсивом*'), '* пункт с *курсивом*');
  assert.equal(fixMarkup('2 * 3 * 4'), '2 * 3 * 4');
  assert.equal(protect('/red/ вау /red/').text, '[[0]] вау [[1]]');
});

test('hidden reasoning never leaks before an answer or when generation stops', () => {
  for (const tag of ['think', 'thinking', 'reasoning']) {
    assert.equal(formatThinking(`<${tag}>secret`, false, true), '');
    assert.equal(formatThinking(`<${tag}>secret`, false, false), '');
    assert.equal(formatThinking(`<${tag}>secret</${tag}>`, false, false), '');
    assert.equal(formatThinking(`<${tag}>secret</${tag}>Answer`, false, true), 'Answer');
  }
  assert.equal(formatThinking('<thi', false, true), '');
});
test('blitz result cards render with HTML disabled and retain escaped actions', () => {
  for (const html of [true, false]) {
    const chosen = renderMarkdown('Scene\n\n> ✓ Выбрано: Dodge\n\nConsequences', html);
    assert.match(chosen, /class="blitz-result"/);
    assert.ok(chosen.includes('ВЫБРАНО'));
    assert.ok(chosen.includes('Dodge'));
    assert.ok(chosen.includes('Consequences'));
    assert.match(renderMarkdown('> ⏱ Не успел среагировать', html), /ВРЕМЯ ВЫШЛО/);
    assert.ok(!renderMarkdown('> Regular quote', html).includes('blitz-result'));
  }
});

test('color rules reach the leading system and the reply reminder; blitz availability follows history', () => {
  const ch = blankCharacter({ id: 'a', name: 'Alice' });
  const build = (chat: Chat, enabled = true, continueText?: string) => buildPrompt({ chat, characters: [ch], speaker: ch, userName: 'U', preset: defaultPreset(), lorebooks: [], regex: [], maxContext: 16000, maxResponse: 1000, charsPerToken: 4, blitzReplies: enabled, continueText });
  const ready = build(chatWith([['user', 'A threat appears']]));
  assert.ok(ready.messages[0].content.includes('Colors are optional, not a quota'));
  assert.ok(!ready.sections.some(s => s.block === 'Стиль: цветовые акценты'));
  assert.ok(ready.sections.some(s => s.content.includes('BLITZ STATUS: available')));
  const cooldown = build(chatWith([['assistant', '> ✓ Выбрано: Dodge'], ['user', 'Continue']]));
  assert.ok(cooldown.sections.some(s => s.content.includes('BLITZ STATUS: unavailable')));
  assert.ok(build(chatWith([]), true, 'Scene').sections.some(s => s.content.includes('BLITZ STATUS: unavailable')));
  assert.ok(!build(chatWith([]), false).sections.some(s => /BLITZ STATUS|RP mechanic: Blitz/.test(s.content)));
});

test('color boundaries across paragraphs and bold do not expose syntax or break emphasis', () => {
  for (const allowHtml of [true, false]) {
    for (const src of ['/blue/hi **/blue/after**', '/blue/hi\n\nthere/blue/ **after**', '/red/text/blue/ **after**', '/BLUE/hi/blue/ **after**']) {
      const html = renderMarkdown(src, allowHtml);
      assert.ok(!html.includes('/blue/') && !html.includes('/red/') && !html.includes('**'), html);
      assert.ok(html.includes('<strong>after</strong>'), html);
    }
    assert.ok(renderMarkdown('/blue/unclosed', allowHtml).includes('unclosed'));
    assert.ok(!renderMarkdown('/blue/unclosed', allowHtml).includes('/blue/'));
    assert.ok(renderMarkdown('`/blue/literal/blue/`', allowHtml).includes('<code>/blue/literal/blue/</code>'));
    assert.ok(renderMarkdown('https://example.com/blue/path', allowHtml).includes('href="https://example.com/blue/path"'));
  }
});

test('escaped GLM-style color boundaries render instead of leaking raw delimiters', () => {
  const src = String.raw`\/blue\/hello\/blue\/ **after**`;
  const html = renderMarkdown(src);
  assert.ok(html.includes('clr-blue'), html);
  assert.ok(html.includes('<strong>after</strong>'), html);
  assert.ok(!html.includes('/blue/'), html);
});
