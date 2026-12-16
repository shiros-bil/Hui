import type { Chat } from './types';

export const CHAT_COMMANDS = [
  { name: 'clear', description: 'Очистить контекст, сохранив сообщения' },
  { name: 'compact', description: 'Сжать историю, оставив 6 последних сообщений' },
  { name: 'help', description: 'Показать команды' },
  { name: 'stop', description: 'Остановить ответ ИИ' },
  { name: 'retry', description: 'Создать новый вариант последнего ответа' },
  { name: 'context', description: 'Открыть контекст и параметры чата' },
] as const;
export type ChatCommand = typeof CHAT_COMMANDS[number]['name'];
export type ContextCommand = 'clear' | 'compact';

export function commandSuggestions(input: string) {
  const query = input.trim().toLowerCase();
  return /^\/[a-z]*$/.test(query) ? CHAT_COMMANDS.filter(c => ('/' + c.name).startsWith(query)) : [];
}

export function parseChatCommand(input: string): ChatCommand | undefined {
  return CHAT_COMMANDS.find(c => '/' + c.name === input.trim().toLowerCase())?.name;
}

/** Detect any intervening context edits before applying a delayed or asynchronous operation. */
export const contextVersion = (chat: Chat) => {
  const { tokenUsage, updatedAt, ...context } = chat;
  return JSON.stringify(context);
};

export function clearedContext(chat: Chat, sessionId: string): Chat {
  return { ...chat, sessionId, summary: '', memory: '', messages: chat.messages.map(m => ({ ...m, excluded: true })) };
}

export function compactMessageIds(chat: Chat): Set<string> {
  const active = chat.messages.filter(m => !m.excluded);
  return new Set(active.slice(0, Math.max(0, active.length - 6)).filter(m => !m.pinned).map(m => m.id));
}

export function compactedContext(chat: Chat, ids: Set<string>, summary: string, sessionId: string): Chat {
  return { ...chat, sessionId, summary, messages: chat.messages.map(m => ids.has(m.id) ? { ...m, excluded: true } : m) };
}

export function summaryChunks(text: string, maxChars: number): string[] {
  const limit = Math.max(1, Math.floor(maxChars));
  const chunks: string[] = [];
  for (let start = 0; start < text.length;) {
    let end = Math.min(text.length, start + limit);
    if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1]) && /[\uDC00-\uDFFF]/.test(text[end])) end++;
    chunks.push(text.slice(start, end)); start = end;
  }
  return chunks;
}

/** Cancellation still wins if the timer callback has already entered the event queue. */
export function deferContextAction(commit: () => void, schedule: (callback: () => void, ms: number) => () => void = (cb, ms) => {
  const timer = setTimeout(cb, ms);
  return () => clearTimeout(timer);
}) {
  let active = true;
  const cancelTimer = schedule(() => { if (active) { active = false; commit(); } }, 5000);
  return () => { active = false; cancelTimer(); };
}
