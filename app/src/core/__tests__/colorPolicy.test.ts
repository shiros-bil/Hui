import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colorPreference, stripColorMarkup } from '../colorPolicy';
import { buildPrompt, defaultPreset } from '../prompt';
import { blankCharacter } from '../cards';
const message = (text: string, role = 'user', extra: any = {}): any => ({ role, swipes: [{ text }], swipeIndex: 0, ...extra });
test('explicit color refusal persists through later neutral turns and can be reversed', () => {
  const history = [message('Не используй больше цветной текст'), message('Scene', 'assistant'), message('Продолжай')];
  assert.equal(colorPreference(history), 'off');
  assert.equal(colorPreference([...history, message('Включи цвета')]), 'on');
  assert.equal(colorPreference([...history, message('Включи цвета', 'assistant')]), 'off');
  assert.equal(colorPreference([message('Do not use colors')]), 'off');
  assert.equal(colorPreference([message('Привет')]), undefined);
});
test('plain output keeps emphasis, literal code and URL paths intact', () => {
  assert.equal(stripColorMarkup('/blue/hi/blue/ **after**'), 'hi **after**');
  assert.equal(stripColorMarkup(String.raw`\/blue\/hi\/blue\/ **after**`), 'hi **after**');
  assert.equal(stripColorMarkup('```json\n{"x":"/blue/hi/blue/"}\n```'), '```json\n{"x":"/blue/hi/blue/"}\n```');
  assert.equal(stripColorMarkup('https://example.com/blue/path'), 'https://example.com/blue/path');
});
test('user refusal is repeated as a current preference without mandatory color quotas', () => {
  const char = blankCharacter({ id: 'a', name: 'A' });
  const chat: any = { id: 'c', characterIds: ['a'], lorebookIds: [], disabledLorebookIds: [], messages: [message('Не используй цвета')], authorsNote: '', summary: '', memory: '', chatInstructions: '', contextDepth: 0 };
  const out = buildPrompt({ chat, characters: [char], speaker: char, userName: 'U', preset: defaultPreset(), lorebooks: [], regex: [], maxContext: 16000, maxResponse: 1000, charsPerToken: 4 });
  assert.ok(out.sections.some(s => s.content.includes('USER COLOR PREFERENCE: OFF')));
  assert.ok(!out.messages.some(m => m.content.includes('Actively use 1 to 3')));
});
