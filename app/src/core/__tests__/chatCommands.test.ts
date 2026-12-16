import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clearedContext, compactedContext, compactMessageIds, contextVersion, commandSuggestions, parseChatCommand, deferContextAction, summaryChunks } from '../chatCommands';
import type { Chat } from '../types';

const fixture = () => ({
  id: 'chat', sessionId: 'old', summary: 'old summary', memory: 'manual memory', updatedAt: 1,
  messages: Array.from({ length: 10 }, (_, i) => ({ id: String(i), role: 'user', pinned: i === 0, excluded: i === 1, swipes: [{ text: String(i) }], swipeIndex: 0 })),
} as Chat);

test('slash menu filters and parses exact commands without sending arguments', () => {
  assert.equal(commandSuggestions('/').length, 6);
  assert.deepEqual(commandSuggestions('/co').map(c => c.name), ['compact', 'context']);
  assert.equal(parseChatCommand(' /CLEAR '), 'clear');
  assert.equal(parseChatCommand('/compact extra'), undefined);
  assert.deepEqual(commandSuggestions('normal /clear'), []);
});
test('clear retains transcript, excludes pinned messages too, clears memory, rotates session', () => {
  const original = fixture(); const result = clearedContext(original, 'new');
  assert.equal(result.messages.length, 10);
  assert.ok(result.messages.every(m => m.excluded));
  assert.equal(result.summary, ''); assert.equal(result.memory, ''); assert.equal(result.sessionId, 'new');
  assert.equal(original.summary, 'old summary'); assert.equal(original.messages[0].excluded, false);
});
test('compact summarizes only old active unpinned messages and preserves recent six', () => {
  const original = fixture(); const ids = compactMessageIds(original);
  assert.deepEqual([...ids], ['2', '3']);
  const result = compactedContext(original, ids, 'new summary', 'new');
  assert.equal(result.summary, 'new summary'); assert.equal(result.memory, original.memory);
  assert.equal(result.messages[0].excluded, false);
  assert.ok(result.messages.slice(4).every(m => !m.excluded));
  assert.equal(result.messages.length, original.messages.length);
  assert.equal(original.messages[2].excluded, false);
});
test('short or cleared chats have nothing to compact', () => {
  const chat = fixture(); chat.messages = chat.messages.slice(-6);
  assert.equal(compactMessageIds(chat).size, 0);
  assert.equal(compactMessageIds(clearedContext(fixture(), 'new')).size, 0);
});
test('stale context detection ignores usage accounting, detects new messages and edits', () => {
  const chat = fixture(); const before = contextVersion(chat);
  assert.equal(contextVersion({ ...chat, updatedAt: 12, tokenUsage: {} }), before);
  assert.notEqual(contextVersion({ ...chat, memory: 'changed' }), before);
  assert.notEqual(contextVersion({ ...chat, messages: chat.messages.slice(1) }), before);
});
test('action waits five seconds and commits once', () => {
  let callback = () => {}; let calls = 0;
  deferContextAction(() => calls++, (cb, ms) => { assert.equal(ms, 5000); callback = cb; return () => {}; });
  assert.equal(calls, 0); callback(); callback(); assert.equal(calls, 1);
});
test('cancel prevents queued timer callback from applying context changes', () => {
  let callback = () => {}; let calls = 0; let cancelled = false;
  const cancel = deferContextAction(() => calls++, cb => { callback = cb; return () => { cancelled = true; }; });
  cancel(); callback(); assert.equal(calls, 0); assert.equal(cancelled, true);
});
test('large transcripts are chunked without losing text or splitting emoji', () => {
  const text = 'test😀'.repeat(200);
  const chunks = summaryChunks(text, 17);
  assert.equal(chunks.join(''), text);
  assert.ok(chunks.every(c => !/[\uD800-\uDBFF]$/.test(c)));
});
