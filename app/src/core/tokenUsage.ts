import type { ApiFormat, ChatTokenTotals } from './types';

export interface TokenUsage {
  promptTokens?: number;
  completionTokens?: number;
  reasoningTokens?: number;
  cachedTokens?: number;
  totalTokens?: number;
}

const count = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;

/** Output includes reasoning. OpenAI/Claude already include it, Gemini reports it separately. */
export function parseTokenUsage(format: ApiFormat, raw: any): TokenUsage {
  if (!raw) return {};
  let promptTokens: number | undefined;
  let completionTokens: number | undefined;
  let reasoningTokens: number | undefined;
  let cachedTokens: number | undefined;
  let totalTokens: number | undefined;
  if (format === 'gemini') {
    promptTokens = count(raw.promptTokenCount);
    reasoningTokens = count(raw.thoughtsTokenCount);
    const candidates = count(raw.candidatesTokenCount);
    completionTokens = candidates !== undefined ? candidates + (reasoningTokens ?? 0) : undefined;
    cachedTokens = count(raw.cachedContentTokenCount);
    totalTokens = count(raw.totalTokenCount);
  } else if (format === 'anthropic') {
    const input = count(raw.input_tokens);
    cachedTokens = count(raw.cache_read_input_tokens);
    const creation = count(raw.cache_creation_input_tokens);
    promptTokens = input !== undefined ? input + (cachedTokens ?? 0) + (creation ?? 0) : undefined;
    completionTokens = count(raw.output_tokens);
  } else {
    promptTokens = count(raw.prompt_tokens);
    completionTokens = count(raw.completion_tokens);
    reasoningTokens = count(raw.completion_tokens_details?.reasoning_tokens);
    cachedTokens = count(raw.prompt_tokens_details?.cached_tokens ?? raw.prompt_cache_hit_tokens ?? raw.cache_read_input_tokens);
    totalTokens = count(raw.total_tokens);
  }
  if (completionTokens === undefined && totalTokens !== undefined && promptTokens !== undefined) {
    completionTokens = Math.max(0, totalTokens - promptTokens);
  }
  if (totalTokens === undefined && promptTokens !== undefined && completionTokens !== undefined) {
    totalTokens = promptTokens + completionTokens;
  }
  return Object.fromEntries(Object.entries({ promptTokens, completionTokens, reasoningTokens, cachedTokens, totalTokens }).filter(([, v]) => v !== undefined));
}

export function mergeTokenUsage(previous: TokenUsage, next: TokenUsage): TokenUsage {
  const merged = { ...previous, ...next };
  if (next.totalTokens === undefined && merged.promptTokens !== undefined && merged.completionTokens !== undefined) {
    merged.totalTokens = merged.promptTokens + merged.completionTokens;
  }
  return merged;
}

export function addChatTokenUsage(previous: ChatTokenTotals | undefined, usage: TokenUsage): ChatTokenTotals {
  const reported = usage.promptTokens !== undefined && usage.completionTokens !== undefined;
  return {
    requests: (previous?.requests ?? 0) + 1,
    reportedRequests: (previous?.reportedRequests ?? 0) + Number(reported),
    promptTokens: (previous?.promptTokens ?? 0) + (usage.promptTokens ?? 0),
    completionTokens: (previous?.completionTokens ?? 0) + (usage.completionTokens ?? 0),
    totalTokens: (previous?.totalTokens ?? 0) + (usage.totalTokens ?? ((usage.promptTokens ?? 0) + (usage.completionTokens ?? 0))),
    reasoningTokens: (previous?.reasoningTokens ?? 0) + (usage.reasoningTokens ?? 0),
    reasoningReported: !!previous?.reasoningReported || usage.reasoningTokens !== undefined,
    cachedTokens: (previous?.cachedTokens ?? 0) + (usage.cachedTokens ?? 0),
  };
}
