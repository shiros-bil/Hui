// Local persistence: SQLite document table (one row per record) + SecureStore for secrets.
import * as SQLite from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';

const db = SQLite.openDatabaseSync('airp.db');
db.execSync(`PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS docs (coll TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (coll, id));`);

export function loadAll<T>(coll: string): T[] {
  // Parameterized queries everywhere: no string concatenation into SQL.
  const rows = db.getAllSync<{ json: string }>('SELECT json FROM docs WHERE coll = ?', [coll]);
  const out: T[] = [];
  for (const r of rows) {
    try { out.push(JSON.parse(r.json)); } catch { /* skip corrupt row */ }
  }
  return out;
}

export function put(coll: string, id: string, value: unknown) {
  db.runSync('INSERT OR REPLACE INTO docs (coll, id, json, updated) VALUES (?, ?, ?, ?)', [coll, id, JSON.stringify(value), Date.now()]);
}

export function remove(coll: string, id: string) {
  db.runSync('DELETE FROM docs WHERE coll = ? AND id = ?', [coll, id]);
}

export function clearColl(coll: string) {
  db.runSync('DELETE FROM docs WHERE coll = ?', [coll]);
}

const safeKey = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, '_');
export const secrets = {
  get: (k: string) => SecureStore.getItemAsync(safeKey(k)),
  set: (k: string, v: string) => SecureStore.setItemAsync(safeKey(k), v),
  del: (k: string) => SecureStore.deleteItemAsync(safeKey(k)),
};
