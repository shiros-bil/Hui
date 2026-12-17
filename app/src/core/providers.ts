import { parseTokenUsage, mergeTokenUsage, type TokenUsage } from './tokenUsage';
// Provider Adapter System. Chat engine talks only to `ChatRequest` -> adapter; adding a provider = adding a preset
// (if it speaks an existing wire format) or a new adapter implementing `Adapter`.
import type { ApiFormat, ProviderConfig, ProviderKind, ReasoningLevel, SamplingParams } from './types';
import { safeJson, sessionId, uid } from './util';

export const APP_USER_AGENT = 'ai-rp-studio/1.0';

export interface ChatMsg {
  role: 'system' | 'user' | 'assistant'; content: string; name?: string;
  imageRefs?: import('./types').Attachment[]; // photos to resolve before sending
  images?: { mime: string; data: string }[]; // resolved base64 photos
}

export type RequestKind = 'chat' | 'summary' | 'models' | 'test';

export interface ChatRequest {
  messages: ChatMsg[];
  params: SamplingParams;
  model: string;
  stream: boolean;
  kind: RequestKind;
  sessionId?: string; // only sent for agent/chat requests where the provider uses it
  signal?: AbortSignal;
  onToken?: (delta: string, full: string) => void;
  reasoningStage?: 0 | 1 | 2; // 0 = as configured, 1 = safest form, 2 = no thinking params (the API rejected them)
  noThinkingHeadroom?: boolean; // retry without the extra max_tokens reserved for reasoning
}

export interface ChatResult extends TokenUsage { text: string; promptTokens?: number; completionTokens?: number; cachedTokens?: number; headers: Record<string, string>; finishReason?: string }

export type FetchFn = (url: string, init: any) => Promise<any>;

export interface Capabilities { topK: boolean; repetitionPenalty: boolean; frequencyPenalty: boolean; presencePenalty: boolean; listModels: boolean; sessionHeader: boolean }

export interface ProviderPreset { kind: ProviderKind; label: string; format: ApiFormat; baseUrl: string; caps: Capabilities; keyHint: string; defaultModel: string }

const OAI: Capabilities = { topK: false, repetitionPenalty: false, frequencyPenalty: true, presencePenalty: true, listModels: true, sessionHeader: false };

export const PRESETS: ProviderPreset[] = [
  { kind: 'openai', label: 'OpenAI', format: 'openai', baseUrl: 'https://api.openai.com/v1', caps: OAI, keyHint: 'sk-...', defaultModel: 'gpt-4o-mini' },
  { kind: 'openrouter', label: 'OpenRouter', format: 'openai', baseUrl: 'https://openrouter.ai/api/v1', caps: { ...OAI, topK: true, repetitionPenalty: true }, keyHint: 'sk-or-...', defaultModel: 'deepseek/deepseek-chat' },
  { kind: 'anthropic', label: 'Anthropic Claude', format: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', caps: { topK: true, repetitionPenalty: false, frequencyPenalty: false, presencePenalty: false, listModels: true, sessionHeader: false }, keyHint: 'sk-ant-...', defaultModel: 'claude-sonnet-5-5' },
  { kind: 'gemini', label: 'Google Gemini', format: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', caps: { topK: true, repetitionPenalty: false, frequencyPenalty: true, presencePenalty: true, listModels: true, sessionHeader: false }, keyHint: 'AIza...', defaultModel: 'gemini-2.5-flash' },
  { kind: 'deepseek', label: 'DeepSeek', format: 'openai', baseUrl: 'https://api.deepseek.com/v1', caps: OAI, keyHint: 'sk-...', defaultModel: 'deepseek-chat' },
  { kind: 'mistral', label: 'Mistral', format: 'openai', baseUrl: 'https://api.mistral.ai/v1', caps: OAI, keyHint: '', defaultModel: 'mistral-large-latest' },
  { kind: 'groq', label: 'Groq', format: 'openai', baseUrl: 'https://api.groq.com/openai/v1', caps: OAI, keyHint: 'gsk_...', defaultModel: 'llama-3.3-70b-versatile' },
  { kind: 'together', label: 'Together AI', format: 'openai', baseUrl: 'https://api.together.xyz/v1', caps: { ...OAI, topK: true, repetitionPenalty: true }, keyHint: '', defaultModel: 'meta-llama/Llama-3.3-70B-Instruct-Turbo' },
  { kind: 'siliconflow', label: 'SiliconFlow', format: 'openai', baseUrl: 'https://api.siliconflow.cn/v1', caps: { ...OAI, topK: true }, keyHint: 'sk-...', defaultModel: 'deepseek-ai/DeepSeek-V3' },
  { kind: 'opencode-go', label: 'OpenCode Go', format: 'openai', baseUrl: 'https://opencode.ai/zen/go/v1', caps: { ...OAI, sessionHeader: true }, keyHint: 'ключ из opencode.ai (Go)', defaultModel: '' },
  { kind: 'opencode-zen', label: 'OpenCode Zen', format: 'openai', baseUrl: 'https://opencode.ai/zen/v1', caps: { ...OAI, sessionHeader: true }, keyHint: 'ключ из opencode.ai (Zen)', defaultModel: '' },
  { kind: 'custom', label: 'OpenAI-compatible (свой)', format: 'openai', baseUrl: 'http://192.168.0.2:5000/v1', caps: { ...OAI, topK: true, repetitionPenalty: true }, keyHint: 'если нужен', defaultModel: '' },
];

export const presetOf = (k: ProviderKind) => PRESETS.find((p) => p.kind === k) ?? PRESETS[PRESETS.length - 1];

export const DEFAULT_PARAMS: SamplingParams = { temperature: 0.9, topP: 0.95, topK: 0, maxTokens: 3072, frequencyPenalty: 0, presencePenalty: 0, repetitionPenalty: 1, stop: [] };

export function newProvider(kind: ProviderKind): ProviderConfig {
  const p = presetOf(kind);
  return { id: uid(), name: p.label, kind, format: p.format, baseUrl: p.baseUrl, model: p.defaultModel, models: p.defaultModel ? [p.defaultModel] : [], maxContext: 120000, stream: true, params: { ...DEFAULT_PARAMS }, extraBody: '', extraHeaders: '' };
}

export class ApiError extends Error {
  constructor(public status: number, message: string, public kind: 'auth' | 'quota' | 'rate' | 'model' | 'network' | 'other', public retryAfter?: number) { super(message); }
}

function classify(status: number, body: string): ApiError['kind'] {
  const b = body.toLowerCase();
  if (status === 401 || status === 403) return /quota|limit|subscription|credit/.test(b) ? 'quota' : 'auth';
  if (status === 402) return 'quota';
  if (status === 429) return /quota|limit exceeded|insufficient|usage limit/.test(b) && !/rate/.test(b) ? 'quota' : 'rate';
  if (status === 404 || /model.*(not found|not available|does not exist)/.test(b)) return 'model';
  return 'other';
}

export function humanError(e: unknown): string {
  if (e instanceof ApiError) {
    const pre = { auth: 'Ошибка авторизации (проверьте ключ / войдите снова)', quota: 'Лимит подписки или баланса исчерпан', rate: 'Слишком много запросов (rate limit)', model: 'Модель недоступна', network: 'Сетевая ошибка', other: 'Ошибка API' }[e.kind];
    return `${pre} [${e.status}]${e.retryAfter ? `, повтор через ${e.retryAfter} c` : ''}: ${e.message}`;
  }
  if ((e as any)?.name === 'AbortError') return 'Генерация остановлена';
  return String((e as any)?.message ?? e);
}

function headersToObj(h: any): Record<string, string> {
  const o: Record<string, string> = {};
  try { h?.forEach?.((v: string, k: string) => { o[k.toLowerCase()] = v; }); } catch { /* ignore */ }
  return o;
}

async function ensureOk(res: any) {
  if (res.ok) return;
  let body = '';
  try { body = await res.text(); } catch { /* ignore */ }
  const h = headersToObj(res.headers);
  const ra = Number(h['retry-after']) || undefined;
  let msg = body;
  const j = safeJson<any>(body, null);
  if (j) msg = j.error?.message ?? j.message ?? j.error ?? body;
  throw new ApiError(res.status, String(msg).slice(0, 500), classify(res.status, body), ra);
}

/** Incremental SSE reader over fetch streaming body; falls back to whole-text parsing. */
/** Non-SSE body text seen while reading a stream (plain JSON answers / errors). */
const RAW = new WeakMap<object, string>();
const rawOf = (res: any) => RAW.get(res) ?? '';

export async function* sseEvents(res: any): AsyncGenerator<string> {
  const reader = res.body?.getReader?.();
  const decoder = typeof TextDecoder !== 'undefined' ? new TextDecoder() : null;
  let buf = '';
  const flush = function* (final: boolean) {
    const parts = buf.split(/\r?\n\r?\n/);
    buf = final ? '' : parts.pop() ?? '';
    for (const ev of parts) {
      const data = ev.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).replace(/^ /, '')).join('\n');
      if (data) yield data;
      // Keep non-SSE text (a plain JSON body / error some servers send despite stream:true) for the adapter.
      else if (ev.trim() && !/^\s*(:|event:|id:|retry:)/.test(ev) && (RAW.get(res) ?? '').length < 20000) RAW.set(res, (RAW.get(res) ?? '') + ev);
    }
  };
  if (!reader || !decoder) { buf = await res.text(); yield* flush(true); return; }
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    yield* flush(false);
  }
  buf += '\n\n';
  yield* flush(true);
}

export interface Adapter {
  chat(cfg: ProviderConfig, key: string, req: ChatRequest, f: FetchFn): Promise<ChatResult>;
  listModels(cfg: ProviderConfig, key: string, f: FetchFn): Promise<string[]>;
}

function baseHeaders(cfg: ProviderConfig): Record<string, string> {
  return { 'User-Agent': APP_USER_AGENT, 'Content-Type': 'application/json', ...safeJson<Record<string, string>>(cfg.extraHeaders, {}) };
}

/**
 * x-opencode-session: stable per-dialog id, required by OpenCode Go/Zen on generation requests
 * (requests without it are rejected with 400 MissingSessionID). Sent on chat/summary/test completions,
 * never on model listing.
 */
export function sessionHeaders(cfg: ProviderConfig, req: Pick<ChatRequest, 'kind' | 'sessionId'>): Record<string, string> {
  return presetOf(cfg.kind).caps.sessionHeader && req.kind !== 'models' && req.sessionId ? { 'x-opencode-session': req.sessionId } : {};
}
const isOpenCode = (cfg: ProviderConfig) => cfg.kind === 'opencode-go' || cfg.kind === 'opencode-zen';

const trimUrl = (u: string) => u.replace(/\/+$/, '');

/** Leading system messages (stable prefix) vs the rest; later system messages become bracketed notes in user turns. */
export function splitSystem(msgs: ChatMsg[]) {
  let i = 0;
  while (i < msgs.length && msgs[i].role === 'system') i++;
  const system = msgs.slice(0, i).map((m) => m.content).join('\n\n');
  const rest = msgs.slice(i).map((m) => (m.role === 'system' ? { role: 'user' as const, content: `[System note: ${m.content}]` } as ChatMsg & { role: 'user' } : m as ChatMsg & { role: 'user' | 'assistant' }));
  return { system, rest };
}

/** OpenRouter → Claude models: explicit cache_control breakpoints (system + last stable message). */
function openRouterCacheMarks(cfg: ProviderConfig, model: string, messages: any[]) {
  if (cfg.kind !== 'openrouter' || !/^anthropic\//i.test(model)) return messages;
  const mark = (m: any) => {
    const arr = typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : [...m.content];
    arr[arr.length - 1] = { ...arr[arr.length - 1], cache_control: { type: 'ephemeral' } };
    return { ...m, content: arr };
  };
  const out = [...messages];
  let lastSys = -1;
  for (let i = 0; i < out.length && out[i].role === 'system'; i++) lastSys = i;
  if (lastSys >= 0) out[lastSys] = mark(out[lastSys]);
  const stable = out.length - 2; // message before the newest turn
  if (stable > lastSys && stable >= 0) out[stable] = mark(out[stable]);
  return out;
}

// ---------- Thinking budget ----------
/** The configured thinking level, unless a retry dropped it after the API refused the parameters. */
function reasoningOf(cfg: ProviderConfig, req: ChatRequest): ReasoningLevel {
  return req.reasoningStage === 2 ? 'auto' : cfg.reasoning ?? 'auto';
}
export const THINK_BUDGET: Record<Exclude<ReasoningLevel, 'auto' | 'off'>, number> = { min: 1024, low: 2048, medium: 8192, high: 24576, max: 49152 };

/** GLM-5.3/5.4 always think and accept exactly three effort values: low / high / max. */
const isGlmMaxEffortModel = (model: string) => /glm-5\.(?:3|4)/i.test(model);
function glmEffort(lvl: ReasoningLevel, safe = false): 'low' | 'high' | 'max' {
  if (lvl === 'off' || lvl === 'min' || lvl === 'low') return 'low';
  if (lvl === 'medium') return 'high';
  if (safe) return 'high';
  return 'max'; // high/max: GLM "high" is only the middle level, max is the deepest
}
function addThinkingHeadroom(body: any, lvl: ReasoningLevel, p: { maxTokens: number }, req: ChatRequest, budget = THINK_BUDGET[lvl as Exclude<ReasoningLevel, 'auto' | 'off'>]) {
  if (req.noThinkingHeadroom || lvl === 'auto' || lvl === 'off') return;
  body.max_tokens = p.maxTokens + budget;
}

// ---------- OpenAI-compatible ----------
export function buildOpenAIBody(cfg: ProviderConfig, req: ChatRequest) {
  const caps = presetOf(cfg.kind).caps;
  const p = req.params;
  const body: any = { model: req.model, messages: openRouterCacheMarks(cfg, req.model, req.messages.map(({ role, content, images }) => (images?.length
    ? { role, content: [{ type: 'text', text: content }, ...images.map((im) => ({ type: 'image_url', image_url: { url: `data:${im.mime};base64,${im.data}` } }))] }
    : { role, content }))), stream: req.stream, max_tokens: p.maxTokens, temperature: p.temperature, top_p: p.topP };
  if (caps.frequencyPenalty && p.frequencyPenalty) body.frequency_penalty = p.frequencyPenalty;
  if (caps.presencePenalty && p.presencePenalty) body.presence_penalty = p.presencePenalty;
  if (caps.topK && p.topK > 0) body.top_k = p.topK;
  if (caps.repetitionPenalty && p.repetitionPenalty && p.repetitionPenalty !== 1) body.repetition_penalty = p.repetitionPenalty;
  if (p.stop.length) body.stop = p.stop.slice(0, 4);
  if (req.stream) body.stream_options = { include_usage: true };
  // OpenCode routes reasoning models: low effort keeps hidden thinking short (measured: muse-spark 1310 → 449 reasoning
  // tokens, glm-5.3 945 → 9) so the reply isn't starved by max_tokens. Override with extraBody {"reasoning_effort": …}.
  const lvl = reasoningOf(cfg, req);
  const safe = !!req.reasoningStage;
  if (lvl === 'auto') {
    if (isOpenCode(cfg) && req.reasoningStage !== 2) body.reasoning_effort = 'low';
  } else if (isGlmMaxEffortModel(req.model)) {
    // GLM-5.3+ rejects "medium"/"minimal"/"none" and "thinking: disabled"; it only knows low/high/max.
    const effort = glmEffort(lvl, safe);
    if (cfg.kind === 'openrouter') body.reasoning = { effort };
    else body.reasoning_effort = effort;
    // Its reasoning trace and final answer share max_tokens, so reserve the thinking budget or the
    // model answers in just a couple of reasoning lines (and may even return empty content).
    if (!req.noThinkingHeadroom) {
      const budget = effort === 'max' ? THINK_BUDGET.max : effort === 'high' ? THINK_BUDGET.high : THINK_BUDGET.low;
      body.max_tokens = p.maxTokens + budget;
    }
  } else if (cfg.kind === 'openrouter') {
    body.reasoning = lvl === 'off'
      ? (req.reasoningStage ? { effort: 'low' } : { enabled: false })
      : { effort: lvl === 'min' ? (req.reasoningStage ? 'low' : 'minimal') : (req.reasoningStage && lvl === 'max' ? 'high' : lvl) };
    addThinkingHeadroom(body, lvl, p, req);
  } else {
    body.reasoning_effort = safe
      ? (lvl === 'off' || lvl === 'min' ? 'low' : lvl === 'max' ? 'high' : lvl)
      : ({ off: 'none', min: 'minimal', low: 'low', medium: 'medium', high: 'high', max: 'max' } as const)[lvl];
    addThinkingHeadroom(body, lvl, p, req);
    // Open-weight models (Qwen, GLM, DeepSeek, Kimi…) behind OpenAI-compatible servers switch thinking with these.
    if (lvl === 'off' && !safe && !['openai', 'groq', 'mistral'].includes(cfg.kind)) {
      body.thinking = { type: 'disabled' };
      body.enable_thinking = false;
      body.chat_template_kwargs = { enable_thinking: false, thinking: false };
    }
  }
  return { ...body, ...safeJson<object>(cfg.extraBody, {}) };
}

const openaiAdapter: Adapter = {
  async chat(cfg, key, req, f) {
    const headers: Record<string, string> = { ...baseHeaders(cfg), ...sessionHeaders(cfg, req) };
    if (key) headers.Authorization = `Bearer ${key}`;
    if (cfg.kind === 'openrouter') { headers['HTTP-Referer'] = 'https://github.com/ai-rp-studio'; headers['X-Title'] = 'AI RP Studio'; }
    const res = await f(`${trimUrl(cfg.baseUrl)}/chat/completions`, { method: 'POST', headers, body: JSON.stringify(buildOpenAIBody(cfg, req)), signal: req.signal });
    await ensureOk(res);
    const h = headersToObj(res.headers);
    if (!req.stream) {
      const j = await res.json();
      const msg = j.choices?.[0]?.message;
      const rs = msg?.reasoning_content ?? msg?.reasoning ?? '';
      const body = msg?.content ?? j.choices?.[0]?.text ?? '';
      const text = rs && !/<think/i.test(body) ? `<think>${rs}</think>\n\n${body}` : body;
      return { text, ...parseTokenUsage('openai', j.usage ?? j.x_groq?.usage), headers: h, finishReason: j.choices?.[0]?.finish_reason };
    }
    let text = '', fr: string | undefined;
    let usage: TokenUsage = {};
    let thinking = false; // reasoning deltas (DeepSeek reasoning_content / OpenRouter reasoning) are wrapped in <think>
    for await (const data of sseEvents(res)) {
      if (data === '[DONE]') break;
      const j = safeJson<any>(data, null);
      if (!j) continue;
      if (j.error) throw new ApiError(500, j.error.message ?? String(j.error), 'other');
      const dl = j.choices?.[0]?.delta;
      const r = dl?.reasoning_content ?? dl?.reasoning;
      if (typeof r === 'string' && r) { const add = (thinking ? '' : '<think>') + r; thinking = true; text += add; req.onToken?.(add, text); }
      let d = dl?.content ?? j.choices?.[0]?.text ?? '';
      if (d && thinking) { d = '</think>\n\n' + d; thinking = false; }
      if (j.choices?.[0]?.finish_reason) fr = j.choices[0].finish_reason;
      if (j.usage || j.x_groq?.usage) usage = mergeTokenUsage(usage, parseTokenUsage('openai', j.usage ?? j.x_groq.usage));
      if (d) { text += d; req.onToken?.(d, text); }
    }
    if (thinking) text += '</think>';
    if (!text && rawOf(res)) { // server answered with plain JSON instead of an event stream
      const j = safeJson<any>(rawOf(res).trim(), null);
      if (j?.error) throw new ApiError(500, j.error.message ?? JSON.stringify(j.error), 'other');
      const m = j?.choices?.[0]?.message;
      text = m?.content ?? j?.choices?.[0]?.text ?? '';
      if (j?.usage || j?.x_groq?.usage) usage = mergeTokenUsage(usage, parseTokenUsage('openai', j.usage ?? j.x_groq.usage));
      fr = j?.choices?.[0]?.finish_reason ?? fr;
      if (!text) throw new ApiError(500, 'Непонятный ответ сервера: ' + rawOf(res).trim().slice(0, 300), 'other');
    }
    if (!text) throw new ApiError(500, `Модель вернула пустой ответ${fr ? ` (finish_reason: ${fr})` : ''}. Возможно, сработал фильтр модели или кончился лимит.`, 'other');
    return { text, ...usage, headers: h, finishReason: fr };
  },
  async listModels(cfg, key, f) {
    const headers = baseHeaders(cfg);
    if (key) headers.Authorization = `Bearer ${key}`;
    const res = await f(`${trimUrl(cfg.baseUrl)}/models`, { headers });
    await ensureOk(res);
    const j = await res.json();
    const arr = Array.isArray(j) ? j : j.data ?? j.models ?? [];
    return arr.map((m: any) => (typeof m === 'string' ? m : m.id ?? m.name)).filter(Boolean).sort();
  },
};

// ---------- Anthropic Messages ----------
export function buildAnthropicBody(cfg: ProviderConfig, req: ChatRequest) {
  const { system, rest } = splitSystem(req.messages);
  const msgs: { role: 'user' | 'assistant'; content: any }[] = [];
  for (const m of rest) {
    const last = msgs[msgs.length - 1];
    const imgs = (m.images ?? []).map((im) => ({ type: 'image', source: { type: 'base64', media_type: im.mime, data: im.data } }));
    const blocks = (c: any) => (typeof c === 'string' ? [{ type: 'text', text: c }] : c);
    if (last && last.role === m.role) { // API requires alternation
      if (imgs.length || typeof last.content !== 'string') last.content = [...blocks(last.content), { type: 'text', text: m.content }, ...imgs];
      else last.content += '\n\n' + m.content;
    } else msgs.push({ role: m.role, content: imgs.length ? [{ type: 'text', text: m.content }, ...imgs] : m.content });
  }
  if (!msgs.length || msgs[0].role !== 'user') msgs.unshift({ role: 'user', content: '[Start]' });
  // Prompt caching (Anthropic API only): breakpoint on the system prompt and on the last stable message.
  const useCache = cfg.kind === 'anthropic';
  if (useCache && msgs.length >= 3) {
    const i = msgs.length - 2;
    const c = msgs[i].content;
    const arr = typeof c === 'string' ? [{ type: 'text', text: c }] : [...c];
    arr[arr.length - 1] = { ...arr[arr.length - 1], cache_control: { type: 'ephemeral' } };
    msgs[i] = { ...msgs[i], content: arr };
  }
  const p = req.params;
  const body: any = { model: req.model, max_tokens: p.maxTokens, messages: msgs, stream: req.stream, temperature: Math.min(1, p.temperature) };
  if (system) body.system = useCache ? [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }] : system;
  if (p.topK > 0) body.top_k = p.topK;
  else if (p.topP < 1) body.top_p = p.topP; // newer models reject temperature+top_p together only when both non-default; keep one
  if (p.stop.length) body.stop_sequences = p.stop;
  const lvl = reasoningOf(cfg, req);
  if (lvl === 'off') { if (!req.reasoningStage) body.thinking = { type: 'disabled' }; }
  else if (lvl !== 'auto') {
    // Extended thinking: the budget counts toward max_tokens, and sampling must stay at defaults.
    const budget = THINK_BUDGET[lvl];
    body.thinking = { type: 'enabled', budget_tokens: budget };
    body.max_tokens = p.maxTokens + budget;
    body.temperature = 1; delete body.top_k; delete body.top_p;
  }
  return { ...body, ...safeJson<object>(cfg.extraBody, {}) };
}

const anthropicAdapter: Adapter = {
  async chat(cfg, key, req, f) {
    const headers: Record<string, string> = { ...baseHeaders(cfg), ...sessionHeaders(cfg, req), 'anthropic-version': '2023-06-01', 'x-api-key': key };
    if (isOpenCode(cfg)) headers.Authorization = `Bearer ${key}`;
    const res = await f(`${trimUrl(cfg.baseUrl)}/messages`, { method: 'POST', headers, body: JSON.stringify(buildAnthropicBody(cfg, req)), signal: req.signal });
    await ensureOk(res);
    const h = headersToObj(res.headers);
    if (!req.stream) {
      const j = await res.json();
      const th = (j.content ?? []).filter((c: any) => c.type === 'thinking').map((c: any) => c.thinking).join('');
      const body = (j.content ?? []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('');
      const text = th ? `<think>${th}</think>\n\n${body}` : body;
      return { text, ...parseTokenUsage('anthropic', j.usage), headers: h, finishReason: j.stop_reason };
    }
    let text = '', fr: string | undefined;
    let usage: TokenUsage = {};
    let rawUsage: Record<string, unknown> = {};
    let thinking = false;
    for await (const data of sseEvents(res)) {
      const j = safeJson<any>(data, null);
      if (!j) continue;
      if (j.type === 'error') throw new ApiError(529, j.error?.message ?? 'stream error', 'other');
      if (j.type === 'message_start') { rawUsage = { ...rawUsage, ...j.message?.usage }; usage = parseTokenUsage('anthropic', rawUsage); }
      if (j.type === 'message_delta') { rawUsage = { ...rawUsage, ...j.usage }; usage = parseTokenUsage('anthropic', rawUsage); fr = j.delta?.stop_reason; }
      if (j.type === 'content_block_delta' && j.delta?.type === 'thinking_delta') { const add = (thinking ? '' : '<think>') + j.delta.thinking; thinking = true; text += add; req.onToken?.(add, text); }
      if (j.type === 'content_block_delta' && j.delta?.type === 'text_delta') { const add = (thinking ? '</think>\n\n' : '') + j.delta.text; thinking = false; text += add; req.onToken?.(add, text); }
    }
    if (thinking) text += '</think>';
    if (!text && rawOf(res)) { const j = safeJson<any>(rawOf(res).trim(), null); throw new ApiError(500, j?.error?.message ?? ('Непонятный ответ сервера: ' + rawOf(res).trim().slice(0, 300)), 'other'); }
    if (!text) throw new ApiError(500, `Модель вернула пустой ответ${fr ? ` (stop_reason: ${fr})` : ''}.`, 'other');
    return { text, ...usage, headers: h, finishReason: fr };
  },
  async listModels(cfg, key, f) {
    const res = await f(`${trimUrl(cfg.baseUrl)}/models?limit=100`, { headers: { ...baseHeaders(cfg), 'anthropic-version': '2023-06-01', 'x-api-key': key } });
    await ensureOk(res);
    const j = await res.json();
    return (j.data ?? []).map((m: any) => m.id).sort();
  },
};

// ---------- Google Gemini ----------
export function buildGeminiBody(cfg: ProviderConfig, req: ChatRequest) {
  const { system, rest } = splitSystem(req.messages);
  const contents: any[] = [];
  for (const m of rest) {
    const role = m.role === 'assistant' ? 'model' : 'user';
    const last = contents[contents.length - 1];
    const imgs = (m.images ?? []).map((im) => ({ inline_data: { mime_type: im.mime, data: im.data } }));
    if (last && last.role === role) { last.parts[0].text += '\n\n' + m.content; last.parts.push(...imgs); }
    else contents.push({ role, parts: [{ text: m.content }, ...imgs] });
  }
  if (!contents.length) contents.push({ role: 'user', parts: [{ text: '[Start]' }] });
  const p = req.params;
  const generationConfig: any = { temperature: p.temperature, topP: p.topP, maxOutputTokens: p.maxTokens };
  if (p.topK > 0) generationConfig.topK = p.topK;
  if (p.stop.length) generationConfig.stopSequences = p.stop.slice(0, 5);
  if (p.frequencyPenalty) generationConfig.frequencyPenalty = p.frequencyPenalty;
  if (p.presencePenalty) generationConfig.presencePenalty = p.presencePenalty;
  const lvl = reasoningOf(cfg, req);
  // Thinking models: ask for thought summaries so they can be shown live.
  if (/gemini-(2\.5|[3-9])|thinking/i.test(req.model) && lvl !== 'off' && req.reasoningStage !== 2) generationConfig.thinkingConfig = { includeThoughts: true };
  if (lvl !== 'auto') {
    if (req.reasoningStage) generationConfig.thinkingConfig = { ...(generationConfig.thinkingConfig ?? {}), thinkingLevel: lvl === 'high' || lvl === 'medium' || lvl === 'max' ? 'high' : 'low' }; // Gemini 3
    else {
      const budget = lvl === 'off' ? 0 : THINK_BUDGET[lvl];
      generationConfig.thinkingConfig = { ...(generationConfig.thinkingConfig ?? {}), thinkingBudget: budget };
      generationConfig.maxOutputTokens = p.maxTokens + budget; // thinking counts toward the output limit
    }
  }
  const body: any = { contents, generationConfig, safetySettings: ['HARASSMENT', 'HATE_SPEECH', 'SEXUALLY_EXPLICIT', 'DANGEROUS_CONTENT'].map((c) => ({ category: `HARM_CATEGORY_${c}`, threshold: 'BLOCK_NONE' })) };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  return { ...body, ...safeJson<object>(cfg.extraBody, {}) };
}

const geminiAdapter: Adapter = {
  async chat(cfg, key, req, f) {
    const model = req.model.replace(/^models\//, '');
    const url = `${trimUrl(cfg.baseUrl)}/models/${encodeURIComponent(model)}:${req.stream ? 'streamGenerateContent?alt=sse' : 'generateContent'}`;
    const res = await f(url, { method: 'POST', headers: { ...baseHeaders(cfg), 'x-goog-api-key': key }, body: JSON.stringify(buildGeminiBody(cfg, req)), signal: req.signal });
    await ensureOk(res);
    const h = headersToObj(res.headers);
    const parts = (j: any): any[] => j.candidates?.[0]?.content?.parts ?? [];
    const pick = (j: any) => parts(j).filter((x: any) => !x.thought).map((x: any) => x.text ?? '').join('');
    const thoughts = (j: any) => parts(j).filter((x: any) => x.thought).map((x: any) => x.text ?? '').join('');
    if (!req.stream) {
      const j = await res.json();
      const th = thoughts(j);
      return { text: (th ? `<think>${th}</think>\n\n` : '') + pick(j), ...parseTokenUsage('gemini', j.usageMetadata), headers: h, finishReason: j.candidates?.[0]?.finishReason };
    }
    let text = '', fr: string | undefined;
    let usage: TokenUsage = {};
    let thinking = false;
    for await (const data of sseEvents(res)) {
      const j = safeJson<any>(data, null);
      if (!j) continue;
      const th = thoughts(j);
      if (th) { const add = (thinking ? '' : '<think>') + th; thinking = true; text += add; req.onToken?.(add, text); }
      let d = pick(j);
      if (d && thinking) { d = '</think>\n\n' + d; thinking = false; }
      if (j.usageMetadata) usage = mergeTokenUsage(usage, parseTokenUsage('gemini', j.usageMetadata));
      if (j.candidates?.[0]?.finishReason) fr = j.candidates[0].finishReason;
      if (d) { text += d; req.onToken?.(d, text); }
    }
    if (thinking) text += '</think>';
    if (!text && rawOf(res)) { const j = safeJson<any>(rawOf(res).trim(), null); throw new ApiError(500, j?.error?.message ?? ('Непонятный ответ сервера: ' + rawOf(res).trim().slice(0, 300)), 'other'); }
    if (!text) throw new ApiError(500, `Модель вернула пустой ответ${fr ? ` (${fr})` : ''}.`, 'other');
    return { text, ...usage, headers: h, finishReason: fr };
  },
  async listModels(cfg, key, f) {
    const res = await f(`${trimUrl(cfg.baseUrl)}/models?pageSize=200`, { headers: { ...baseHeaders(cfg), 'x-goog-api-key': key } });
    await ensureOk(res);
    const j = await res.json();
    return (j.models ?? []).filter((m: any) => (m.supportedGenerationMethods ?? []).includes('generateContent')).map((m: any) => String(m.name).replace(/^models\//, '')).sort();
  },
};

export const ADAPTERS: Record<ApiFormat, Adapter> = { openai: openaiAdapter, anthropic: anthropicAdapter, gemini: geminiAdapter };

/** OpenCode Go/Zen: MiniMax, Qwen and Claude models are served over /messages, the rest over /chat/completions. */
export function formatFor(cfg: ProviderConfig, model: string): ApiFormat {
  if (isOpenCode(cfg) && /^(opencode(-go)?\/)?(claude|minimax|qwen)/i.test(model)) return 'anthropic';
  return cfg.format;
}

const REASONING_REJECT = /reason|think|effort|budget|enable_thinking|chat_template|unrecognized|unknown|unsupported|not support|extra|not permitted|invalid/i;

export async function runChat(cfg: ProviderConfig, key: string, req: ChatRequest, f: FetchFn): Promise<ChatResult> {
  try {
    return await ADAPTERS[formatFor(cfg, req.model)].chat(cfg, key, req, f);
  } catch (e: any) {
    // Some providers cap max_tokens tighter than the reasoning headroom: retry with the user's limit.
    if (e instanceof ApiError && (e.status === 400 || e.status === 422) && !req.noThinkingHeadroom
      && /max_tokens|max_completion_tokens|max_output_tokens|max output tokens|output token|token limit|too many tokens/i.test(e.message)) {
      return runChat(cfg, key, { ...req, noThinkingHeadroom: true }, f);
    }
    // The model/server refused the thinking settings: retry in a safer form, then without them.
    const stage = req.reasoningStage ?? 0;
    const configured = (cfg.reasoning ?? 'auto') !== 'auto' || isOpenCode(cfg);
    if (e instanceof ApiError && (e.status === 400 || e.status === 422) && configured && stage < 2 && REASONING_REJECT.test(e.message)) {
      return runChat(cfg, key, { ...req, reasoningStage: (stage + 1) as 1 | 2 }, f);
    }
    if (e instanceof ApiError || e?.name === 'AbortError') throw e;
    throw new ApiError(0, String(e?.message ?? e), 'network');
  }
}

export async function listModels(cfg: ProviderConfig, key: string, f: FetchFn) {
  return ADAPTERS[cfg.format].listModels(cfg, key, f);
}

/** Connection test: list models if supported, else a 1-token completion. */
export async function testConnection(cfg: ProviderConfig, key: string, f: FetchFn): Promise<string> {
  try {
    const m = await listModels(cfg, key, f);
    return `OK — доступно моделей: ${m.length}`;
  } catch (e) {
    if (e instanceof ApiError && e.kind === 'auth') throw e;
    const r = await runChat(cfg, key, { messages: [{ role: 'user', content: 'Say OK' }], params: { ...cfg.params, maxTokens: 5 }, model: cfg.model, stream: false, kind: 'test', sessionId: sessionId() }, f);
    return `OK — ответ модели: ${r.text.slice(0, 40)}`;
  }
}
