// Silent background translation of a freshly imported character into the phone language.
// Google mode: all fields via Google. AI mode: descriptions via Google; greetings are left for the manual
// AI translate button in the chat (AI never runs automatically).
import type { Character } from '../core/types';
import { deviceLang, translateMany } from '../core/translate';
import { appFetch } from './engine';
import { getState } from './store';
import { translationMode } from './translation';

const inFlight = new Set<string>();

export function autoTranslateCharacter(id: string) {
  if (translationMode(getState().settings) === 'off') return;
  if (inFlight.has(id)) return;
  inFlight.add(id);
  run(id).catch(() => {}).finally(() => inFlight.delete(id));
}

async function run(id: string) {
  const orig = getState().characters.find((c) => c.id === id);
  if (!orig) return;
  const lang = deviceLang();
  const mode = translationMode(getState().settings);
  const greetingsSrc = [orig.firstMessage, ...orig.alternateGreetings];
  const infoSrc = [orig.shortDescription, orig.description];

  let greetingOut = orig.firstMessage;
  let altOut = orig.alternateGreetings;
  let shortOut = orig.shortDescription;
  let descOut = orig.description;

  if (mode === 'ai') {
    // AI is intentionally not called here: only the manual translate button may run AI translation.
    const info = await translateMany(infoSrc, appFetch, lang).catch(() => infoSrc);
    shortOut = info[0] ?? shortOut;
    descOut = info[1] ?? descOut;
  } else {
    const all = await translateMany([...greetingsSrc, ...infoSrc], appFetch, lang);
    greetingOut = all[0] ?? greetingOut;
    altOut = all.slice(1, 1 + orig.alternateGreetings.length);
    const info = all.slice(1 + orig.alternateGreetings.length);
    shortOut = info[0] ?? shortOut;
    descOut = info[1] ?? descOut;
  }

  // Re-read and only replace fields the user has not edited meanwhile.
  const cur = getState().characters.find((c) => c.id === id);
  if (!cur) return;
  const next: Character = { ...cur };
  let changed = false;
  if (cur.firstMessage === orig.firstMessage && greetingOut !== cur.firstMessage) { next.firstMessage = greetingOut; changed = true; }
  if (JSON.stringify(cur.alternateGreetings) === JSON.stringify(orig.alternateGreetings) && JSON.stringify(altOut) !== JSON.stringify(cur.alternateGreetings)) {
    next.alternateGreetings = altOut; changed = true;
  }
  if (cur.shortDescription === orig.shortDescription && shortOut !== cur.shortDescription) { next.shortDescription = shortOut; changed = true; }
  if (cur.description === orig.description && descOut !== cur.description) { next.description = descOut; changed = true; }
  if (changed) getState().upsert('characters', next);
}
