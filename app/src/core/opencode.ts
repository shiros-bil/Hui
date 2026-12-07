// OpenCode Go integration. Honest-by-design: only values actually returned by the service are shown.
// Sources of truth:
//   1) GET {baseUrl}/models — auth check + model list;
//   2) rate-limit / usage headers on real responses (x-ratelimit-*, retry-after, any *usage*/*quota*/*limit* header);
//   3) optional usage endpoint URL (configurable — if OpenCode publishes one, set it in Settings).
// Nothing is hard-coded: anything missing is rendered as «Недоступно».
import type { ProviderConfig } from './types';
import { ApiError, APP_USER_AGENT, listModels, type FetchFn } from './providers';

export interface LimitWindow { label: string; used?: number; limit?: number; remaining?: number; percent?: number; resetsAt?: number; unit?: string }

export interface OpenCodeStatus {
  checkedAt: number;
  auth: 'ok' | 'invalid' | 'error' | 'unknown';
  subscription: 'active' | 'inactive' | 'unknown';
  models: string[];
  windows: LimitWindow[];
  rawHeaders: Record<string, string>;
  rawUsage?: unknown;
  error?: string;
}

const pickNum = (v: unknown) => (v === undefined || v === null || v === '' || isNaN(Number(v)) ? undefined : Number(v));

function parseReset(v: string | undefined, now: number): number | undefined {
  if (!v) return undefined;
  const n = Number(v);
  if (!isNaN(n)) return n > 1e12 ? n : n > 1e9 ? n * 1000 : now + n * 1000; // epoch ms / epoch s / seconds-from-now
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?$/.exec(v);
  if (m && (m[1] || m[2] || m[3])) return now + ((+(m[1] ?? 0)) * 3600 + (+(m[2] ?? 0)) * 60 + (+(m[3] ?? 0))) * 1000;
  const d = Date.parse(v);
  return isNaN(d) ? undefined : d;
}

/** Extract limit windows from standard and vendor rate-limit headers. */
export function windowsFromHeaders(h: Record<string, string>, now = Date.now()): LimitWindow[] {
  const out: LimitWindow[] = [];
  const groups = new Map<string, Record<string, string>>();
  for (const [k, v] of Object.entries(h)) {
    const m = /^x-ratelimit-(limit|remaining|reset|used)(?:-(.+))?$/.exec(k) ?? /^(?:x-)?(?:opencode-)?(?:usage|quota)-(limit|remaining|reset|used)(?:-(.+))?$/.exec(k);
    if (!m) continue;
    const g = m[2] ?? 'requests';
    if (!groups.has(g)) groups.set(g, {});
    groups.get(g)![m[1]] = v;
  }
  for (const [g, x] of groups) {
    const limit = pickNum(x.limit), remaining = pickNum(x.remaining), used = pickNum(x.used) ?? (limit !== undefined && remaining !== undefined ? limit - remaining : undefined);
    out.push({ label: labelFor(g), limit, remaining, used, percent: limit ? Math.round(((used ?? 0) / limit) * 100) : undefined, resetsAt: parseReset(x.reset, now) });
  }
  return out;
}

function labelFor(g: string) {
  const s = g.toLowerCase();
  if (/5h|five|rolling/.test(s)) return 'Лимит 5 часов';
  if (/week|7d/.test(s)) return 'Недельный лимит';
  if (/month|30d/.test(s)) return 'Месячный лимит';
  if (s === 'requests') return 'Запросы';
  if (s === 'tokens') return 'Токены';
  return g;
}

/** Best-effort generic parser for a JSON usage document (field names are not guessed as facts — we only map what exists). */
export function windowsFromUsageJson(j: any, now = Date.now()): LimitWindow[] {
  const out: LimitWindow[] = [];
  const visit = (node: any, path: string) => {
    if (!node || typeof node !== 'object') return;
    const keys = Object.keys(node);
    const has = (re: RegExp) => keys.find((k) => re.test(k));
    const lk = has(/^(limit|max|total|cap)/i), uk = has(/^(used|usage|spent|consumed)/i), rk = has(/^remaining|left$/i), pk = has(/percent|pct|ratio/i), tk = has(/reset/i);
    if ((lk || uk || rk || pk) && keys.every((k) => typeof node[k] !== 'object' || node[k] === null)) {
      const limit = pickNum(node[lk!]), used = pickNum(node[uk!]), remaining = pickNum(node[rk!]);
      let percent = pickNum(node[pk!]);
      if (percent !== undefined && percent <= 1) percent = Math.round(percent * 100);
      if (percent === undefined && limit) percent = Math.round(((used ?? (remaining !== undefined ? limit - remaining : 0)) / limit) * 100);
      out.push({ label: labelFor(path || 'usage'), limit, used, remaining, percent, resetsAt: parseReset(node[tk!] !== undefined ? String(node[tk!]) : undefined, now), unit: node.unit ?? (/cost|usd|dollar/i.test(path) ? '$' : undefined) });
      return;
    }
    for (const k of keys) visit(node[k], path ? `${path}.${k}` : k);
  };
  visit(j, '');
  return out;
}

export async function checkOpenCode(cfg: ProviderConfig, key: string, f: FetchFn, usageUrl: string, lastHeaders: Record<string, string>): Promise<OpenCodeStatus> {
  const st: OpenCodeStatus = { checkedAt: Date.now(), auth: 'unknown', subscription: 'unknown', models: [], windows: windowsFromHeaders(lastHeaders), rawHeaders: lastHeaders };
  if (!key) { st.auth = 'invalid'; st.error = 'API-ключ не задан'; return st; }
  try {
    st.models = await listModels(cfg, key, f);
    st.auth = 'ok';
    st.subscription = st.models.length ? 'active' : 'unknown';
  } catch (e) {
    if (e instanceof ApiError) {
      st.auth = e.kind === 'auth' ? 'invalid' : 'error';
      if (e.kind === 'quota') { st.auth = 'ok'; st.subscription = 'inactive'; }
      st.error = e.message;
    } else { st.auth = 'error'; st.error = String(e); }
  }
  if (usageUrl.trim()) {
    try {
      const res = await f(usageUrl.trim(), { headers: { Authorization: `Bearer ${key}`, 'User-Agent': APP_USER_AGENT, Accept: 'application/json' } });
      if (res.ok) {
        st.rawUsage = await res.json();
        const w = windowsFromUsageJson(st.rawUsage);
        if (w.length) st.windows = w;
      } else st.error = (st.error ? st.error + '; ' : '') + `usage endpoint: HTTP ${res.status}`;
    } catch (e) { st.error = (st.error ? st.error + '; ' : '') + `usage endpoint: ${String(e)}`; }
  }
  return st;
}
