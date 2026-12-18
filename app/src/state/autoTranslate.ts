// Silent background translation of a freshly imported character into the phone language.
// Google mode: all fields via Google. AI mode: only initial greetings via AI, everything else via Google.
import type { Character } from '../core/types';
import { deviceLang, translateMany } from '../core/translate';
import { appFetch } from './engine';
import { getState } from './store';
import { translateManyAI, translationMode } from './translation';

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

  let greetings = greetingsSrc;
  let info = infoSrc;
  if (mode === 'ai') {
    try {
      greetings = await translateManyAI(greetingsSrc, appFetch, lang);
    } catch {
      greetings = await translateMany(greetingsSrc, appFetch, lang).catch(() => greetingsSrc);
    }
    info = await translateMany(infoSrc, appFetch, lang).catch(() => infoSrc);
  } else {
    const all = await translateMany([...greetingsSrc, ...infoSrc], appFetch, lang);
    greetings = all.slice(0, greetingsSrc.length);
    info = all.slice(greetingsSrc.length);
  }

  const tr: Partial<Character> = {
    firstMessage: greetings[0],
    shortDescription: info[0],
    description: info[1],
  };
  const greetingsOut = greetings.slice(1);
  // Re-read and only replace fields the user has not edited meanwhile.
  const cur = getState().characters.find((c) => c.id === id);
  if (!cur) return;
  const next: Character = { ...cur };
  let changed = false;
  for (const k of ['firstMessage', 'shortDescription', 'description'] as const) {
    const value = tr[k];
    if (value !== undefined && cur[k] === orig[k] && value !== cur[k]) { next[k] = value; changed = true; }
  }
  if (JSON.stringify(cur.alternateGreetings) === JSON.stringify(orig.alternateGreetings) && JSON.stringify(greetingsOut) !== JSON.stringify(orig.alternateGreetings)) {
    next.alternateGreetings = greetingsOut; changed = true;
  }
  if (changed) getState().upsert('characters', next);
}
