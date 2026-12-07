// Silent background translation of a freshly imported character's greetings and description into Russian.
// No UI: fields are replaced in place when ready; any failure leaves the original text.
import type { Character } from '../core/types';
import { deviceLang, translateText } from '../core/translate';
import { appFetch } from './engine';
import { getState } from './store';

const FIELDS = ['firstMessage', 'shortDescription', 'description'] as const;
const inFlight = new Set<string>();

export function autoTranslateCharacter(id: string) {
  if (!getState().settings.autoTranslate) return;
  if (inFlight.has(id)) return;
  inFlight.add(id);
  run(id).catch(() => {}).finally(() => inFlight.delete(id));
}

async function run(id: string) {
  const orig = getState().characters.find((c) => c.id === id);
  if (!orig) return;
  const lang = deviceLang();
  const tr: Partial<Character> = {};
  for (const k of FIELDS) {
    try { tr[k] = await translateText(orig[k], appFetch, lang); } catch { /* keep original */ }
  }
  const greetings: string[] = [];
  for (const g of orig.alternateGreetings) {
    try { greetings.push(await translateText(g, appFetch, lang)); } catch { greetings.push(g); }
  }
  // Re-read and only replace fields the user has not edited meanwhile.
  const cur = getState().characters.find((c) => c.id === id);
  if (!cur) return;
  const next: Character = { ...cur };
  let changed = false;
  for (const k of FIELDS) if (tr[k] !== undefined && cur[k] === orig[k] && tr[k] !== cur[k]) { next[k] = tr[k]!; changed = true; }
  if (JSON.stringify(cur.alternateGreetings) === JSON.stringify(orig.alternateGreetings) && JSON.stringify(greetings) !== JSON.stringify(orig.alternateGreetings)) {
    next.alternateGreetings = greetings; changed = true;
  }
  if (changed) getState().upsert('characters', next);
}
