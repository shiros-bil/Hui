import { pgTable, text, timestamp, bigint, boolean, jsonb, primaryKey, uuid, index } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  displayName: text('display_name').notNull(),
  avatar: text('avatar'),
  tokenVersion: bigint('token_version', { mode: 'number' }).notNull().default(0),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const resetTokens = pgTable('reset_tokens', {
  tokenHash: text('token_hash').primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at').notNull(),
});

// One row per synced document, isolated by user_id (every query filters on it).
export const docs = pgTable('docs', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  coll: text('coll').notNull(),
  id: text('id').notNull(),
  data: jsonb('data'),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  serverTime: bigint('server_time', { mode: 'number' }).notNull(),
  deleted: boolean('deleted').notNull().default(false),
}, (t) => [primaryKey({ columns: [t.userId, t.coll, t.id] }), index('docs_user_time').on(t.userId, t.serverTime)]);

export const MIGRATION_SQL = `
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL UNIQUE, password_hash text NOT NULL, display_name text NOT NULL, avatar text, token_version bigint NOT NULL DEFAULT 0, created_at timestamp NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS reset_tokens (token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at timestamp NOT NULL);
CREATE TABLE IF NOT EXISTS docs (user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, coll text NOT NULL, id text NOT NULL, data jsonb, updated_at bigint NOT NULL, server_time bigint NOT NULL, deleted boolean NOT NULL DEFAULT false, PRIMARY KEY (user_id, coll, id));
CREATE INDEX IF NOT EXISTS docs_user_time ON docs (user_id, server_time);
`;
