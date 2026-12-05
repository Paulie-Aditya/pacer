import { createClient, type Client, type InValue } from "@libsql/client";

// Local dev uses a SQLite file; in production point DATABASE_URL at a Turso
// (libsql) database and set DATABASE_AUTH_TOKEN.

// Accounts are username + password. GitHub is an optional linked username
// (github_login) used for contribution sync; github_id and the gh_token
// columns belong to the parked GitHub sign-in.
function usersTable(name: string) {
  return `CREATE TABLE IF NOT EXISTS ${name} (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    login TEXT UNIQUE NOT NULL COLLATE NOCASE,
    name TEXT,
    avatar_url TEXT,
    password_hash TEXT,
    failed_logins INTEGER NOT NULL DEFAULT 0,
    locked_until INTEGER,
    github_login TEXT,
    github_id INTEGER UNIQUE,
    gh_token TEXT,
    gh_refresh_token TEXT,
    gh_token_expires_at INTEGER,
    leetcode_username TEXT,
    lc_easy INTEGER NOT NULL DEFAULT 0,
    lc_medium INTEGER NOT NULL DEFAULT 0,
    lc_hard INTEGER NOT NULL DEFAULT 0,
    lc_synced_at INTEGER,
    gh_synced_at INTEGER,
    sync_error TEXT,
    created_at INTEGER NOT NULL
  )`;
}

const SCHEMA = [
  usersTable("users"),
  `CREATE TABLE IF NOT EXISTS squads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    invite_code TEXT UNIQUE NOT NULL,
    goal INTEGER NOT NULL DEFAULT 150,
    verified_only INTEGER NOT NULL DEFAULT 0,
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
  `CREATE TABLE IF NOT EXISTS interviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    company TEXT NOT NULL,
    round TEXT,
    day TEXT NOT NULL,
    hidden INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS interviews_user_day ON interviews (user_id, day)`,
  `CREATE TABLE IF NOT EXISTS squad_lists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    squad_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    created_by INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS squad_list_items (
    list_id INTEGER NOT NULL,
    slug TEXT NOT NULL,
    title TEXT NOT NULL,
    difficulty TEXT,
    position INTEGER NOT NULL,
    PRIMARY KEY (list_id, slug)
  )`,
  // One row per LeetCode problem a member has solved since linking (source
  // 'sync'), resubmitted from before linking ('pre'), or marked by hand
  // ('mark'). Drives target-list progress and the revision queue.
  `CREATE TABLE IF NOT EXISTS solved (
    user_id INTEGER NOT NULL,
    slug TEXT NOT NULL,
    title TEXT NOT NULL,
    difficulty TEXT,
    source TEXT NOT NULL,
    first_at INTEGER NOT NULL,
    last_at INTEGER NOT NULL,
    revisions INTEGER NOT NULL DEFAULT 0,
    next_due INTEGER,
    PRIMARY KEY (user_id, slug)
  )`,
  `CREATE INDEX IF NOT EXISTS solved_due ON solved (user_id, next_due)`,
  // Clicks on (and hides of) the GullyHire offer, so the hand-off can be measured.
  `CREATE TABLE IF NOT EXISTS partner_events (
    user_id INTEGER NOT NULL,
    moment TEXT NOT NULL,
    action TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS partner_events_user ON partner_events (user_id, created_at)`,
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
  "ALTER TABLE squads ADD COLUMN verified_only INTEGER NOT NULL DEFAULT 0",
  // Solves scored before the solved table existed. INSERT OR IGNORE keeps this safe to rerun.
  `INSERT OR IGNORE INTO solved (user_id, slug, title, difficulty, source, first_at, last_at, next_due)
   SELECT user_id, substr(external_id, 4), substr(title, 8), detail, 'sync', created_at, created_at, created_at + 7 * 86400000
   FROM activities WHERE kind = 'lc_solve' AND external_id LIKE 'lc:%'`,
];

/**
 * The first release keyed users on a required github_id. Rebuild that table
 * into the username/password shape, keeping every row and id.
 */
async function migrateUsersToPasswordAccounts(client: Client) {
  const cols = await client.execute("PRAGMA table_info(users)");
  const githubId = cols.rows.find((r) => r.name === "github_id");
  if (!githubId || Number(githubId.notnull) !== 1) return;
  await client.batch(
    [
      "DROP TABLE IF EXISTS users_v2",
      usersTable("users_v2"),
      `INSERT INTO users_v2 (id, login, name, avatar_url, github_login, github_id, gh_token, gh_refresh_token,
         gh_token_expires_at, leetcode_username, lc_easy, lc_medium, lc_hard, lc_synced_at, gh_synced_at, sync_error, created_at)
       SELECT id, login, name, avatar_url,
         CASE WHEN github_id > 0 THEN login END, CASE WHEN github_id > 0 THEN github_id END,
         gh_token, gh_refresh_token, gh_token_expires_at, leetcode_username, lc_easy, lc_medium, lc_hard,
         lc_synced_at, gh_synced_at, sync_error, created_at
       FROM users`,
      "DROP TABLE users",
      "ALTER TABLE users_v2 RENAME TO users",
    ],
    "write",
  );
}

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
        await migrateUsersToPasswordAccounts(client);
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
  login: string;
  name: string | null;
  avatar_url: string | null;
  password_hash: string | null;
  failed_logins: number;
  locked_until: number | null;
  github_login: string | null;
  github_id: number | null;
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
  /** 1 = the race counts only points synced from LeetCode and GitHub. */
  verified_only: number;
  created_by: number;
  created_at: number;
};
