import { all, one, run, type User } from "./db";
import { POINTS, REVISION } from "./curriculum";
import { gitHubTokenFor } from "./session";
import { dayKey, dayStart, MS } from "./time";

const UA = "Prepsquad/0.1 (+progress tracker)";

// ---------- LeetCode (public GraphQL, no login needed) ----------

type Difficulty = "Easy" | "Medium" | "Hard";
type RecentAc = { id: string; title: string; titleSlug: string; timestamp: string };

async function leetcode<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch("https://leetcode.com/graphql", {
    method: "POST",
    headers: { "Content-Type": "application/json", Referer: "https://leetcode.com", "User-Agent": UA },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`LeetCode answered ${res.status}. Try again in a few minutes.`);
  const json = (await res.json()) as { data?: T };
  if (!json.data) throw new Error("LeetCode returned no data.");
  return json.data;
}

export async function fetchLeetCodeProfile(username: string) {
  const data = await leetcode<{
    matchedUser: {
      username: string;
      submitStatsGlobal: { acSubmissionNum: { difficulty: string; count: number }[] };
    } | null;
    recentAcSubmissionList: RecentAc[] | null;
  }>(
    `query($username: String!, $limit: Int!) {
      matchedUser(username: $username) {
        username
        submitStatsGlobal { acSubmissionNum { difficulty count } }
      }
      recentAcSubmissionList(username: $username, limit: $limit) { id title titleSlug timestamp }
    }`,
    { username, limit: 20 },
  ).catch((err) => {
    // An unknown username makes LeetCode return errors with null data.
    if (String(err.message).includes("no data")) return { matchedUser: null, recentAcSubmissionList: null };
    throw err;
  });
  if (!data.matchedUser) return null;
  const counts: Record<Difficulty, number> = { Easy: 0, Medium: 0, Hard: 0 };
  for (const row of data.matchedUser.submitStatsGlobal.acSubmissionNum) {
    if (row.difficulty in counts) counts[row.difficulty as Difficulty] = row.count;
  }
  return { username: data.matchedUser.username, counts, recent: data.recentAcSubmissionList ?? [] };
}

async function difficulties(slugs: string[]): Promise<Record<string, Difficulty>> {
  if (!slugs.length) return {};
  const fields = slugs.map((s, i) => `q${i}: question(titleSlug: ${JSON.stringify(s)}) { difficulty }`);
  const data = await leetcode<Record<string, { difficulty: Difficulty } | null>>(`query { ${fields.join(" ")} }`);
  const out: Record<string, Difficulty> = {};
  slugs.forEach((s, i) => {
    const d = data[`q${i}`]?.difficulty;
    if (d) out[s] = d;
  });
  return out;
}

/** Titles and difficulties for problem slugs; unknown slugs are left out. */
export async function lookupProblems(slugs: string[]) {
  const out = new Map<string, { title: string; difficulty: Difficulty }>();
  for (let i = 0; i < slugs.length; i += 50) {
    const chunk = slugs.slice(i, i + 50);
    const fields = chunk.map((s, j) => `q${j}: question(titleSlug: ${JSON.stringify(s)}) { title difficulty }`);
    const data = await leetcode<Record<string, { title: string; difficulty: Difficulty } | null>>(`query { ${fields.join(" ")} }`);
    chunk.forEach((s, j) => {
      const q = data[`q${j}`];
      if (q) out.set(s, q);
    });
  }
  return out;
}

const INSERT_ACTIVITY = `INSERT OR IGNORE INTO activities
  (user_id, track, kind, title, detail, link, points, external_id, created_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;

const marks = (n: number) => Array.from({ length: n }, () => "?").join(",") || "NULL";

async function recordSolve(userId: number, s: RecentAc, difficulty: string | null, source: "sync" | "pre", at: number) {
  await run(
    `INSERT INTO solved (user_id, slug, title, difficulty, source, first_at, last_at, next_due)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, slug) DO UPDATE SET source = excluded.source, difficulty = COALESCE(excluded.difficulty, solved.difficulty),
       last_at = MAX(solved.last_at, excluded.last_at)`,
    [userId, s.titleSlug, s.title, difficulty, source, at, at, at + REVISION.intervals[0] * MS.DAY],
  );
}

export async function syncLeetCode(user: User) {
  if (!user.leetcode_username) return;
  const profile = await fetchLeetCodeProfile(user.leetcode_username);
  if (!profile) throw new Error(`LeetCode user "${user.leetcode_username}" was not found.`);
  const now = Date.now();
  const total = profile.counts.Easy + profile.counts.Medium + profile.counts.Hard;

  if (user.lc_synced_at == null) {
    // First sync sets the baseline: past solves are shown but don't score.
    await run(INSERT_ACTIVITY, [
      user.id, "dsa", "lc_link", `Linked LeetCode with ${total} problems solved`, null,
      `https://leetcode.com/u/${profile.username}/`, 0, `lc-link:${profile.username.toLowerCase()}`, now,
    ]);
  } else {
    // Points are capped by how much the solved counts actually went up, so
    // re-submitting old problems never scores.
    const delta: Record<Difficulty, number> = {
      Easy: Math.max(0, profile.counts.Easy - user.lc_easy),
      Medium: Math.max(0, profile.counts.Medium - user.lc_medium),
      Hard: Math.max(0, profile.counts.Hard - user.lc_hard),
    };
    const bySlug = new Map<string, RecentAc>();
    for (const s of profile.recent) {
      if (Number(s.timestamp) * 1000 < user.lc_synced_at - 10 * 60_000) continue;
      const prev = bySlug.get(s.titleSlug);
      if (!prev || Number(s.timestamp) < Number(prev.timestamp)) bySlug.set(s.titleSlug, s);
    }
    const slugs = [...bySlug.keys()];
    const known = new Map(
      (
        await all<{ slug: string; title: string; difficulty: Difficulty | null; source: string; last_at: number; revisions: number }>(
          `SELECT slug, title, difficulty, source, last_at, revisions FROM solved WHERE user_id = ? AND slug IN (${marks(slugs.length)})`,
          [user.id, ...slugs],
        )
      ).map((r) => [r.slug, r]),
    );
    const scored = new Set(
      (
        await all<{ external_id: string }>(
          `SELECT external_id FROM activities WHERE user_id = ? AND external_id IN (${marks(slugs.length)})`,
          [user.id, ...slugs.map((s) => `lc:${s}`)],
        )
      ).map((r) => r.external_id.slice(3)),
    );
    const onList = new Map(
      (
        await all<{ slug: string; name: string }>(
          `SELECT i.slug, MIN(l.name) AS name FROM squad_list_items i
           JOIN squad_lists l ON l.id = i.list_id
           JOIN squad_members m ON m.squad_id = l.squad_id AND m.user_id = ?
           WHERE i.slug IN (${marks(slugs.length)}) GROUP BY i.slug`,
          [user.id, ...slugs],
        )
      ).map((r) => [r.slug, r.name]),
    );
    const byTime = (a: RecentAc, b: RecentAc) => Number(a.timestamp) - Number(b.timestamp);
    const fresh = [...bySlug.values()].filter((s) => !known.has(s.titleSlug) && !scored.has(s.titleSlug)).sort(byTime);
    const again = [...bySlug.values()].filter((s) => known.has(s.titleSlug)).sort(byTime);
    const diff = await difficulties(fresh.map((s) => s.titleSlug));

    for (const s of fresh) {
      const d = diff[s.titleSlug];
      const at = Math.min(now, Number(s.timestamp) * 1000);
      if (d && delta[d] > 0) {
        delta[d]--;
        const list = onList.get(s.titleSlug);
        await run(INSERT_ACTIVITY, [
          user.id, "dsa", "lc_solve", `Solved ${s.title}`, list ? `${d}, on ${list}` : d,
          `https://leetcode.com/problems/${s.titleSlug}/`,
          POINTS.leetcode[d] + (list ? REVISION.listBonus : 0), `lc:${s.titleSlug}`, at,
        ]);
        await recordSolve(user.id, s, d, "sync", at);
      } else {
        // An accepted submission that didn't raise the solved count: a problem
        // solved before linking. Track it for revision, but it doesn't score now.
        await recordSolve(user.id, s, d ?? null, "pre", at);
      }
    }

    // Re-solving a problem after a gap is a revision.
    let revisedToday =
      (await one<{ n: number }>(
        "SELECT COUNT(*) AS n FROM activities WHERE user_id = ? AND kind = 'lc_revise' AND created_at >= ?",
        [user.id, dayStart(now)],
      ))?.n ?? 0;
    for (const s of again) {
      const prev = known.get(s.titleSlug)!;
      const at = Math.min(now, Number(s.timestamp) * 1000);
      const d = prev.difficulty;
      if (prev.source === "mark" && d && delta[d] > 0 && !scored.has(s.titleSlug)) {
        // Marked as solved earlier, but this is the first accepted solve LeetCode has counted.
        delta[d]--;
        const list = onList.get(s.titleSlug);
        await run(INSERT_ACTIVITY, [
          user.id, "dsa", "lc_solve", `Solved ${s.title}`, list ? `${d}, on ${list}` : d,
          `https://leetcode.com/problems/${s.titleSlug}/`,
          POINTS.leetcode[d] + (list ? REVISION.listBonus : 0), `lc:${s.titleSlug}`, at,
        ]);
        await recordSolve(user.id, s, d, "sync", at);
        continue;
      }
      if (at - prev.last_at < REVISION.minGapDays * MS.DAY) continue;
      if (revisedToday >= REVISION.dailyCap) break;
      const n = prev.revisions + 1;
      const res = await run(INSERT_ACTIVITY, [
        user.id, "dsa", "lc_revise", `Revised ${s.title}`, n === 1 ? "First revision" : `Revision ${n}`,
        `https://leetcode.com/problems/${s.titleSlug}/`, REVISION.points, `lc-rev:${s.titleSlug}:${dayKey(at)}`, at,
      ]);
      if (!res.changes) continue;
      revisedToday++;
      const gap = REVISION.intervals[n];
      await run("UPDATE solved SET last_at = ?, revisions = ?, next_due = ? WHERE user_id = ? AND slug = ?", [
        at, n, gap ? at + gap * MS.DAY : null, user.id, s.titleSlug,
      ]);
    }

    // Solves that fell outside LeetCode's recent list still count.
    const left = delta.Easy + delta.Medium + delta.Hard;
    if (left > 0) {
      const pts = delta.Easy * POINTS.leetcode.Easy + delta.Medium * POINTS.leetcode.Medium + delta.Hard * POINTS.leetcode.Hard;
      const parts = (["Easy", "Medium", "Hard"] as Difficulty[]).filter((d) => delta[d]).map((d) => `${delta[d]} ${d.toLowerCase()}`);
      await run(INSERT_ACTIVITY, [
        user.id, "dsa", "lc_batch", `Solved ${left} more on LeetCode`, parts.join(", "),
        `https://leetcode.com/u/${profile.username}/`, pts, `lc-batch:${now}`, now,
      ]);
    }
  }

  await run(
    "UPDATE users SET lc_easy = ?, lc_medium = ?, lc_hard = ?, lc_synced_at = ? WHERE id = ?",
    [profile.counts.Easy, profile.counts.Medium, profile.counts.Hard, now, user.id],
  );
}

// ---------- GitHub ----------

type DayCount = { count: number; repos: Set<string> };

async function calendarWithToken(token: string, fromMs: number) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "User-Agent": UA, "Content-Type": "application/json" },
    body: JSON.stringify({
      query: `query($from: DateTime!, $to: DateTime!) { viewer { contributionsCollection(from: $from, to: $to) {
        contributionCalendar { weeks { contributionDays { date contributionCount } } } } } }`,
      variables: { from: new Date(fromMs).toISOString(), to: new Date().toISOString() },
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 401) return "unauthorized" as const;
  if (!res.ok) throw new Error(`GitHub answered ${res.status}.`);
  const json = await res.json();
  const weeks = json?.data?.viewer?.contributionsCollection?.contributionCalendar?.weeks ?? [];
  const out = new Map<string, DayCount>();
  for (const w of weeks)
    for (const d of w.contributionDays) out.set(d.date, { count: d.contributionCount, repos: new Set() });
  return out;
}

async function publicEvents(login: string) {
  const res = await fetch(`https://api.github.com/users/${encodeURIComponent(login)}/events/public?per_page=100`, {
    headers: { "User-Agent": UA, Accept: "application/vnd.github+json" },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}.`);
  const events = (await res.json()) as { type: string; created_at: string; repo: { name: string }; payload: { action?: string; ref_type?: string } }[];
  const out = new Map<string, DayCount>();
  for (const e of events) {
    const counts =
      e.type === "PushEvent" ||
      (e.type === "PullRequestEvent" && e.payload.action === "opened") ||
      (e.type === "IssuesEvent" && e.payload.action === "opened") ||
      (e.type === "CreateEvent" && e.payload.ref_type === "repository");
    if (!counts) continue;
    const day = dayKey(Date.parse(e.created_at));
    const entry = out.get(day) ?? { count: 0, repos: new Set<string>() };
    entry.count++;
    entry.repos.add(e.repo.name);
    out.set(day, entry);
  }
  return out;
}

export async function syncGitHub(user: User) {
  const now = Date.now();
  const from = Math.max(user.created_at - 7 * MS.DAY, (user.gh_synced_at ?? 0) - 2 * MS.DAY);
  let days: Map<string, DayCount> | null = null;
  let token = await gitHubTokenFor(user);
  if (token) {
    let cal = await calendarWithToken(token, from);
    if (cal === "unauthorized") {
      token = await gitHubTokenFor(user, true);
      cal = token ? await calendarWithToken(token, from) : "unauthorized";
    }
    if (cal !== "unauthorized") days = cal;
  }
  if (!days && !user.github_login) {
    // Nothing to sync, but record the attempt so this user isn't picked as stale on every page view.
    await run("UPDATE users SET gh_synced_at = ? WHERE id = ?", [now, user.id]);
    return;
  }
  if (!days) days = await publicEvents(user.github_login!);

  const fromKey = dayKey(from);
  const today = dayKey(now);
  for (const [day, { count, repos }] of days) {
    if (day < fromKey || day > today || count <= 0) continue;
    const points = Math.min(count * POINTS.githubPerContribution, POINTS.githubDailyCap);
    const createdAt = day === today ? now : Date.parse(`${day}T00:00:00Z`) - MS.OFFSET + 20 * 3_600_000;
    await run(
      `INSERT INTO activities (user_id, track, kind, title, detail, link, points, external_id, created_at)
       VALUES (?, 'build', 'gh_day', ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, external_id) DO UPDATE SET
         points = excluded.points,
         detail = COALESCE(excluded.detail, activities.detail),
         created_at = CASE WHEN activities.title <> excluded.title THEN excluded.created_at ELSE activities.created_at END,
         title = excluded.title`,
      [
        user.id,
        `Made ${count} contribution${count === 1 ? "" : "s"} on GitHub`,
        repos.size ? [...repos].slice(0, 3).join(", ") : null,
        user.github_login ? `https://github.com/${user.github_login}` : null,
        points,
        `gh:${day}`,
        createdAt,
      ],
    );
  }
  await run("UPDATE users SET gh_synced_at = ? WHERE id = ?", [now, user.id]);
}

// ---------- Orchestration ----------

const inFlight = new Set<number>();

export async function syncUser(userId: number) {
  if (inFlight.has(userId)) return;
  inFlight.add(userId);
  try {
    const user = await one<User>("SELECT * FROM users WHERE id = ?", [userId]);
    if (!user) return;
    const errors: string[] = [];
    await syncLeetCode(user).catch((e) => errors.push(e.message));
    await syncGitHub(user).catch((e) => errors.push(e.message));
    await run("UPDATE users SET sync_error = ? WHERE id = ?", [errors.join(" ") || null, userId]);
  } finally {
    inFlight.delete(userId);
  }
}

/** Sync users whose data is older than maxAgeMs, oldest first. */
export async function syncStale(userIds: number[] | null, maxAgeMs: number, limit = 25) {
  const cutoff = Date.now() - maxAgeMs;
  const filter = userIds ? `AND id IN (${userIds.map(() => "?").join(",") || "NULL"})` : "";
  const stale = await all<{ id: number }>(
    `SELECT id FROM users WHERE COALESCE(gh_synced_at, 0) < ? ${filter}
     ORDER BY COALESCE(gh_synced_at, 0) LIMIT ?`,
    [cutoff, ...(userIds ?? []), limit],
  );
  for (const { id } of stale) await syncUser(id);
  return stale.length;
}
