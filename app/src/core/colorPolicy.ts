import type { Message } from './types';

/** Remember explicit appearance requests even when old messages are trimmed from the API context. */
export function colorPreference(messages: Message[]): 'off' | 'on' | undefined {
  for (const message of [...messages].reverse()) {
    if (message.role !== 'user' || message.hidden || message.excluded) continue;
    const text = (message.swipes[message.swipeIndex]?.text ?? '').trim().toLowerCase();
    if (text.length > 1500) continue;
    if (/(?:не\s*(?:используй|юзай|применяй|добавляй|крась|раскрашивай)|убери|отключи|хватит)[^\n.!?]{0,80}(?:цвет|раскрас)|без\s+(?:цвет|раскрас)|(?:do not|don't|stop|disable|no)\s+(?:use\s+|using\s+)?colo[u]?r/.test(text)) return 'off';
    if (/(?:включи|верни|используй|добавляй|разрешаю)[^\n.!?]{0,70}(?:цвет|раскрас)|(?:enable|use)\s+colo[u]?r/.test(text)) return 'on';
  }
}

/** Keep code examples and file-operation fences literal. */
export function stripColorMarkup(text: string): string {
  return text.split(/(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]*`|https?:\/\/[^\s<>"']+)/g).map((part, i) => i % 2 ? part : part.replace(/\\?\/[ \t]*(red|blue|green|yellow|purple)[ \t]*\\?\//gi, '')).join('');
}
