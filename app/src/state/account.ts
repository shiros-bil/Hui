// Account + sync client for the AI RP Studio server (see /server). Tokens live in SecureStore.
// Sync model: per-document last-write-wins by updatedAt. API keys are never uploaded.
import { secrets } from '../core/db';
import { APP_USER_AGENT } from '../core/providers';
import { appFetch } from './engine';
import { getState } from './store';

export interface Me { id: string; email: string; displayName: string; avatar?: string | null }
const COLLS = ['characters', 'personas', 'lorebooks', 'presets', 'providers', 'chats', 'regex'] as const;

const base = () => getState().settings.serverUrl.replace(/\/+$/, '');

async function call(path: string, init: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<any> {
  if (!base()) throw new Error('Укажите адрес сервера');
  if (!/^https:\/\//.test(base()) && !/^http:\/\/(localhost|127\.|10\.|192\.168\.)/.test(base())) throw new Error('Сервер должен использовать HTTPS');
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'User-Agent': APP_USER_AGENT };
  if (init.auth !== false) {
    const t = await secrets.get('auth:access');
    if (t) headers.Authorization = `Bearer ${t}`;
  }
  let res = await appFetch(base() + path, { method: init.method ?? 'GET', headers, body: init.body ? JSON.stringify(init.body) : undefined });
  if (res.status === 401 && init.auth !== false && (await refresh())) {
    headers.Authorization = `Bearer ${await secrets.get('auth:access')}`;
    res = await appFetch(base() + path, { method: init.method ?? 'GET', headers, body: init.body ? JSON.stringify(init.body) : undefined });
  }
  const txt = await res.text();
  const j = txt ? JSON.parse(txt) : {};
  if (!res.ok) throw new Error(j.error ?? `HTTP ${res.status}`);
  return j;
}

async function refresh(): Promise<boolean> {
  const r = await secrets.get('auth:refresh');
  if (!r) return false;
  try {
    const j = await call('/auth/refresh', { method: 'POST', body: { refreshToken: r }, auth: false });
    await setTokens(j);
    return true;
  } catch { await logout(); return false; }
}

async function setTokens(j: { accessToken: string; refreshToken: string }) {
  await secrets.set('auth:access', j.accessToken);
  await secrets.set('auth:refresh', j.refreshToken);
}

export const account = {
  async register(email: string, password: string, displayName: string) { const j = await call('/auth/register', { method: 'POST', body: { email, password, displayName }, auth: false }); await setTokens(j); return j.user as Me; },
  async login(email: string, password: string) { const j = await call('/auth/login', { method: 'POST', body: { email, password }, auth: false }); await setTokens(j); return j.user as Me; },
  me: () => call('/me') as Promise<Me>,
  async isLoggedIn() { return !!(await secrets.get('auth:refresh')); },
  updateProfile: (p: { displayName?: string; avatar?: string | null }) => call('/me', { method: 'PATCH', body: p }) as Promise<Me>,
  changePassword: (oldPassword: string, newPassword: string) => call('/me/password', { method: 'POST', body: { oldPassword, newPassword } }),
  forgot: (email: string) => call('/auth/forgot', { method: 'POST', body: { email }, auth: false }),
  reset: (token: string, password: string) => call('/auth/reset', { method: 'POST', body: { token, password }, auth: false }),
  async deleteAccount(password: string) { await call('/me', { method: 'DELETE', body: { password } }); await logout(); },
  logout,
  /** Two-way sync. Local docs newer than server are pushed; server docs newer than local are pulled. */
  async sync(): Promise<string> {
    const s = getState();
    const since = Number((await secrets.get('sync:since')) ?? 0);
    const remote = await call(`/sync?since=${since}`);
    let pulled = 0, pushed = 0;
    for (const d of remote.docs as { coll: string; id: string; data: any; updatedAt: number; deleted: boolean }[]) {
      if (!(COLLS as readonly string[]).includes(d.coll)) continue;
      const local = (s[d.coll as (typeof COLLS)[number]] as any[]).find((x) => x.id === d.id);
      const lu = local?.updatedAt ?? 0;
      if (d.deleted) { if (local && lu <= d.updatedAt) { s.del(d.coll as any, d.id); pulled++; } continue; }
      if (!local || lu < d.updatedAt) { getState().upsert(d.coll as any, { ...d.data }); pulled++; }
    }
    const out: { coll: string; id: string; data: any; updatedAt: number }[] = [];
    for (const k of COLLS) for (const it of getState()[k] as any[]) {
      const u = it.updatedAt ?? 0;
      if (!u || u > since) out.push({ coll: k, id: it.id, data: it, updatedAt: u || Date.now() });
    }
    for (let i = 0; i < out.length; i += 50) { await call('/sync', { method: 'POST', body: { docs: out.slice(i, i + 50) } }); pushed += Math.min(50, out.length - i); }
    await secrets.set('sync:since', String(remote.serverTime ?? Date.now()));
    return `Получено: ${pulled}, отправлено: ${pushed}`;
  },
};

async function logout() {
  await secrets.del('auth:access'); await secrets.del('auth:refresh'); await secrets.del('sync:since');
}
