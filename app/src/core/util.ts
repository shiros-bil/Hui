export function uid(): string {
  const r = () => Math.random().toString(36).slice(2, 10);
  return Date.now().toString(36) + r() + r();
}

/** Stable long random id for provider sessions (x-opencode-session). */
export function sessionId(): string {
  const hex = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${'89ab'[Math.floor(Math.random() * 4)]}${hex(3)}-${hex(12)}`;
}

/** Heuristic token estimate (chars per token configurable in settings). */
export function estimateTokens(text: string, charsPerToken = 3.5): number {
  if (!text) return 0;
  return Math.ceil(text.length / charsPerToken);
}

export interface MacroCtx {
  char: string; user: string; persona: string; scenario: string; description: string;
  personality: string; world_info: string; lorebook: string; [k: string]: string;
}

/** Replace {{var}} macros (case-insensitive), plus SillyTavern-style <USER>/<BOT>. */
export function applyMacros(text: string, ctx: Partial<MacroCtx>): string {
  if (!text) return '';
  return text
    .replace(/\{\{\s*([a-zA-Z_]+)\s*\}\}/g, (m, k: string) => {
      const key = k.toLowerCase();
      if (key === 'time') return new Date().toLocaleTimeString();
      if (key === 'date') return new Date().toLocaleDateString();
      const v = ctx[key];
      return v !== undefined ? v : m;
    })
    .replace(/<USER>/gi, ctx.user ?? '<USER>')
    .replace(/<BOT>/gi, ctx.char ?? '<BOT>');
}

export function clamp(n: number, a: number, b: number) { return Math.max(a, Math.min(b, n)); }

export function safeJson<T>(s: string, fallback: T): T {
  if (!s || !s.trim()) return fallback;
  try { return JSON.parse(s) as T; } catch { return fallback; }
}

/** Parse /pattern/flags into a RegExp, or null if not a regex literal / invalid. */
export function parseRegexLiteral(s: string): RegExp | null {
  const m = /^\/(.+)\/([gimsuy]*)$/s.exec(s.trim());
  if (!m) return null;
  try { return new RegExp(m[1], m[2]); } catch { return null; }
}
