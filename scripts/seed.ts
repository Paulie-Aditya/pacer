// Fills the local database with a demo squad so you can see the app working.
// Run with: npm run seed   (then join with invite code DEMO42, or sign in as
// demo-riya, demo-arjun, demo-meera or demo-kabir with password "demo-password")
import crypto from "node:crypto";
import { all, one, run } from "../lib/db.ts";
import { CHECKLIST, LOG_TYPES, POINTS } from "../lib/curriculum.ts";
import { weekStart } from "../lib/time.ts";

const DAY = 86_400_000;
const people = [
  ["demo-riya", "Riya Sharma", 1.4],
  ["demo-arjun", "Arjun Mehta", 1.0],
  ["demo-meera", "Meera Iyer", 0.7],
  ["demo-kabir", "Kabir Khan", 0.5],
] as const;
const problems = [
  ["two-sum", "Two Sum", "Easy"], ["lru-cache", "LRU Cache", "Medium"], ["merge-k-sorted-lists", "Merge k Sorted Lists", "Hard"],
  ["course-schedule", "Course Schedule", "Medium"], ["trapping-rain-water", "Trapping Rain Water", "Hard"],
  ["valid-parentheses", "Valid Parentheses", "Easy"], ["word-ladder", "Word Ladder", "Hard"], ["coin-change", "Coin Change", "Medium"],
  ["number-of-islands", "Number of Islands", "Medium"], ["min-stack", "Min Stack", "Medium"], ["climbing-stairs", "Climbing Stairs", "Easy"],
] as const;

let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];

const salt = crypto.randomBytes(16);
const demoHash = `scrypt$16384$${salt.toString("base64")}$${crypto
  .scryptSync("demo-password", salt, 64, { N: 16384, r: 8, p: 1 })
  .toString("base64")}`;

const now = Date.now();
const start = weekStart(now) - 14 * DAY;
const ids: number[] = [];
for (const [i, [login, name]] of people.entries()) {
  const row = await one<{ id: number }>(
    `INSERT INTO users (login, name, password_hash, lc_easy, lc_medium, lc_hard, lc_synced_at, gh_synced_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(login) DO UPDATE SET name = excluded.name, password_hash = excluded.password_hash RETURNING id`,
    [login, name, demoHash, 80 + i * 20, 120 - i * 15, 20 - i * 4, now, now, start - DAY],
  );
  ids.push(row!.id);
}

const squad = await one<{ id: number }>(
  `INSERT INTO squads (slug, name, invite_code, goal, created_by, created_at) VALUES ('demo-squad', 'FAANG or bust', 'DEMO42', 150, ?, ?)
   ON CONFLICT(slug) DO UPDATE SET name = excluded.name RETURNING id`,
  [ids[0], start],
);
for (const id of ids) await run("INSERT OR IGNORE INTO squad_members (squad_id, user_id, joined_at) VALUES (?, ?, ?)", [squad!.id, id, start]);

const existing = await one<{ n: number }>(`SELECT COUNT(*) AS n FROM activities WHERE user_id IN (${ids.join(",")})`);
if (!existing?.n) {
  for (const [i, id] of ids.entries()) {
    const pace = people[i][2];
    for (let t = start; t < now; t += DAY / (3 * pace)) {
      const at = Math.floor(t + rand() * DAY * 0.3);
      if (at > now) break;
      const roll = rand();
      if (roll < 0.35) {
        const [slug, title, diff] = pick(problems);
        await run(
          `INSERT OR IGNORE INTO activities (user_id, track, kind, title, detail, link, points, external_id, created_at)
           VALUES (?, 'dsa', 'lc_solve', ?, ?, ?, ?, ?, ?)`,
          [id, `Solved ${title}`, diff, `https://leetcode.com/problems/${slug}/`, POINTS.leetcode[diff], `lc:${slug}`, at],
        );
      } else if (roll < 0.6) {
        const item = pick(CHECKLIST);
        await run("INSERT OR IGNORE INTO checklist_done (user_id, item_id, done_at) VALUES (?, ?, ?)", [id, item.id, at]);
        await run(
          `INSERT OR IGNORE INTO activities (user_id, track, kind, title, detail, points, external_id, created_at)
           VALUES (?, ?, 'check', ?, ?, ?, ?, ?)`,
          [id, item.track, `Checked off ${item.title}`, item.group, item.points, `check:${item.id}`, at],
        );
      } else if (roll < 0.85) {
        const type = pick(LOG_TYPES);
        await run(
          `INSERT INTO activities (user_id, track, kind, title, detail, points, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [id, type.track, `log:${type.id}`, type.label, null, type.points, at],
        );
      } else {
        const n = 1 + Math.floor(rand() * 6);
        await run(
          `INSERT OR IGNORE INTO activities (user_id, track, kind, title, points, external_id, created_at)
           VALUES (?, 'build', 'gh_day', ?, ?, ?, ?)`,
          [id, `Made ${n} contributions on GitHub`, Math.min(n, POINTS.githubDailyCap), `gh:${new Date(at).toISOString().slice(0, 10)}`, at],
        );
      }
    }
  }
}
const count = await all<{ n: number }>(`SELECT COUNT(*) AS n FROM activities WHERE user_id IN (${ids.join(",")})`);
console.log(`Seeded squad "FAANG or bust" (invite code DEMO42) with ${people.length} members and ${count[0].n} activities.`);
