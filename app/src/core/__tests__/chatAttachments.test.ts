import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { chatShell } from '../../ui/chatHtml';

function harness() {
  const element = () => ({ id: '', innerHTML: '', className: '', children: [] as any[], querySelector: () => null, querySelectorAll: () => [], classList: { toggle() {} }, addEventListener() {} });
  const list = { ...element(), appendChild(n: any) { this.children.push(n); }, replaceChild(n: any, old: any) { this.children[this.children.indexOf(old)] = n; }, removeChild(n: any) { this.children.splice(this.children.indexOf(n), 1); } };
  const down = element();
  const events: Record<string, (e: any) => void> = {};
  const posts: any[] = [];
  const document = { body: { scrollHeight: 100 }, createElement: element, querySelector: () => null, getElementById: (id: string) => id === 'list' ? list : id === 'down' ? down : list.children.find(n => n.id === id), addEventListener: (name: string, fn: any) => { events[name] = fn; } };
  const window: any = { innerHeight: 200, scrollY: 0, addEventListener() {}, scrollTo() {}, ReactNativeWebView: { postMessage: (s: string) => posts.push(JSON.parse(s)) } };
  const theme = { bg: '#080808', card: '#111111', card2: '#181818', border: '#262626', text: '#FFFFFF', sub: '#999999', dim: '#555555', accent: '#FFFFFF', onAccent: '#000000', danger: '#FF0000', ok: '#00FF00' };
  const html = chatShell(theme, 1, true, 'trusted', '');
  const script = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].at(-1)![1];
  vm.runInNewContext(script, { window, document, Map, console });
  return { window, list, events, posts };
}
const message = (att: string, si = 0) => ({ id: 'm1', role: 'assistant', name: 'AI', html: '<p>Готово</p>', att, si, swipes: 2 });
test('assistant attachments render below the response and update without text changes', () => {
  const { window, list } = harness();
  window.render([message('')], false);
  window.render([message('<button data-act="file">notes.txt</button>')], false);
  const html = list.children[0].innerHTML;
  assert.ok(html.includes('notes.txt'));
  assert.ok(html.indexOf('notes.txt') > html.indexOf('Готово'));
  window.render([message('', 1)], false);
  assert.ok(!list.children[0].innerHTML.includes('notes.txt'));
});
test('clicks on a file button child post the attachment ID through the trusted bridge', () => {
  const { window, list, events, posts } = harness();
  window.render([message('file')], false);
  const control = { getAttribute: (name: string) => name === 'data-act' ? 'file' : 'attachment-1' };
  events.click({ target: { closest: (selector: string) => selector === '[data-act]' ? control : selector === '.m' ? list.children[0] : null } });
  assert.deepEqual(posts.at(-1), { type: 'file', id: 'm1', attachmentId: 'attachment-1', t: 'trusted' });
});
