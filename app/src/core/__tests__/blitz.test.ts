import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLITZ_PROMPT, readBlitz, chooseBlitz, expireBlitz, canOfferBlitz, blitzRemaining, blitzDisplay } from '../blitz';
const menu = (value: unknown) => 'Сцена\n\n```ai-blitz\n' + JSON.stringify(value) + '\n```';
const event = { situation: 'Что делать?', options: [{ label: 'Уклониться', chance: 70 }, { label: 'Защититься' }] };
test('reads optional chance including zero, hides a partial streaming menu', () => {
  assert.deepEqual(readBlitz(menu(event))?.event, event);
  assert.equal(readBlitz(menu({ ...event, options: [{ label: 'Прыгнуть', chance: 0 }] }))?.event.options[0].chance, 0);
  assert.equal(blitzDisplay('Сцена\n```ai-blitz\n{"situation":'), 'Сцена');
  assert.equal(readBlitz('```ai-blitz\n{'), null);
});
test('rejects malformed menus, too many options, bad percentages and trailing consequences', () => {
  for (const value of [{}, { ...event, options: [] }, { ...event, options: Array(4).fill({ label: 'X' }) }, { ...event, options: [{ label: 'X', chance: 101 }] }, { ...event, options: [{ label: 'X' }, { label: 'X' }] }]) assert.equal(readBlitz(menu(value)), null);
  assert.equal(readBlitz(menu(event) + '\nПоследствия заранее'), null);
});
test('choice stays in the same scene, consumes menu and safely quotes custom actions', () => {
  const chosen = chooseBlitz(menu(event), '<script>test</script>\n**Действие**');
  assert.ok(chosen.startsWith('Сцена'));
  assert.ok(chosen.includes('✓ Выбрано:'));
  assert.ok(!chosen.includes('<script>'));
  assert.ok(chosen.includes('\\*\\*Действие\\*\\*'));
  assert.equal(readBlitz(chosen), null);
  assert.throws(() => chooseBlitz(chosen, 'Ещё раз'));
  assert.throws(() => chooseBlitz(menu(event), ' '));
});
test('the model prompt contains a working menu example', () => {
  const block = BLITZ_PROMPT.match(/```ai-blitz\n[\s\S]*?\n```/);
  assert.ok(block);
  assert.equal(readBlitz(block[0])?.event.options.length, 3);
});

test('optional seconds supports unlimited choices and rejects invalid deadlines', () => {
  assert.ok(readBlitz(menu({ ...event, seconds: 5 })));
  assert.ok(readBlitz(menu({ ...event, seconds: null })));
  for (const seconds of [0, -1, 0.5, 301, '5', false]) assert.equal(readBlitz(menu({ ...event, seconds })), null);
});

test('timeout consumes the menu, records no chosen action and clamps elapsed time', () => {
  const expired = expireBlitz(menu({ ...event, seconds: 5 }));
  assert.ok(expired.includes('Не успел среагировать'));
  assert.ok(!expired.includes('Выбрано:'));
  assert.equal(readBlitz(expired), null);
  assert.throws(() => expireBlitz(menu(event)));
  assert.equal(blitzRemaining(6000, 1000), 5000);
  assert.equal(blitzRemaining(6000, 6000), 0);
  assert.equal(blitzRemaining(6000, 8000), 0);
});

test('blitz pauses for two ordinary replies after a choice, timeout or pending event', () => {
  const make = (text: string, role = 'assistant', extra: any = {}): any => ({ role, swipes: [{ text }], swipeIndex: 0, ...extra });
  for (const text of ['> ✓ Выбрано: Dodge', '> ⏱ Не успел среагировать', menu(event)]) {
    const history = [make(text)];
    assert.equal(canOfferBlitz(history), false);
    history.push(make('Continue', 'user'), make('Consequence'));
    assert.equal(canOfferBlitz(history), false);
    history.push(make('Secret', 'assistant', { hidden: true }));
    assert.equal(canOfferBlitz(history), false);
    history.push(make('The scene develops'));
    assert.equal(canOfferBlitz(history), true);
  }
  assert.equal(canOfferBlitz([]), true);
});
