import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyFileTools, FILE_TOOL_PROMPT, FILE_FORMATS, activeAttachments, hasFileToolOutput, fileToolStreamingText } from '../fileTools';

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

const dsml = (ops: unknown, wrapper = 'calls', bars = '｜', name = 'files') => `<${bars}DSML${bars}${wrapper}>\n<${bars}DSML${bars}invoke name="${name}">\n<${bars}DSML${bars}parameter name="input" string="false">${JSON.stringify(ops)}</${bars}DSML${bars}parameter>\n</${bars}DSML${bars}invoke>\n</${bars}DSML${bars}${wrapper}>`;

test('DeepSeek screenshot creates summa.txt instead of displaying raw DSML', () => {
  const response = dsml([{ op: 'create', name: 'summa.txt', text: '1100 + 2938 = 4038\n' }]);
  const r = applyFileTools(response, [], id);
  assert.deepEqual(r.errors, []);
  assert.equal(r.attachments[0]?.name, 'summa.txt');
  assert.equal(r.attachments[0]?.text, '1100 + 2938 = 4038\n');
  assert.equal(r.text, ''); assert.equal(hasFileToolOutput(response), true);
});

test('supports both DSML wrappers and spaced ASCII delimiters while preserving surrounding prose', () => {
  for (const wrapper of ['calls', 'function_calls']) {
    const response = 'Готово.\n' + dsml([{ op: 'create', name: 'a.md', text: '# a' }], wrapper, ' | ') + '\nСкачайте файл.';
    const r = applyFileTools(response, [], id);
    assert.deepEqual(r.errors, []); assert.equal(r.attachments.length, 1);
    assert.equal(r.text, 'Готово.\n\nСкачайте файл.');
  }
});

test('rejects unknown, malformed and incomplete DSML without creating files', () => {
  const op = [{ op: 'create', name: 'a.txt', text: 'x' }];
  for (const response of [dsml(op, 'calls', '｜', 'shell'), dsml(op).replace('name="input"', 'name="other"'), dsml(op).replace('[{', 'INVALID[{')]) {
    const r = applyFileTools(response, [], id);
    assert.equal(r.attachments.length, 0); assert.equal(r.errors.length, 1); assert.equal(r.text, response);
  }
  const incomplete = dsml(op).replace('</｜DSML｜calls>', '');
  assert.equal(hasFileToolOutput(incomplete), false);
  assert.equal(applyFileTools(incomplete, [], id).attachments.length, 0);
});

test('fenced files containing literal DSML remain data and mixed blocks share operation limits', () => {
  const literal = dsml([{ op: 'create', name: 'unexpected.txt', text: 'x' }]);
  const r = applyFileTools(block([{ op: 'create', name: 'example.txt', text: literal }]), [], id);
  assert.equal(r.attachments.length, 1); assert.equal(r.attachments[0].text, literal);
  const ops = Array.from({ length: 8 }, (_, i) => ({ op: 'create', name: i + '.txt', text: 'x' }));
  const limited = applyFileTools(block(ops) + '\n' + dsml([ops[0]]), [], id);
  assert.equal(limited.attachments.length, 8); assert.equal(limited.errors.length, 1);
});

test('streaming masks incomplete DSML until final processing', () => {
  assert.equal(fileToolStreamingText('Ответ\n<｜DSML｜calls>\n<｜DSML｜invoke'), 'Ответ\nПодготовка файлов…');
  assert.equal(fileToolStreamingText('```ai-files\n['), 'Подготовка файлов…');
});

 test('the instructions example creates a real attachment with preserved newlines', () => {
  const example = FILE_TOOL_PROMPT.match(/```ai-files\n[\s\S]*?\n```/);
  assert.ok(example);
  const result = applyFileTools(example[0], [], id);
  assert.deepEqual(result.errors, []);
  assert.equal(result.attachments.length, 1);
  assert.equal(result.attachments[0].name, 'notes.txt');
  assert.equal(result.attachments[0].text, 'First line\nSecond line');
  assert.equal(result.text, '');
});

test('recovers a context-label echo only when the source ID, filename and contents match', () => {
  const source = { id: 'source-1', kind: 'text' as const, name: 'test2.json', text: '{"message":"Я смогу создать файл","test":true}', mime: 'application/json', size: 65 };
  const echo = '[Файл «test2.json»; id=source-1]\n```json\n' + source.text + '\n```';
  const result = applyFileTools('Вот файл.\n' + echo, [source], id);
  assert.equal(result.text, 'Вот файл.');
  assert.equal(result.attachments.length, 1);
  assert.equal(result.attachments[0].text, source.text);
  assert.equal(result.attachments[0].name, source.name);
  assert.equal(applyFileTools(echo, [], id).attachments.length, 0);
  assert.equal(applyFileTools(echo.replace('test2.json', 'wrong.json'), [source], id).attachments.length, 0);
  assert.equal(applyFileTools(echo.replace('true', 'false'), [source], id).attachments.length, 0);
  assert.equal(applyFileTools(echo.slice(0, -3), [source], id).attachments.length, 0);
});
