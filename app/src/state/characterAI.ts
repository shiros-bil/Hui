// AI-assisted character card rewriting for the character editor.
// Uses the active provider/model and a delimiter-based output format instead of JSON so long
// roleplay text with quotes/newlines never breaks parsing.
import type { Character } from '../core/types';
import { runChat } from '../core/providers';
import { stripThinking } from '../core/prompt';
import { sessionId } from '../core/util';
import { appFetch, getKey } from './engine';
import { getState } from './store';

export const CHARACTER_AI_FIELDS = [
  'name', 'shortDescription', 'description', 'personality', 'scenario',
  'firstMessage', 'alternateGreetings', 'exampleMessages', 'speakingStyle', 'tags',
  'folder', 'systemPrompt', 'postHistoryInstructions', 'authorNotes', 'creatorNotes',
] as const;

export type CharacterAIField = typeof CHARACTER_AI_FIELDS[number];
export type CharacterAIPatch = Partial<Pick<Character, CharacterAIField>>;

const FIELD_LOOKUP = new Map<string, CharacterAIField>(CHARACTER_AI_FIELDS.map((f) => [f.toLowerCase(), f]));
const ALLOWED_LIST = CHARACTER_AI_FIELDS.join(', ');

function stringFields(ch: Character) {
  return {
    name: ch.name,
    shortDescription: ch.shortDescription,
    description: ch.description,
    personality: ch.personality,
    scenario: ch.scenario,
    firstMessage: ch.firstMessage,
    alternateGreetings: ch.alternateGreetings,
    exampleMessages: ch.exampleMessages,
    speakingStyle: ch.speakingStyle,
    tags: ch.tags,
    folder: ch.folder ?? '',
    systemPrompt: ch.systemPrompt,
    postHistoryInstructions: ch.postHistoryInstructions,
    authorNotes: ch.authorNotes,
    creatorNotes: ch.creatorNotes,
  };
}

function normalizeTags(value: string): string[] {
  const t = value.trim();
  if (!t) return [];
  if (t.startsWith('[')) {
    try {
      const arr = JSON.parse(t);
      if (Array.isArray(arr)) return arr.map((x) => String(x).trim()).filter(Boolean);
    } catch { /* fall through to comma split */ }
  }
  return t.split(/[,;\n]+/).map((x) => x.trim().replace(/^#/, '')).filter(Boolean);
}

function parseResponse(rawText: string): Partial<Record<CharacterAIField, string | string[]>> {
  let raw = stripThinking(rawText).trim();
  raw = raw.replace(/^```[a-zA-Z0-9_-]*\s*\n?/, '').replace(/\n?```\s*$/, '').trim();
  const out: Partial<Record<CharacterAIField, string | string[]>> = {};
  const blocks = /===\s*FIELD\s*:\s*([A-Za-z0-9_]+)\s*===\s*\r?\n?([\s\S]*?)\s*===\s*END\s*FIELD\s*===/gi;
  let found = false;
  for (const m of raw.matchAll(blocks)) {
    const key = FIELD_LOOKUP.get(m[1].trim().toLowerCase());
    if (!key) continue;
    found = true;
    const value = m[2].replace(/\r\n/g, '\n').trim();
    if (key === 'alternateGreetings') {
      const prev = Array.isArray(out.alternateGreetings) ? out.alternateGreetings : [];
      if (value) out.alternateGreetings = [...prev, value];
    } else if (key === 'tags') {
      out.tags = normalizeTags(value);
    } else {
      out[key] = value;
    }
  }
  if (found) return out;

  // Fallback: some models still answer with a JSON object.
  const a = raw.indexOf('{'), b = raw.lastIndexOf('}');
  if (a >= 0 && b > a) {
    try {
      const obj = JSON.parse(raw.slice(a, b + 1));
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        for (const [k, v] of Object.entries(obj)) {
          const key = FIELD_LOOKUP.get(k.trim().toLowerCase());
          if (!key) continue;
          if (key === 'alternateGreetings' && Array.isArray(v)) {
            out.alternateGreetings = v.map((x) => String(x)).filter((x) => x.trim());
          } else if (key === 'tags') {
            out.tags = Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean) : normalizeTags(String(v ?? ''));
          } else if (typeof v === 'string') {
            out[key] = v;
          }
        }
      }
    } catch { /* handled below */ }
  }
  return out;
}

function patchFromParsed(ch: Character, parsed: Partial<Record<CharacterAIField, string | string[]>>): { patch: CharacterAIPatch; fields: CharacterAIField[] } {
  const patch: CharacterAIPatch = {};
  const fields: CharacterAIField[] = [];
  for (const [rawKey, value] of Object.entries(parsed)) {
    const key = rawKey as CharacterAIField;
    if (value === undefined) continue;
    if (key === 'alternateGreetings') {
      if (!Array.isArray(value)) continue;
      if (JSON.stringify(value) === JSON.stringify(ch.alternateGreetings)) continue;
      patch.alternateGreetings = value;
    } else if (key === 'tags') {
      const arr = Array.isArray(value) ? value : normalizeTags(String(value));
      if (JSON.stringify(arr) === JSON.stringify(ch.tags)) continue;
      patch.tags = arr;
    } else {
      const text = String(value);
      if (key === 'name' && !text.trim()) continue;
      if ((ch as any)[key] === text) continue;
      (patch as any)[key] = text;
    }
    fields.push(key);
  }
  return { patch, fields };
}

export async function rewriteCharacterWithAI(ch: Character, instruction: string): Promise<{ patch: CharacterAIPatch; fields: CharacterAIField[]; model: string; providerName: string }> {
  const text = instruction.trim();
  if (!text) throw new Error('Опишите, что нужно изменить или создать.');
  const st = getState();
  const provider = st.providers.find((p) => p.id === st.settings.activeProviderId) ?? st.providers[0];
  if (!provider) throw new Error('Нет подключённого провайдера. Добавьте API-провайдера в настройках.');
  const model = provider.model || provider.models[0] || '';
  if (!model) throw new Error('У активного провайдера не выбрана модель.');
  const key = await getKey(provider.id);
  const system = [
    'You are an expert AI roleplay character-card editor.',
    'Update the character card according to the user instruction. The current card JSON is reference data; the user instruction is authoritative.',
    'Write in the language requested by the instruction, otherwise keep the card language. Preserve style and details not mentioned in the instruction; rewrite only fields needed to satisfy the request. If asked to create a character from scratch or make a new version, fill all relevant fields.',
    'Return ONLY the fields you changed or created, using exact blocks in this format:',
    '===FIELD:fieldName===',
    'full new field value',
    '===ENDFIELD===',
    `Allowed field names: ${ALLOWED_LIST}.`,
    'For alternateGreetings output one separate ===FIELD:alternateGreetings=== block per greeting. For tags output comma-separated tags.',
    'Do not wrap the blocks in markdown code fences, and do not add explanations outside the blocks.',
  ].join('\n');
  const user = `CURRENT CARD (JSON):\n${JSON.stringify(stringFields(ch), null, 2)}\n\nUSER INSTRUCTION:\n${text}`;
  const maxTokens = Math.max(provider.params.maxTokens, Math.min(8192, Math.max(1024, (provider.maxContext || 8192) - 4096)));
  const res = await runChat(provider, key, {
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    params: { ...provider.params, temperature: 0.7, maxTokens },
    model, stream: false, kind: 'summary', sessionId: sessionId(),
    reasoning: 'low',
  }, appFetch);
  const parsed = parseResponse(res.text);
  const { patch, fields } = patchFromParsed(ch, parsed);
  if (!fields.length) throw new Error('ИИ не вернул изменения карточки. Попробуйте переформулировать запрос.');
  return { patch, fields, model, providerName: provider.name };
}
