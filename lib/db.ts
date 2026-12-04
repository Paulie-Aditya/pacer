import { createClient, type Client, type InValue } from "@libsql/client";

// Local dev uses a SQLite file; in production point DATABASE_URL at a Turso
// (libsql) database and set DATABASE_AUTH_TOKEN.
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    github_id INTEGER UNIQUE NOT NULL,
    login TEXT UNIQUE NOT NULL,
    name TEXT,
    avatar_url TEXT,
    gh_token TEXT,
    leetcode_username TEXT,
    lc_easy INTEGER NOT NULL DEFAULT 0,
    lc_medium INTEGER NOT NULL DEFAULT 0,
    lc_hard INTEGER NOT NULL DEFAULT 0,
    lc_synced_at INTEGER,
    gh_synced_at INTEGER,
    sync_error TEXT,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS squads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    invite_code TEXT UNIQUE NOT NULL,
    goal INTEGER NOT NULL DEFAULT 150,
    created_by INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS squad_members (
    squad_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    joined_at INTEGER NOT NULL,
    PRIMARY KEY (squad_id, user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS activities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    track TEXT NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    link TEXT,
    points INTEGER NOT NULL DEFAULT 0,
    external_id TEXT,
    created_at INTEGER NOT NULL,
    UNIQUE (user_id, external_id)
  )`,
  `CREATE INDEX IF NOT EXISTS activities_user_time ON activities (user_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS checklist_done (
    user_id INTEGER NOT NULL,
    item_id TEXT NOT NULL,
    done_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, item_id)
  )`,
  `CREATE TABLE IF NOT EXISTS applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    company TEXT NOT NULL,
    role TEXT NOT NULL,
    status TEXT NOT NULL,
    hidden INTEGER NOT NULL DEFAULT 0,
    link TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS kudos (
    activity_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (activity_id, user_id)
  )`,
];

// Columns added after the first release. Each runs once; "duplicate column" errors are ignored.
const MIGRATIONS = [
  "ALTER TABLE users ADD COLUMN gh_refresh_token TEXT",
  "ALTER TABLE users ADD COLUMN gh_token_expires_at INTEGER",
];

type State = { client: Client; ready: Promise<unknown> };
const g = globalThis as unknown as { __prepsquadDb?: State };

// Vercel's Turso integration sets TURSO_DATABASE_URL / TURSO_AUTH_TOKEN.
export const dbConfig = {
  url: process.env.DATABASE_URL || process.env.TURSO_DATABASE_URL || "",
  authToken: process.env.DATABASE_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN || undefined,
};

function state(): State {
  if (!g.__prepsquadDb) {
    if (!dbConfig.url && process.env.VERCEL) {
      throw new Error("No database configured. Set DATABASE_URL (or TURSO_DATABASE_URL) to your Turso URL.");
    }
    const client = createClient({ url: dbConfig.url || "file:pacer.db", authToken: dbConfig.authToken });
    const ready = client
      .batch(SCHEMA, "write")
      .then(async () => {
        for (const sql of MIGRATIONS) await client.execute(sql).catch(() => {});
      })
      .catch((err) => {
      g.__prepsquadDb = undefined;
      throw err;
    });
    g.__prepsquadDb = { client, ready };
  }
  return g.__prepsquadDb;
}

async function getDb() {
  const s = state();
  await s.ready;
  return s.client;
}

export type Args = InValue[];

export async function all<T>(sql: string, args: Args = []): Promise<T[]> {
  const r = await (await getDb()).execute({ sql, args });
  return r.rows.map(
    (row) => Object.fromEntries(r.columns.map((c, i) => [c, row[i]])) as T,
  );
}

export async function one<T>(sql: string, args: Args = []): Promise<T | null> {
  return (await all<T>(sql, args))[0] ?? null;
}

export async function run(sql: string, args: Args = []) {
  const r = await (await getDb()).execute({ sql, args });
  return {
    id: r.lastInsertRowid != null ? Number(r.lastInsertRowid) : null,
    changes: r.rowsAffected,
  };
}

export type User = {
  id: number;
  github_id: number;
  login: string;
  name: string | null;
  avatar_url: string | null;
  gh_token: string | null;
  gh_refresh_token: string | null;
  gh_token_expires_at: number | null;
  leetcode_username: string | null;
  lc_easy: number;
  lc_medium: number;
  lc_hard: number;
  lc_synced_at: number | null;
  gh_synced_at: number | null;
  sync_error: string | null;
  created_at: number;
};

export type Squad = {
  id: number;
  slug: string;
  name: string;
  invite_code: string;
  goal: number;
  created_by: number;
  created_at: number;
};
