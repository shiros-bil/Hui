import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyFileTools, FILE_FORMATS, activeAttachments } from '../fileTools';

const block = (ops: unknown) => '```ai-files\n' + JSON.stringify(ops) + '\n```';
let serial = 0;
const id = () => String(++serial);
test('creates all 20 formats and preserves exact content', () => {
  assert.equal(FILE_FORMATS.length, 20);
  for (const ext of FILE_FORMATS) {
    const r = applyFileTools(block([{ op: 'create', name: 'test.' + ext, text: 'Привет — $&\n' }]), [], id);
    assert.deepEqual(r.errors, []);
    assert.equal(r.attachments[0].text, 'Привет — $&\n');
    assert.equal(r.text, '');
  }
});
test('edits exact unique text into a new attachment, leaving original intact', () => {
  const original = applyFileTools(block([{ op: 'create', name: 'a.txt', text: 'one two' }]), [], id).attachments[0];
  const r = applyFileTools(block([{ op: 'edit', id: original.id, find: 'two', replace: '$& three' }]), [original], id);
  assert.equal(r.attachments[0].text, 'one $& three');
  assert.equal(original.text, 'one two');
  assert.notEqual(r.attachments[0].id, original.id);
});
test('rejects ambiguous edits, paths, binary formats, oversized files and incomplete blocks', () => {
  const source = { id: 'x', kind: 'text' as const, name: 'a.txt', text: 'a a', mime: 'text/plain', size: 3 };
  for (const op of [
    { op: 'edit', id: 'x', find: 'a', replace: 'b' },
    { op: 'create', name: '../a.txt', text: 'bad' },
    { op: 'create', name: 'a.pdf', text: 'bad' },
    { op: 'create', name: 'a.txt', text: 'x'.repeat(60001) },
    { op: 'attach', id: 'missing' },
  ]) {
    const r = applyFileTools(block([op]), [source], id);
    assert.equal(r.attachments.length, 0); assert.equal(r.errors.length, 1);
  }
  assert.equal(applyFileTools('```ai-files\n[', [], id).attachments.length, 0);
});
test('reattaches files and selects only the active swipe', () => {
  const source = { id: 'x', kind: 'text' as const, name: 'a.txt', text: 'hello', mime: 'text/plain', size: 5 };
  assert.equal(applyFileTools(block([{ op: 'attach', id: 'x' }]), [source], id).attachments[0].text, 'hello');
  assert.deepEqual(activeAttachments({ attachments: [], swipeIndex: 1, swipes: [{ attachments: [source] }, {}] } as any), []);
});
