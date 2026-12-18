// Unified translation: Google (public endpoint) or AI through the selected provider/model.
import type { AppSettings, Chat, ProviderConfig } from '../core/types';
import type { FetchFn } from '../core/providers';
import { runChat } from '../core/providers';
import { chunk, fixMarkup, looksLike, protect, restore } from '../core/translate';
import { stripThinking } from '../core/prompt';
import { sessionId } from '../core/util';
import { chatProvider, getKey } from './engine';
import { getState } from './store';

export type TranslationMode = 'off' | 'google' | 'ai';

export function translationMode(s: AppSettings): TranslationMode {
  if (s.aiTranslate) return 'ai';
  if (s.autoTranslate) return 'google';
  return 'off';
}

function translationProvider(chat?: Chat): ProviderConfig | undefined {
  if (chat) return chatProvider(chat);
  const st = getState();
  return st.providers.find((p) => p.id === st.settings.activeProviderId) ?? st.providers[0];
}

function translationModel(provider: ProviderConfig, chat?: Chat): string {
  return provider.translateModel || chat?.model || provider.model || '';
}

async function askAI(pieces: string[], target: string, provider: ProviderConfig, model: string, f: FetchFn, session?: string): Promise<string[]> {
  const key = await getKey(provider.id);
  const single = pieces.length === 1;
  const rules = `Preserve Markdown formatting, line breaks, HTML tags and attributes, code blocks, inline code, placeholders like [[0]], {{macros}} and special tokens unchanged. Translate only the human-readable text.`;
  const system = single
    ? `You are a precise translation engine. Translate the user's text into the language with ISO 639-1 code "${target}". ${rules} Return ONLY the translated text, with no explanations, notes, quotes or markdown code fences.`
    : `You are a precise translation engine. Translate every string in the input JSON array into the language with ISO 639-1 code "${target}". ${rules} Return ONLY a JSON array of translated strings in the same order and with the same length as the input array. No explanations, no markdown code fences.`;
  const res = await runChat(provider, key, {
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: single ? pieces[0] : JSON.stringify(pieces) },
    ],
    params: { ...provider.params, temperature: 0.2, maxTokens: Math.max(provider.params.maxTokens, single ? 2048 : 1024) },
    model, stream: false, kind: 'summary', sessionId: session || sessionId(),
    reasoning: 'off',
  }, f);
  let raw = stripThinking(res.text).trim();
  if (single) {
    raw = raw.replace(/^```[a-zA-Z0-9_-]*\s*\n?/, '').replace(/\n?```\s*$/, '').trim();
    if (raw.startsWith('[')) {
      try {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr) && arr.length === 1 && typeof arr[0] === 'string') raw = arr[0];
      } catch { /* not a JSON array, use raw */ }
    }
    if (!raw) throw new Error('ИИ-перевод вернул пустой ответ');
    return [raw];
  }
  raw = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  let parsed: any = null;
  try { parsed = JSON.parse(raw); } catch {
    const a = raw.indexOf('['), b = raw.lastIndexOf(']');
    if (a >= 0 && b > a) { try { parsed = JSON.parse(raw.slice(a, b + 1)); } catch { /* invalid */ } }
  }
  if (!Array.isArray(parsed) || parsed.length !== pieces.length || parsed.some((x) => typeof x !== 'string')) {
    throw new Error('ИИ-перевод вернул некорректный ответ');
  }
  return parsed as string[];
}

export async function translateManyAI(texts: string[], f: FetchFn, target: string, opts: { chat?: Chat; provider?: ProviderConfig } = {}): Promise<string[]> {
  const provider = opts.provider ?? translationProvider(opts.chat);
  if (!provider) throw new Error('Не выбран провайдер для перевода');
  const model = translationModel(provider, opts.chat);
  if (!model) throw new Error('Не выбрана модель для перевода');

  const plans = texts.map((text) => {
    if (!text.trim() || looksLike(text, target)) return { skip: true, text, tokens: [] as string[], chunks: [] as { lead: string; trail: string; raw: string }[] };
    const { text: safe, tokens } = protect(text);
    const chunks = chunk(safe, 2500).map((part) => ({
      lead: part.match(/^\s*/)![0], trail: part.match(/\s*$/)![0], raw: part,
    }));
    return { skip: false, text, tokens, chunks };
  });

  const jobs: { plan: number; chunk: number; text: string }[] = [];
  plans.forEach((p, pi) => {
    if (p.skip) return;
    p.chunks.forEach((c, ci) => { if (c.raw.trim()) jobs.push({ plan: pi, chunk: ci, text: c.raw.trim() }); });
  });

  const done = new Map<string, string>();
  let group: typeof jobs = [];
  let size = 0;
  const flush = async () => {
    if (!group.length) return;
    const out = await askAI(group.map((j) => j.text), target, provider, model, f, opts.chat?.sessionId);
    group.forEach((job, i) => done.set(`${job.plan}|${job.chunk}`, out[i] || job.text));
    group = [];
    size = 0;
  };
  for (const job of jobs) {
    if (group.length && size + job.text.length > 4500) await flush();
    group.push(job);
    size += job.text.length;
  }
  await flush();

  return plans.map((p, pi) => {
    if (p.skip) return p.text;
    const parts = p.chunks.map((c, ci) => {
      if (!c.raw.trim()) return c.raw;
      const tr = done.get(`${pi}|${ci}`) ?? c.raw.trim();
      return c.lead + fixMarkup(tr.trim()) + c.trail;
    });
    return restore(parts.join(''), p.tokens);
  });
}


