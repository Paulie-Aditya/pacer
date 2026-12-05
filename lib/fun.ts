import { all, one } from "./db";
import { CHECKLIST_BY_ID, LOG_TYPES, POINTS } from "./curriculum";
import type { Standing } from "./queries";


// ---------- Levels: each level needs 50 more points than the last ----------

export function levelFor(total: number) {
  let level = 1;
  let floor = 0;
  let step = 50;
  while (total >= floor + step) {
    floor += step;
    level++;
    step += 50;
  }
  return { level, into: total - floor, span: step, toNext: floor + step - total };
}

// ---------- Badges, computed from what you've done ----------

export type Badge = { id: string; name: string; how: string; have: number; need: number; earned: boolean };

export async function badgesFor(userId: number, streakNow: number): Promise<Badge[]> {
  const kinds = await all<{ kind: string; detail: string | null; n: number }>(
    `SELECT kind, CASE WHEN kind = 'lc_solve' THEN substr(detail, 1, instr(detail || ',', ',') - 1) END AS detail, COUNT(*) AS n
     FROM activities WHERE user_id = ? GROUP BY 1, 2`,
    [userId],
  );
  const count = (kind: string, detail?: string) =>
    kinds.filter((k) => k.kind === kind && (detail === undefined || k.detail === detail)).reduce((s, k) => s + k.n, 0);
  const checks = await all<{ item_id: string }>("SELECT item_id FROM checklist_done WHERE user_id = ?", [userId]);
  const doneIn = (group: string) =>
    checks.filter((c) => CHECKLIST_BY_ID.get(c.item_id)?.group === group).length;
  const doneTrack = (track: string) => checks.filter((c) => CHECKLIST_BY_ID.get(c.item_id)?.track === track).length;
  const onTarget =
    (await one<{ n: number }>(
      "SELECT COUNT(*) AS n FROM activities WHERE user_id = ? AND kind = 'lc_solve' AND detail LIKE '%, on %'",
      [userId],
    ))?.n ?? 0;
  const totals = await one<{ pts: number; kudos: number }>(
    `SELECT COALESCE((SELECT SUM(points) FROM activities WHERE user_id = ?), 0) AS pts,
            (SELECT COUNT(*) FROM kudos k JOIN activities a ON a.id = k.activity_id WHERE a.user_id = ?) AS kudos`,
    [userId, userId],
  );

  const defs: [string, string, string, number, number][] = [
    ["first-lap", "First lap", "Score your first points", totals?.pts ? 1 : 0, 1],
    ["on-fire", "On fire", "Keep a 7-day streak", streakNow, 7],
    ["iron-lungs", "Iron lungs", "Keep a 30-day streak", streakNow, 30],
    ["hard-hitter", "Hard hitter", "Solve 10 hard LeetCode problems", count("lc_solve", "Hard"), 10],
    ["centurion", "Centurion", "Solve 100 problems after linking LeetCode", count("lc_solve"), 100],
    ["architect", "Architect", "Check off 5 system design problems", doneIn("Design problems"), 5],
    ["machine-coder", "Machine coder", "Check off 5 machine coding problems", doneIn("Machine coding problems"), 5],
    ["fundamentals", "Fundamentals", "Check off 20 Core CS topics", doneTrack("cs"), 20],
    ["elephant", "Elephant", "Revise 20 problems on LeetCode", count("lc_revise"), 20],
    ["on-target", "On target", "Solve 25 problems from your squad's lists", onTarget, 25],
    ["mock-star", "Mock star", "Do 5 mock interviews as the candidate", count("log:mock_candidate"), 5],
    ["pay-it-forward", "Pay it forward", "Interview 3 friends in mocks", count("log:mock_interviewer"), 3],
    ["shotgun", "Shotgun", "Apply to 20 jobs", count("job:applied"), 20],
    ["thick-skin", "Thick skin", "Close out 5 rejections and keep going", count("job:rejected"), 5],
    ["final-boss", "Final boss", "Reach interviews at 3 companies", count("job:interview"), 3],
    ["offer-in-hand", "Offer in hand", "Get an offer", count("job:offer"), 1],
    ["crowd-favourite", "Crowd favourite", "Receive 25 kudos", totals?.kudos ?? 0, 25],
  ];
  return defs.map(([id, name, how, have, need]) => ({ id, name, how, have: Math.min(have, need), need, earned: have >= need }));
}

/** The unearned badge you're closest to finishing. */
export function nextBadge(badges: Badge[]) {
  return badges
    .filter((b) => !b.earned)
    .sort((a, b) => b.have / b.need - a.have / a.need)[0];
}

// ---------- Rival nudge: who's just ahead and what would pass them ----------

const MOVES = [
  { pts: 10, one: "a system design problem", many: "system design problems" },
  { pts: LOG_TYPES.find((t) => t.id === "mock_candidate")!.points, one: "a mock interview", many: "mock interviews" },
  { pts: LOG_TYPES.find((t) => t.id === "lld_code")!.points, one: "an LLD problem", many: "LLD problems" },
  { pts: POINTS.leetcode.Medium, one: "a medium", many: "mediums" },
  { pts: POINTS.leetcode.Easy, one: "an easy", many: "easies" },
];
const WORDS = ["", "one", "two", "three", "four", "five", "six"];

/** The smallest single move that covers the gap, or a short combo of moves (biggest first). */
export function movesFor(gap: number) {
  const single = [...MOVES].reverse().find((m) => m.pts >= gap);
  if (single) return single.one;
  const counts = new Map<(typeof MOVES)[number], number>();
  let left = gap;
  for (const m of MOVES) {
    if (counts.size === 2) break;
    const n = Math.floor(left / m.pts);
    if (n > 0) {
      counts.set(m, n);
      left -= n * m.pts;
    }
  }
  if (left > 0) {
    const finisher = [...MOVES].reverse().find((m) => m.pts >= left)!;
    counts.set(finisher, (counts.get(finisher) ?? 0) + 1);
  }
  const parts = [...counts]
    .sort(([a], [b]) => b.pts - a.pts)
    .map(([m, n]) => (n === 1 ? m.one : `${WORDS[n] ?? n} ${m.many}`));
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
}

export function rivalNudge(rows: Standing[], meId: number) {
  const i = rows.findIndex((r) => r.id === meId);
  if (i < 0) return null;
  const me = rows[i];
  if (i === 0) {
    const second = rows[1];
    return second
      ? { kind: "lead" as const, gap: me.points - second.points, rival: second }
      : { kind: "solo" as const, gap: 0, rival: null };
  }
  const rival = rows[i - 1];
  const gap = rival.points - me.points + 1;
  return { kind: "chase" as const, gap, rival, move: movesFor(gap) };
}
