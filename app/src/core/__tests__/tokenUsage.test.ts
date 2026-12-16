import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTokenUsage, mergeTokenUsage, addChatTokenUsage } from '../tokenUsage';

test('OpenAI-compatible reasoning is a subset of completion tokens', () => {
  const usage = parseTokenUsage('openai', { prompt_tokens: 100, completion_tokens: 60, total_tokens: 160, completion_tokens_details: { reasoning_tokens: 40 }, prompt_tokens_details: { cached_tokens: 80 } });
  assert.equal(usage.totalTokens, 160);
  assert.equal(usage.completionTokens, 60);
  assert.equal(usage.reasoningTokens, 40);
  assert.equal(usage.cachedTokens, 80);
});

test('Gemini includes separately reported thinking once', () => {
  const usage = parseTokenUsage('gemini', { promptTokenCount: 100, candidatesTokenCount: 20, thoughtsTokenCount: 40, totalTokenCount: 160 });
  assert.equal(usage.completionTokens, 60);
  assert.equal(usage.totalTokens, 160);
});

test('Claude cumulative stream usage includes cache reads and writes', () => {
  const start = parseTokenUsage('anthropic', { input_tokens: 10, cache_read_input_tokens: 80, cache_creation_input_tokens: 20, output_tokens: 1 });
  const delta = parseTokenUsage('anthropic', { output_tokens: 50 });
  const usage = mergeTokenUsage(start, delta);
  assert.equal(usage.promptTokens, 110);
  assert.equal(usage.completionTokens, 50);
});

test('partial stream metadata does not erase earlier counts or become an estimate', () => {
  const start = parseTokenUsage('openai', { prompt_tokens: 100 });
  const final = mergeTokenUsage(start, parseTokenUsage('openai', { completion_tokens: 20 }));
  assert.equal(final.totalTokens, 120);
  const totals = addChatTokenUsage(addChatTokenUsage(undefined, final), {});
  assert.equal(totals.requests, 2);
  assert.equal(totals.reportedRequests, 1);
  assert.equal(totals.totalTokens, 120);
  assert.deepEqual(parseTokenUsage('openai', { prompt_tokens: -5, completion_tokens: '20' }), {});
});
