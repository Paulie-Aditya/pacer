import { all, one, type Squad } from "./db";
import { TRACK_IDS, type TrackId } from "./curriculum";
import { dayKey, MS, streak } from "./time";

const marks = (n: number) => Array.from({ length: n }, () => "?").join(",") || "NULL";

export type Standing = {
  id: number;
  login: string;
  name: string | null;
  avatar_url: string | null;
  lc_total: number;
  points: number;
  streak: number;
} & Record<TrackId, number>;

export async function standings(squadId: number, since: number, until = Number.MAX_SAFE_INTEGER): Promise<Standing[]> {
  const perTrack = TRACK_IDS.map(
    (t) => `COALESCE(SUM(CASE WHEN a.track = '${t}' THEN a.points END), 0) AS ${t}`,
  ).join(", ");
  const rows = await all<Omit<Standing, "streak">>(
    `SELECT u.id, u.login, u.name, u.avatar_url,
            u.lc_easy + u.lc_medium + u.lc_hard AS lc_total,
            COALESCE(SUM(a.points), 0) AS points, ${perTrack}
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
