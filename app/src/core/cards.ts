// Character Card V1/V2/V3 import & export (JSON and PNG with tEXt "chara"/"ccv3" chunks).
import type { Character } from './types';
import { importLorebook, toCharacterBook } from './lorebook';
import { b64ToUtf8, latin1, utf8ToB64, fromLatin1, bytesToBase64 } from './bytes';
import { uid } from './util';

const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function isPng(b: Uint8Array) { return PNG_SIG.every((v, i) => b[i] === v); }

/** Returns tEXt chunks as keyword -> text. */
export function readPngText(b: Uint8Array): Record<string, string> {
  if (!isPng(b)) throw new Error('Файл не является PNG');
  const out: Record<string, string> = {};
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let p = 8;
  while (p + 8 <= b.length) {
    const len = dv.getUint32(p);
    const type = latin1(b.subarray(p + 4, p + 8));
    const data = b.subarray(p + 8, p + 8 + len);
    if (type === 'tEXt') {
      const z = data.indexOf(0);
      if (z > 0) out[latin1(data.subarray(0, z))] = latin1(data.subarray(z + 1));
    }
    if (type === 'IEND') break;
    p += 12 + len;
  }
  return out;
}

/** Rewrites PNG, dropping existing chara/ccv3 chunks and inserting new ones before IEND. */
export function writePngText(b: Uint8Array, chunks: Record<string, string>): Uint8Array {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const parts: Uint8Array[] = [b.subarray(0, 8)];
  let p = 8;
  const mk = (key: string, text: string) => {
    const data = fromLatin1(key + '\0' + text);
    const c = new Uint8Array(12 + data.length);
    const v = new DataView(c.buffer);
    v.setUint32(0, data.length);
    c.set(fromLatin1('tEXt'), 4);
    c.set(data, 8);
    v.setUint32(8 + data.length, crc32(c.subarray(4, 8 + data.length)));
    return c;
  };
  while (p + 8 <= b.length) {
    const len = dv.getUint32(p);
    const type = latin1(b.subarray(p + 4, p + 8));
    const chunk = b.subarray(p, p + 12 + len);
    if (type === 'IEND') { for (const [k, v] of Object.entries(chunks)) parts.push(mk(k, v)); parts.push(chunk); break; }
    if (type === 'tEXt') {
      const z = chunk.indexOf(0, 8);
      const key = latin1(chunk.subarray(8, z));
      if (key in chunks) { p += 12 + len; continue; }
    }
    parts.push(chunk);
    p += 12 + len;
  }
  const total = parts.reduce((s, x) => s + x.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const x of parts) { out.set(x, o); o += x.length; }
  return out;
}

export function blankCharacter(p: Partial<Character> = {}): Character {
  const now = Date.now();
  return {
    id: uid(), name: 'Новый персонаж', shortDescription: '', description: '', personality: '', scenario: '',
    firstMessage: '', alternateGreetings: [], exampleMessages: '', speakingStyle: '', systemPrompt: '',
    postHistoryInstructions: '', authorNotes: '', creatorNotes: '', creator: '', characterVersion: '1.0',
    tags: [], favorite: false, extensions: {}, createdAt: now, updatedAt: now, ...p,
  };
}

/** Chat background from a V3 card: assets[] entry of type "background" (only inline data or http(s) URIs are usable). */
export function cardBackground(d: any): string | undefined {
  const list = Array.isArray(d?.assets) ? d.assets : [];
  const a = list.find((x: any) => x?.type === 'background' && typeof x.uri === 'string' && /^(https?:|data:image\/)/i.test(x.uri));
  return a?.uri;
}

/** Parse any card JSON (V1 flat, V2 {spec:'chara_card_v2',data}, V3 {spec:'chara_card_v3',data}). */
export function cardToCharacter(raw: any, avatar?: string): Character {
  if (raw?.format === 'airp-character' && raw.character) return { ...raw.character, id: uid(), avatar: avatar ?? raw.character.avatar };
  const d = raw?.data && (raw.spec === 'chara_card_v2' || raw.spec === 'chara_card_v3' || raw.data.name) ? raw.data : raw;
  if (!d || typeof d.name !== 'string') throw new Error('Не найдено поле name — это не карточка персонажа');
  const ext = d.extensions ?? {};
  return blankCharacter({
    name: d.name,
    avatar,
    background: cardBackground(d),
    shortDescription: d.tagline ?? ext.tagline ?? (d.creator_notes ? String(d.creator_notes).slice(0, 140) : ''),
    description: d.description ?? '',
    personality: d.personality ?? '',
    scenario: d.scenario ?? '',
    firstMessage: d.first_mes ?? '',
    alternateGreetings: Array.isArray(d.alternate_greetings) ? d.alternate_greetings : [],
    exampleMessages: d.mes_example ?? '',
    speakingStyle: ext.airp?.speakingStyle ?? '',
    systemPrompt: d.system_prompt ?? '',
    postHistoryInstructions: d.post_history_instructions ?? '',
    authorNotes: ext.airp?.authorNotes ?? ext.depth_prompt?.prompt ?? '',
    creatorNotes: d.creator_notes ?? raw.creatorcomment ?? '',
    creator: d.creator ?? '',
    characterVersion: d.character_version ?? '',
    tags: Array.isArray(d.tags) ? d.tags : [],
    lorebook: d.character_book ? importLorebook(d.character_book, `${d.name} — лорбук`) : undefined,
    extensions: ext,
  });
}

export function characterToCardV2(c: Character) {
  return {
    spec: 'chara_card_v2', spec_version: '2.0',
    data: {
      name: c.name, description: c.description, personality: c.personality, scenario: c.scenario,
      first_mes: c.firstMessage, mes_example: c.exampleMessages, creator_notes: c.creatorNotes,
      system_prompt: c.systemPrompt, post_history_instructions: c.postHistoryInstructions,
      alternate_greetings: c.alternateGreetings, tags: c.tags, creator: c.creator,
      character_version: c.characterVersion,
      character_book: c.lorebook ? toCharacterBook(c.lorebook) : undefined,
      extensions: { ...c.extensions, airp: { speakingStyle: c.speakingStyle, authorNotes: c.authorNotes, tagline: c.shortDescription } },
    },
  };
}

export function characterToCardV3(c: Character) {
  const v2 = characterToCardV2(c);
  const assets = c.background && /^(https?:|data:image\/)/i.test(c.background) ? [{ type: 'background', uri: c.background, name: 'background', ext: (/^data:image\/(\w+)/.exec(c.background)?.[1] ?? c.background.split('?')[0].split('.').pop() ?? 'png').toLowerCase() }] : undefined;
  return { spec: 'chara_card_v3', spec_version: '3.0', data: { ...v2.data, ...(assets ? { assets } : {}), group_only_greetings: [], nickname: c.name, creation_date: Math.floor(c.createdAt / 1000), modification_date: Math.floor(c.updatedAt / 1000) } };
}

export function characterFromPng(bytes: Uint8Array): Character {
  const t = readPngText(bytes);
  const payload = t.ccv3 ?? t.chara;
  if (!payload) throw new Error('В PNG нет метаданных персонажа (chara/ccv3)');
  const json = JSON.parse(b64ToUtf8(payload));
  return cardToCharacter(json, 'data:image/png;base64,' + bytesToBase64(bytes));
}

export function characterToPng(c: Character, basePng: Uint8Array): Uint8Array {
  return writePngText(basePng, {
    chara: utf8ToB64(JSON.stringify(characterToCardV2(c))),
    ccv3: utf8ToB64(JSON.stringify(characterToCardV3(c))),
  });
}

// 1x1 black PNG used when a character has no PNG avatar.
export const BLANK_PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNgYGD4DwABBAEAwS2OUAAAAABJRU5ErkJggg==';
