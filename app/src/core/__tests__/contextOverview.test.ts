import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPrompt, defaultPreset } from '../prompt';
import { blankCharacter } from '../cards';
import { estimateTokens } from '../util';

const character = blankCharacter({ id: 'a', name: 'Alice', description: 'A guard', personality: 'Calm', scenario: 'A gate', firstMessage: 'Welcome', exampleMessages: 'Alice: Hello' });
const message = (id: string, role: string, text: string): any => ({ id, role, name: role === 'user' ? 'Bob' : 'Alice', swipes: [{ text }], swipeIndex: 0, pinned: false, excluded: false });
const chat: any = { id: 'c', characterIds: ['a'], lorebookIds: [], disabledLorebookIds: [], messages: [message('greeting', 'assistant', 'Welcome'), message('u1', 'user', 'Hello'), message('a1', 'assistant', 'Come in')], authorsNote: '', chatInstructions: '', summary: '', memory: '', contextDepth: 0 };
const build = (extra: any = {}) => buildPrompt({ chat, characters: [character], speaker: character, persona: { id: 'p', name: 'Bob', description: 'A traveler' } as any, userName: 'U', preset: defaultPreset(), lorebooks: [], regex: [], maxContext: 16000, maxResponse: 1000, charsPerToken: 4, ...extra });
test('overview groups greeting with the card, counts persona, and separates full history', () => {
  const result = build();
  assert.ok(result.overview.character >= estimateTokens('Welcome', 4));
  assert.ok(result.overview.persona > 0);
  assert.ok(result.overview.system > 0);
  assert.equal(result.overview.history, estimateTokens('Hello', 4) + estimateTokens('Come in', 4));
  assert.equal(Object.values(result.overview).reduce((sum, n) => sum + n, 0), result.totalTokens);
});
test('enabled tools increase only the system category', () => {
  const base = build().overview;
  for (const flags of [{ fileTools: true }, { blitzReplies: true }, { fileTools: true, blitzReplies: true }]) {
    const current = build(flags).overview;
    assert.ok(current.system > base.system);
    assert.equal(current.character, base.character);
    assert.equal(current.persona, base.persona);
    assert.equal(current.history, base.history);
  }
});
test('history overview includes turns outside the current model window', () => {
  const messages = [chat.messages[0], ...Array.from({ length: 50 }, (_, i) => message(String(i), i % 2 ? 'assistant' : 'user', 'Story '.repeat(100)))];
  const result = build({ chat: { ...chat, messages }, maxContext: 3000, maxResponse: 300 });
  assert.ok(result.droppedMessages > 0);
  assert.equal(result.overview.history, messages.slice(1).reduce((sum: number, m: any) => sum + estimateTokens(m.swipes[0].text, 4), 0));
});
