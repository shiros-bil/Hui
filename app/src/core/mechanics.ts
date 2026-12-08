// Detects whether a message carries an interactive game widget (status / inventory / skills…) that the AI
// is expected to keep updated — as opposed to HTML/CSS that is only decoration (styled letters, profile cards).

const BLOCK_OPEN = /<(div|table|section|ul|ol|details|aside|article|fieldset|progress|meter)\b/i;
const BLOCK_CLOSE = /<\/(div|table|section|ul|ol|details|aside|article|fieldset)>|<(progress|meter)\b[^>]*>/gi;

// Game-state words (RU/EN). Stems are matched at the start of a word.
const STATE_WORDS = [
  'hp', 'mp', 'sp', 'xp', 'exp', 'здоров', 'мана', 'выносл', 'опыт', 'уров', 'level', 'lvl', 'health', 'mana', 'stamina',
  'инвентар', 'inventory', 'сумк', 'рюкзак', 'предмет', 'items', 'снаряж', 'equipment',
  'навык', 'скилл', 'скил', 'умени', 'skill', 'abilit', 'перк', 'perk', 'талант', 'talent',
  'характеристик', 'стат', 'stats', 'attribute', 'атрибут', 'сила', 'ловкост', 'интеллект', 'харизм', 'str', 'dex', 'int', 'cha',
  'золот', 'монет', 'gold', 'coins', 'деньг', 'money', 'кредит', 'credits',
  'отношени', 'relationship', 'affection', 'симпати', 'привязанн', 'доверие', 'trust', 'любов', 'love', 'corruption', 'возбужд', 'arousal', 'lust', 'похоть',
  'квест', 'quest', 'задани', 'mission', 'миссия', 'цель', 'objective',
  'очк', 'points', 'репутац', 'reputation', 'голод', 'hunger', 'жажд', 'thirst', 'усталост', 'fatigue', 'рассудок', 'sanity',
];
const WORD_RE = new RegExp(`(^|[^\\p{L}\\p{N}_])(${STATE_WORDS.join('|')})`, 'giu');

export interface MechanicsInfo { interactive: boolean; reason: string }

/** The HTML part of a message (from the first block element to the last closing one), code samples excluded. */
function htmlRegion(src: string): string {
  const s = src.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  const a = s.search(BLOCK_OPEN);
  if (a < 0) return '';
  let end = -1;
  for (const m of s.matchAll(BLOCK_CLOSE)) end = (m.index ?? 0) + m[0].length;
  return end > a ? s.slice(a, end) + (s.slice(end).match(/<script[\s\S]*?<\/script>/gi)?.join('') ?? '') : '';
}

export function detectMechanics(src: string): MechanicsInfo {
  if (!src || !/<[a-z]/i.test(src)) return { interactive: false, reason: 'нет HTML' };
  const s = src.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  // The widget talks to the AI itself → the AI must know how to answer it.
  if (/\b(sendToAI|AIRP\.send|triggerSlash)\s*\(/.test(s)) return { interactive: true, reason: 'кнопки отправляют запросы ИИ' };
  const html = htmlRegion(s);
  if (!html) return { interactive: false, reason: 'только оформление' };
  const visible = html.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ');
  const words = new Set<string>();
  for (const m of visible.matchAll(WORD_RE)) words.add(m[2].toLowerCase());
  const meters = /<(progress|meter)\b/i.test(html) || /\bwidth\s*:\s*\d{1,3}(\.\d+)?%/i.test(html);
  const values = (visible.match(/\d+\s*\/\s*\d+|\d+\s*%|[:：]\s*[+-]?\d+\b/g) ?? []).length
    + (html.match(/>\s*[+-]?\d+(\.\d+)?\s*</g) ?? []).length;
  const scripted = /<script[\s>]|\son[a-z]+\s*=\s*["']|<(button|input|select)\b/i.test(html);
  // A state panel = game-state words AND values (numbers, bars) to keep updated.
  if (words.size >= 2 && (meters || values >= 2)) return { interactive: true, reason: `панель состояния (${[...words].slice(0, 4).join(', ')})` };
  if (words.size >= 4 && (values >= 1 || scripted)) return { interactive: true, reason: `игровая система (${[...words].slice(0, 4).join(', ')})` };
  return { interactive: false, reason: 'только оформление' };
}
