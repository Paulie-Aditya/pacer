import { all, one, type Squad } from "./db";
import { TRACK_IDS, VERIFIED_KINDS, type TrackId } from "./curriculum";
import { dayKey, MS, streak } from "./time";
import { HIDE_DAYS, PARTNER, type Moment } from "./partner";

const marks = (n: number) => Array.from({ length: n }, () => "?").join(",") || "NULL";

export type Standing = {
  id: number;
  login: string;
  name: string | null;
  avatar_url: string | null;
  lc_total: number;
  points: number;
  /** Points synced from LeetCode and GitHub, the part nobody can type in. */
  verified: number;
  streak: number;
} & Record<TrackId, number>;

const VERIFIED_SQL = `a.kind IN (${VERIFIED_KINDS.map((k) => `'${k}'`).join(", ")})`;

/**
 * A squad's leaderboard for a time window. Pass the squad's verified_only flag
 * so a verified race counts only synced points, in the total and per track.
 */
export async function standings(
  squadId: number,
  since: number,
  until = Number.MAX_SAFE_INTEGER,
  verifiedOnly = false,
): Promise<Standing[]> {
  const pts = verifiedOnly ? `CASE WHEN ${VERIFIED_SQL} THEN a.points ELSE 0 END` : "a.points";
  const perTrack = TRACK_IDS.map(
    (t) => `COALESCE(SUM(CASE WHEN a.track = '${t}' THEN ${pts} END), 0) AS ${t}`,
  ).join(", ");
  const rows = await all<Omit<Standing, "streak">>(
    `SELECT u.id, u.login, u.name, u.avatar_url,
            u.lc_easy + u.lc_medium + u.lc_hard AS lc_total,
            COALESCE(SUM(${pts}), 0) AS points,
            COALESCE(SUM(CASE WHEN ${VERIFIED_SQL} THEN a.points ELSE 0 END), 0) AS verified, ${perTrack}
     FROM squad_members m
     JOIN users u ON u.id = m.user_id
     LEFT JOIN activities a ON a.user_id = u.id AND a.created_at >= ? AND a.created_at < ?
     WHERE m.squad_id = ?
     GROUP BY u.id
     ORDER BY points DESC, u.login`,
    [since, until, squadId],
  );
  const streaks = await streaksFor(rows.map((r) => r.id));
  return rows.map((r) => ({ ...r, streak: streaks.get(r.id) ?? 0 }));
}

export async function streaksFor(userIds: number[]) {
  const out = new Map<number, number>();
  if (!userIds.length) return out;
  const rows = await all<{ user_id: number; created_at: number }>(
    `SELECT user_id, created_at FROM activities
     WHERE points > 0 AND created_at >= ? AND user_id IN (${marks(userIds.length)})`,
    [Date.now() - 180 * MS.DAY, ...userIds],
  );
  const days = new Map<number, Set<string>>();
  for (const r of rows) {
    if (!days.has(r.user_id)) days.set(r.user_id, new Set());
    days.get(r.user_id)!.add(dayKey(r.created_at));
  }
  for (const id of userIds) out.set(id, streak(days.get(id) ?? new Set()));
  return out;
}

export type FeedItem = {
  id: number;
  user_id: number;
  login: string;
  name: string | null;
  avatar_url: string | null;
  track: TrackId;
  kind: string;
  title: string;
  detail: string | null;
  link: string | null;
  points: number;
  created_at: number;
  kudos: number;
  mine: number;
};

export async function feed(userIds: number[], viewerId: number | null, limit = 40): Promise<FeedItem[]> {
  if (!userIds.length) return [];
  return all<FeedItem>(
    `SELECT a.id, a.user_id, u.login, u.name, u.avatar_url, a.track, a.kind, a.title, a.detail,
            a.link, a.points, a.created_at,
            (SELECT COUNT(*) FROM kudos k WHERE k.activity_id = a.id) AS kudos,
            EXISTS (SELECT 1 FROM kudos k WHERE k.activity_id = a.id AND k.user_id = ?) AS mine
     FROM activities a JOIN users u ON u.id = a.user_id
     WHERE a.user_id IN (${marks(userIds.length)})
     ORDER BY a.created_at DESC
     LIMIT ?`,
    [viewerId ?? 0, ...userIds, limit],
  );
}

export async function squadBySlug(slug: string) {
  return one<Squad>("SELECT * FROM squads WHERE slug = ?", [slug]);
}

export async function squadMemberIds(squadId: number) {
  return (await all<{ user_id: number }>("SELECT user_id FROM squad_members WHERE squad_id = ?", [squadId])).map(
    (r) => r.user_id,
  );
}

export async function squadsFor(userId: number) {
  return all<Squad & { members: number }>(
    `SELECT s.*, (SELECT COUNT(*) FROM squad_members x WHERE x.squad_id = s.id) AS members
     FROM squads s JOIN squad_members m ON m.squad_id = s.id
     WHERE m.user_id = ? ORDER BY m.joined_at`,
    [userId],
  );
}

export async function pointsSince(userId: number, since: number) {
  const r = await one<{ pts: number }>(
    "SELECT COALESCE(SUM(points), 0) AS pts FROM activities WHERE user_id = ? AND created_at >= ?",
    [userId, since],
  );
  return r?.pts ?? 0;
}

export async function pointsByTrack(userId: number, since = 0) {
  const rows = await all<{ track: TrackId; pts: number }>(
    "SELECT track, SUM(points) AS pts FROM activities WHERE user_id = ? AND created_at >= ? GROUP BY track",
    [userId, since],
  );
  const out = Object.fromEntries(TRACK_IDS.map((t) => [t, 0])) as Record<TrackId, number>;
  for (const r of rows) out[r.track] = r.pts;
  return out;
}

export async function dailyPoints(userId: number, since: number) {
  const rows = await all<{ created_at: number; points: number }>(
    "SELECT created_at, points FROM activities WHERE user_id = ? AND created_at >= ?",
    [userId, since],
  );
  const out = new Map<string, number>();
  for (const r of rows) out.set(dayKey(r.created_at), (out.get(dayKey(r.created_at)) ?? 0) + r.points);
  return out;
}

export async function checklistDone(userId: number) {
  return new Set(
    (await all<{ item_id: string }>("SELECT item_id FROM checklist_done WHERE user_id = ?", [userId])).map(
      (r) => r.item_id,
    ),
  );
}

export type Application = {
  id: number;
  company: string;
  role: string;
  status: string;
  hidden: number;
  link: string | null;
  created_at: number;
  updated_at: number;
};

export async function applicationsFor(userId: number) {
  return all<Application>(
    "SELECT id, company, role, status, hidden, link, created_at, updated_at FROM applications WHERE user_id = ? ORDER BY updated_at DESC",
    [userId],
  );
}

// ---------- Interviews ----------

export type Interview = {
  id: number;
  user_id: number;
  login: string;
  name: string | null;
  avatar_url: string | null;
  company: string;
  round: string | null;
  day: string;
  hidden: number;
  daysLeft: number;
};

/** Days from today (in the app's timezone) to a YYYY-MM-DD day. 0 means today. */
export function daysUntil(day: string, now = Date.now()) {
  return Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${dayKey(now)}T00:00:00Z`)) / MS.DAY);
}

/**
 * Interviews from today on. Hidden companies show as "a company" unless the
 * viewer owns the interview.
 */
export async function upcomingInterviews(userIds: number[], viewerId: number | null, withinDays = 60) {
  if (!userIds.length) return [];
  const today = dayKey(Date.now());
  const rows = await all<Omit<Interview, "daysLeft">>(
    `SELECT i.id, i.user_id, u.login, u.name, u.avatar_url, i.company, i.round, i.day, i.hidden
     FROM interviews i JOIN users u ON u.id = i.user_id
     WHERE i.user_id IN (${marks(userIds.length)}) AND i.day >= ?
     ORDER BY i.day, i.id`,
    [...userIds, today],
  );
  return rows
    .map((r) => ({
      ...r,
      company: r.hidden && r.user_id !== viewerId ? "a company" : r.company,
      daysLeft: daysUntil(r.day),
    }))
    .filter((r) => r.daysLeft <= withinDays);
}

export function interviewWhen(daysLeft: number) {
  return daysLeft === 0 ? "today" : daysLeft === 1 ? "tomorrow" : `in ${daysLeft} days`;
}

// ---------- Target lists ----------

export type ListItem = { slug: string; title: string; difficulty: string | null; position: number };
export type SquadList = { id: number; squad_id: number; name: string; created_by: number; created_at: number; size: number };

export async function listsFor(squadId: number) {
  return all<SquadList>(
    `SELECT l.*, (SELECT COUNT(*) FROM squad_list_items i WHERE i.list_id = l.id) AS size
     FROM squad_lists l WHERE l.squad_id = ? ORDER BY l.created_at`,
    [squadId],
  );
}

export async function listItems(listId: number) {
  return all<ListItem>("SELECT slug, title, difficulty, position FROM squad_list_items WHERE list_id = ? ORDER BY position", [listId]);
}

/** For each list, how many of its problems each member has solved. */
export async function listProgress(listIds: number[], userIds: number[]) {
  const out = new Map<number, Map<number, number>>();
  if (!listIds.length || !userIds.length) return out;
  const rows = await all<{ list_id: number; user_id: number; n: number }>(
    `SELECT i.list_id, s.user_id, COUNT(*) AS n
     FROM squad_list_items i JOIN solved s ON s.slug = i.slug
     WHERE i.list_id IN (${marks(listIds.length)}) AND s.user_id IN (${marks(userIds.length)})
     GROUP BY i.list_id, s.user_id`,
    [...listIds, ...userIds],
  );
  for (const r of rows) {
    if (!out.has(r.list_id)) out.set(r.list_id, new Map());
    out.get(r.list_id)!.set(r.user_id, r.n);
  }
  return out;
}

/** Which members solved which problems on a list. */
export async function listSolvers(listId: number, userIds: number[]) {
  const out = new Map<string, { user_id: number; source: string }[]>();
  if (!userIds.length) return out;
  const rows = await all<{ slug: string; user_id: number; source: string }>(
    `SELECT s.slug, s.user_id, s.source FROM solved s JOIN squad_list_items i ON i.slug = s.slug AND i.list_id = ?
     WHERE s.user_id IN (${marks(userIds.length)}) ORDER BY s.first_at`,
    [listId, ...userIds],
  );
  for (const r of rows) {
    if (!out.has(r.slug)) out.set(r.slug, []);
    out.get(r.slug)!.push({ user_id: r.user_id, source: r.source });
  }
  return out;
}

// ---------- Revision queue ----------

export type SolvedRow = {
  slug: string;
  title: string;
  difficulty: string | null;
  source: string;
  first_at: number;
  last_at: number;
  revisions: number;
  next_due: number | null;
};

export async function revisionQueue(userId: number) {
  return all<SolvedRow>(
    "SELECT * FROM solved WHERE user_id = ? AND next_due IS NOT NULL ORDER BY next_due, slug",
    [userId],
  );
}

export async function revisionStats(userId: number) {
  return (
    (await one<{ solved: number; revised: number; due: number }>(
      `SELECT COUNT(*) AS solved, COALESCE(SUM(revisions), 0) AS revised,
              COALESCE(SUM(CASE WHEN next_due IS NOT NULL AND next_due <= ? THEN 1 END), 0) AS due
       FROM solved WHERE user_id = ?`,
      [Date.now(), userId],
    )) ?? { solved: 0, revised: 0, due: 0 }
  );
}

// ---------- GullyHire hand-off ----------

/**
 * Which offer moment fits this member right now, or null for none: an
 * interview on the calendar, a run of rejections, or applications sent.
 * Hidden for HIDE_DAYS after the member hides it.
 */
export async function partnerMoment(userId: number): Promise<Moment | null> {
  if (!PARTNER) return null;
  const now = Date.now();
  const row = await one<{ hidden: number; interviews: number; rejected: number; applied: number }>(
    `SELECT
       (SELECT COUNT(*) FROM partner_events WHERE user_id = ? AND action = 'hide' AND created_at >= ?) AS hidden,
       (SELECT COUNT(*) FROM interviews WHERE user_id = ? AND day >= ?) AS interviews,
       (SELECT COUNT(*) FROM applications WHERE user_id = ? AND status = 'rejected' AND updated_at >= ?) AS rejected,
       (SELECT COUNT(*) FROM applications WHERE user_id = ? AND status NOT IN ('wishlist')) AS applied`,
    [userId, now - HIDE_DAYS * MS.DAY, userId, dayKey(now), userId, now - 30 * MS.DAY, userId],
  );
  if (!row || row.hidden) return null;
  if (row.interviews) return "interview";
  if (row.rejected >= 2) return "rejected";
  if (row.applied) return "applied";
  return null;
}

/** Squadmates (not the viewer) who opened the offer in the last 30 days. */
export async function partnerSquadClicks(userId: number) {
  const row = await one<{ n: number }>(
    `SELECT COUNT(DISTINCT e.user_id) AS n FROM partner_events e
     WHERE e.action = 'click' AND e.created_at >= ? AND e.user_id <> ?
       AND e.user_id IN (SELECT m2.user_id FROM squad_members m1 JOIN squad_members m2 ON m2.squad_id = m1.squad_id WHERE m1.user_id = ?)`,
    [Date.now() - 30 * MS.DAY, userId, userId],
  );
  return row?.n ?? 0;
}
