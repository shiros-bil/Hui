// App state (zustand) backed by SQLite. Every mutation is persisted immediately (autosave).
import { create } from 'zustand';
import type { AppSettings, Character, Chat, Lorebook, Persona, PromptPreset, ProviderConfig, RegexScript, UsageRecord } from '../core/types';
import { loadAll, put, remove, clearColl } from '../core/db';
import { defaultPreset, OLD_DEFAULT_JAILBREAKS, OLD_DEFAULT_MAINS } from '../core/prompt';
import { sessionId, uid } from '../core/util';

/** Built-in regex scripts installed on first launch (user can edit/delete them). */
export function builtinRegex(): RegexScript[] {
  return [
    { id: uid(), name: 'Сжать длинные многоточия', pattern: '\\.{4,}', flags: 'g', replace: '…', enabled: false, applyTo: { user: false, ai: true, display: true, prompt: false } },
    { id: uid(), name: 'Обрезать недописанное предложение', pattern: '([.!?…*"»)~])[^.!?…*"»)~]*$', flags: '', replace: '$1', enabled: false, applyTo: { user: false, ai: true, display: false, prompt: false } },
    { id: uid(), name: 'Убрать лишние пустые строки', pattern: '\\n{3,}', flags: 'g', replace: '\\n\\n', enabled: false, applyTo: { user: true, ai: true, display: true, prompt: false } },
  ];
}

export const DEFAULT_SETTINGS: AppSettings = {
  fileTools: false, blitzReplies: false, theme: 'dark', fontScale: 1, bubbleStyle: 'bubbles', showAvatars: true, allowHtml: true, userName: 'User',
  charsPerToken: 3.5, summarizeEvery: 0, autoTrim: true, chubNsfw: false, catalogSource: 'all', opencodeUsageUrl: '', promptCache: true,
  autoTranslate: true, aiTranslate: false, showThinking: false, confirmDelete: true, allowScripts: true, askHtmlAi: true, noDashes: true, showMsgTime: false, showMsgTokens: false, blurNsfw: true, upscaleImages: true,
};

type Coll = 'characters' | 'personas' | 'lorebooks' | 'presets' | 'providers' | 'chats' | 'regex';
interface Entity { id: string }

interface State {
  ready: boolean;
  characters: Character[]; personas: Persona[]; lorebooks: Lorebook[]; presets: PromptPreset[];
  providers: ProviderConfig[]; chats: Chat[]; regex: RegexScript[]; usage: UsageRecord[];
  settings: AppSettings;
  lastHeaders: Record<string, Record<string, string>>; // providerId -> last response headers
  init(): void;
  upsert<K extends Coll>(coll: K, item: State[K][number]): void;
  del(coll: Coll, id: string): void;
  setSettings(p: Partial<AppSettings>): void;
  addUsage(u: UsageRecord): void;
  setHeaders(providerId: string, h: Record<string, string>): void;
  replaceAll(data: Partial<Pick<State, Coll>>): void;
}

export const useStore = create<State>((set, get) => ({
  ready: false,
  characters: [], personas: [], lorebooks: [], presets: [], providers: [], chats: [], regex: [], usage: [],
  settings: DEFAULT_SETTINGS, lastHeaders: {},
  init() {
    const settings = { ...DEFAULT_SETTINGS, ...(loadAll<AppSettings>('settings')[0] ?? {}) };
    let presets = loadAll<PromptPreset>('presets');
    if (!presets.length) { const p = defaultPreset(); put('presets', p.id, p); presets = [p]; }
    // Upgrade untouched defaults: old short main prompt, and the old 600-token reply limit (too small for reasoning models).
    presets = presets.map((p) => {
      const oldMain = OLD_DEFAULT_MAINS.includes(p.main), oldJb = OLD_DEFAULT_JAILBREAKS.includes(p.jailbreak);
      if (!oldMain && !oldJb) return p;
      const d = defaultPreset();
      const n = { ...p, main: oldMain ? d.main : p.main, jailbreak: oldJb || !p.jailbreak.trim() ? d.jailbreak : p.jailbreak }; put('presets', n.id, n); return n;
    });
    const providersRaw = loadAll<ProviderConfig>('providers').map((p) => (p.maxContext === 16384 ? (() => { const n = { ...p, maxContext: 120000 }; put('providers', n.id, n); return n; })() : p)).map((p) => {
      if (p.params?.maxTokens !== 600 && p.params?.maxTokens !== 2048) return p; // untouched old defaults
      const n = { ...p, params: { ...p.params, maxTokens: 3072 } }; put('providers', n.id, n); return n;
    });
    let personas = loadAll<Persona>('personas');
    if (!personas.length) {
      const p: Persona = { id: uid(), name: 'User', description: '', appearance: '', personality: '', biography: '', age: '', speakingStyle: '', extra: '', isDefault: true };
      put('personas', p.id, p); personas = [p];
    }
    let regex = loadAll<RegexScript>('regex');
    if (!settings.regexSeeded) {
      for (const r of builtinRegex()) { put('regex', r.id, r); regex.push(r); }
      settings.regexSeeded = true;
      put('settings', 'main', settings);
    }
    // Thinking is now handled by the «Показывать мысли модели» setting; drop the old save-time strip script.
    const oldThink = regex.find((r) => r.pattern.startsWith('<(think|thinking|reasoning)>') && r.applyTo.ai && !r.applyTo.display);
    if (oldThink) {
      remove('regex', oldThink.id); regex = regex.filter((r) => r !== oldThink);
      const r = { ...builtinRegex()[0] }; put('regex', r.id, r); regex.push(r);
    }
    if (!settings.regexOffV1) { // built-in scripts are now off by default
      const names = new Set(builtinRegex().map((r) => r.name));
      regex = regex.map((r) => { if (!names.has(r.name) || !r.enabled) return r; const n = { ...r, enabled: false }; put('regex', n.id, n); return n; });
      settings.regexOffV1 = true; put('settings', 'main', settings);
    }
    const chats = loadAll<Chat>('chats').map((c) => (c.sessionId ? c : { ...c, sessionId: sessionId() }));
    set({
      ready: true, settings, presets, personas, chats,
      characters: loadAll<Character>('characters').sort((a, b) => b.updatedAt - a.updatedAt),
      lorebooks: loadAll<Lorebook>('lorebooks'), providers: providersRaw,
      regex, usage: loadAll<UsageRecord & { id: string }>('usage').sort((a, b) => b.at - a.at).slice(0, 500),
    });
  },
  upsert(coll, item) {
    const it = item as Entity & { updatedAt?: number };
    if ('updatedAt' in it) it.updatedAt = Date.now();
    put(coll, it.id, it);
    const list = get()[coll] as Entity[];
    const i = list.findIndex((x) => x.id === it.id);
    const next = i >= 0 ? list.map((x) => (x.id === it.id ? it : x)) : [it, ...list];
    set({ [coll]: next } as any);
  },
  del(coll, id) {
    remove(coll, id);
    set({ [coll]: (get()[coll] as Entity[]).filter((x) => x.id !== id) } as any);
  },
  setSettings(p) {
    const s = { ...get().settings, ...p };
    put('settings', 'main', s);
    set({ settings: s });
  },
  addUsage(u) {
    const id = uid();
    put('usage', id, { ...u, id });
    set({ usage: [u, ...get().usage].slice(0, 500) });
  },
  setHeaders(pid, h) { set({ lastHeaders: { ...get().lastHeaders, [pid]: h } }); },
  replaceAll(data) {
    for (const [coll, items] of Object.entries(data) as [Coll, Entity[]][]) {
      if (!Array.isArray(items)) continue;
      clearColl(coll);
      for (const it of items) put(coll, it.id, it);
    }
    set(data as any);
  },
}));

export const getState = () => useStore.getState();

