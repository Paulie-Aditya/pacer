"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { one, run, type Squad } from "@/lib/db";
import { hashPassword, requireUser, safeNext, startSession, verifyPassword } from "@/lib/session";
import {
  CHECKLIST_BY_ID,
  JOB_STATUS_BY_ID,
  LOG_TYPES_BY_ID,
  POINTS,
  REVISION,
} from "@/lib/curriculum";
import { dayKey, dayStart, formatDay, MS } from "@/lib/time";
import { fetchLeetCodeProfile, lookupProblems, syncUser } from "@/lib/sync";
import { STARTER_LISTS } from "@/lib/starter-lists";
import { MOMENTS, type Moment } from "@/lib/partner";

export type FormState = { error?: string; ok?: string } | null;

const str = (fd: FormData, key: string, max = 200) => String(fd.get(key) ?? "").trim().slice(0, max);

function cleanLink(raw: string) {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function refresh() {
  revalidatePath("/", "layout");
}

// ---------- Accounts ----------

const USERNAME = /^[A-Za-z0-9_-]{3,24}$/;
const RESERVED = new Set(["admin", "api", "login", "signup", "settings", "home", "squads", "jobs", "tracks", "pacer"]);

export async function signUp(_: FormState, fd: FormData): Promise<FormState> {
  const login = str(fd, "username", 40);
  const name = str(fd, "name", 60);
  const password = String(fd.get("password") ?? "");
  if (!USERNAME.test(login)) return { error: "Usernames are 3 to 24 letters, numbers, dashes or underscores." };
  if (RESERVED.has(login.toLowerCase())) return { error: "That username is taken." };
  if (password.length < 8) return { error: "Use a password of at least 8 characters." };
  if (password.length > 200) return { error: "That password is too long." };
  const taken = await one("SELECT 1 FROM users WHERE login = ? COLLATE NOCASE", [login]);
  if (taken) return { error: "That username is taken." };
  const { id } = await run(
    "INSERT INTO users (login, name, password_hash, created_at) VALUES (?, ?, ?, ?)",
    [login, name || null, hashPassword(password), Date.now()],
  );
  await startSession(id!);
  const next = str(fd, "next", 300);
  redirect(next ? safeNext(next) : "/settings?welcome=1");
}

const LOCK_AFTER = 10;
const LOCK_MS = 15 * 60_000;

export async function signIn(_: FormState, fd: FormData): Promise<FormState> {
  const login = str(fd, "username", 40);
  const password = String(fd.get("password") ?? "");
  const user = await one<{ id: number; password_hash: string | null; failed_logins: number; locked_until: number | null }>(
    "SELECT id, password_hash, failed_logins, locked_until FROM users WHERE login = ? COLLATE NOCASE",
    [login],
  );
  if (user?.locked_until && user.locked_until > Date.now()) {
    return { error: "Too many wrong passwords. Try again in 15 minutes." };
  }
  if (!user || !verifyPassword(password, user.password_hash)) {
    if (user) {
      const fails = user.failed_logins + 1;
      await run("UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?", [
        fails >= LOCK_AFTER ? 0 : fails, fails >= LOCK_AFTER ? Date.now() + LOCK_MS : null, user.id,
      ]);
    }
    return { error: "That username and password don't match." };
  }
  await run("UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?", [user.id]);
  await startSession(user.id);
  redirect(safeNext(str(fd, "next", 300)));
}

export async function linkGitHub(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const username = str(fd, "username", 80).replace(/^.*github\.com\//i, "").replace(/[/?#].*$/, "");
  if (!username) {
    await run("UPDATE users SET github_login = NULL WHERE id = ?", [user.id]);
    refresh();
    return { ok: "Unlinked GitHub." };
  }
  if (!/^[A-Za-z0-9-]{1,39}$/.test(username)) return { error: "That doesn't look like a GitHub username." };
  const res = await fetch(`https://api.github.com/users/${username}`, {
    headers: { "User-Agent": "Pacer", Accept: "application/vnd.github+json" },
    cache: "no-store",
  });
  if (res.status === 404) return { error: `GitHub has no user called "${username}".` };
  if (!res.ok) return { error: "GitHub didn't answer. Try again in a minute." };
  const gh = (await res.json()) as { login: string; avatar_url: string };
  await run(
    "UPDATE users SET github_login = ?, avatar_url = COALESCE(avatar_url, ?), gh_synced_at = NULL WHERE id = ?",
    [gh.login, gh.avatar_url, user.id],
  );
  await syncUser(user.id);
  refresh();
  return { ok: `Linked ${gh.login}. Public contributions from the last week now count.` };
}

// ---------- Activity log ----------

export async function logActivity(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const type = LOG_TYPES_BY_ID.get(str(fd, "type"));
  if (!type) return { error: "Pick what you did." };
  const title = str(fd, "title", 140);
  if (!title) return { error: "Add a short title, like the system you designed or the company you mocked for." };
  const rawLink = str(fd, "link", 500);
  const link = cleanLink(rawLink);
  if (rawLink && !link) return { error: "The link must start with http:// or https://." };

  const today = await one<{ pts: number }>(
    `SELECT COALESCE(SUM(points), 0) AS pts FROM activities
     WHERE user_id = ? AND kind LIKE 'log:%' AND created_at >= ?`,
    [user.id, dayStart()],
  );
  const room = Math.max(0, POINTS.manualDailyCap - (today?.pts ?? 0));
  const points = Math.min(type.points, room);

  await run(
    `INSERT INTO activities (user_id, track, kind, title, detail, link, points, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [user.id, type.track, `log:${type.id}`, title, type.label, link, points, Date.now()],
  );
  refresh();
  return points < type.points
    ? { ok: `Logged. You've hit today's ${POINTS.manualDailyCap}-point cap for logged work, so this one scored ${points}.` }
    : { ok: `Logged, +${points}.` };
}

export async function deleteActivity(fd: FormData) {
  const user = await requireUser();
  const id = Number(fd.get("id"));
  await run("DELETE FROM activities WHERE id = ? AND user_id = ? AND kind LIKE 'log:%'", [id, user.id]);
  await run("DELETE FROM kudos WHERE activity_id = ? AND NOT EXISTS (SELECT 1 FROM activities WHERE id = ?)", [id, id]);
  refresh();
}

// ---------- Checklists ----------

export async function toggleChecklist(fd: FormData) {
  const user = await requireUser();
  const item = CHECKLIST_BY_ID.get(str(fd, "item"));
  if (!item) return;
  const done = await one("SELECT 1 FROM checklist_done WHERE user_id = ? AND item_id = ?", [user.id, item.id]);
  if (done) {
    await run("DELETE FROM checklist_done WHERE user_id = ? AND item_id = ?", [user.id, item.id]);
    await run("DELETE FROM activities WHERE user_id = ? AND external_id = ?", [user.id, `check:${item.id}`]);
  } else {
    const now = Date.now();
    await run("INSERT OR IGNORE INTO checklist_done (user_id, item_id, done_at) VALUES (?, ?, ?)", [user.id, item.id, now]);
    await run(
      `INSERT OR IGNORE INTO activities (user_id, track, kind, title, detail, points, external_id, created_at)
       VALUES (?, ?, 'check', ?, ?, ?, ?, ?)`,
      [user.id, item.track, `Checked off ${item.title}`, item.group, item.points, `check:${item.id}`, now],
    );
  }
  refresh();
}

// ---------- Job applications ----------

async function awardStatus(userId: number, app: { id: number; company: string; role: string; hidden: number }, status: string) {
  const s = JOB_STATUS_BY_ID.get(status);
  if (!s || s.points === 0) return;
  const who = app.hidden ? "a company" : app.company;
  await run(
    `INSERT OR IGNORE INTO activities (user_id, track, kind, title, detail, points, external_id, created_at)
     VALUES (?, 'jobs', ?, ?, ?, ?, ?, ?)`,
    [userId, `job:${status}`, `${s.verb} ${who}`, app.hidden ? null : app.role, s.points, `app:${app.id}:${status}`, Date.now()],
  );
}

export async function addApplication(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const company = str(fd, "company", 80);
  const role = str(fd, "role", 80);
  const status = str(fd, "status");
  if (!company || !role) return { error: "Add both the company and the role." };
  if (!JOB_STATUS_BY_ID.has(status)) return { error: "Pick a status." };
  const rawLink = str(fd, "link", 500);
  const link = cleanLink(rawLink);
  if (rawLink && !link) return { error: "The link must start with http:// or https://." };
  const hidden = fd.get("hidden") ? 1 : 0;
  const now = Date.now();
  const { id } = await run(
    `INSERT INTO applications (user_id, company, role, status, hidden, link, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [user.id, company, role, status, hidden, link, now, now],
  );
  if (id) await awardStatus(user.id, { id, company, role, hidden }, status);
  refresh();
  return { ok: `Added ${company}.` };
}

export async function setApplicationStatus(fd: FormData) {
  const user = await requireUser();
  const id = Number(fd.get("id"));
  const status = str(fd, "status");
  if (!JOB_STATUS_BY_ID.has(status)) return;
  const app = await one<{ id: number; company: string; role: string; hidden: number }>(
    "SELECT id, company, role, hidden FROM applications WHERE id = ? AND user_id = ?",
    [id, user.id],
  );
  if (!app) return;
  await run("UPDATE applications SET status = ?, updated_at = ? WHERE id = ?", [status, Date.now(), id]);
  // Reaching a later stage also counts the earlier ones you skipped logging.
  if (status !== "rejected" && status !== "wishlist") {
    for (const s of ["applied", "oa", "interview", "offer"]) {
      if (s === "oa" && status !== "oa") continue;
      await awardStatus(user.id, app, s);
      if (s === status) break;
    }
  } else {
    await awardStatus(user.id, app, status);
  }
  refresh();
}

export async function deleteApplication(fd: FormData) {
  const user = await requireUser();
  const id = Number(fd.get("id"));
  const res = await run("DELETE FROM applications WHERE id = ? AND user_id = ?", [id, user.id]);
  if (res.changes) await run("DELETE FROM activities WHERE user_id = ? AND external_id LIKE ?", [user.id, `app:${id}:%`]);
  refresh();
}

// ---------- Squads ----------

const code = (n: number) => crypto.randomBytes(n).toString("base64url").replace(/[-_]/g, "x").slice(0, n).toUpperCase();

export async function createSquad(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const name = str(fd, "name", 60);
  if (name.length < 2) return { error: "Give your squad a name." };
  const goal = Math.min(1000, Math.max(20, Number(fd.get("goal")) || 150));
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 30) || "squad";
  const slug = `${base}-${crypto.randomBytes(2).toString("hex")}`;
  const now = Date.now();
  const { id } = await run(
    "INSERT INTO squads (slug, name, invite_code, goal, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    [slug, name, code(6), goal, user.id, now],
  );
  await run("INSERT INTO squad_members (squad_id, user_id, joined_at) VALUES (?, ?, ?)", [id, user.id, now]);
  refresh();
  redirect(`/s/${slug}`);
}

export async function joinSquad(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const invite = str(fd, "code", 20).toUpperCase();
  const squad = await one<Squad>("SELECT * FROM squads WHERE invite_code = ?", [invite]);
  if (!squad) return { error: "No squad has that invite code. Check it with whoever sent it." };
  await run("INSERT OR IGNORE INTO squad_members (squad_id, user_id, joined_at) VALUES (?, ?, ?)", [squad.id, user.id, Date.now()]);
  refresh();
  redirect(`/s/${squad.slug}`);
}

export async function leaveSquad(fd: FormData) {
  const user = await requireUser();
  await run("DELETE FROM squad_members WHERE squad_id = ? AND user_id = ?", [Number(fd.get("squad")), user.id]);
  refresh();
  redirect("/squads");
}

export async function setSquadGoal(fd: FormData) {
  const user = await requireUser();
  const goal = Math.min(1000, Math.max(20, Number(fd.get("goal")) || 150));
  await run("UPDATE squads SET goal = ? WHERE id = ? AND created_by = ?", [goal, Number(fd.get("squad")), user.id]);
  refresh();
}

export async function setSquadVerified(fd: FormData) {
  const user = await requireUser();
  const on = fd.get("on") === "1" ? 1 : 0;
  await run("UPDATE squads SET verified_only = ? WHERE id = ? AND created_by = ?", [on, Number(fd.get("squad")), user.id]);
  refresh();
}

// ---------- GullyHire offer ----------

export async function hidePartner(fd: FormData) {
  const user = await requireUser();
  const moment = str(fd, "moment");
  if (!MOMENTS.includes(moment as Moment)) return;
  await run("INSERT INTO partner_events (user_id, moment, action, created_at) VALUES (?, ?, 'hide', ?)", [
    user.id,
    moment,
    Date.now(),
  ]);
  refresh();
}

// ---------- Kudos ----------

export async function toggleKudos(fd: FormData) {
  const user = await requireUser();
  const id = Number(fd.get("id"));
  const removed = await run("DELETE FROM kudos WHERE activity_id = ? AND user_id = ?", [id, user.id]);
  if (!removed.changes) {
    await run(
      `INSERT OR IGNORE INTO kudos (activity_id, user_id, created_at)
       SELECT id, ?, ? FROM activities WHERE id = ? AND user_id <> ?`,
      [user.id, Date.now(), id, user.id],
    );
  }
  refresh();
}

// ---------- Accounts ----------

export async function linkLeetCode(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const username = str(fd, "username", 40).replace(/^.*leetcode\.com\/(u\/)?/i, "").replace(/\/.*$/, "");
  if (!username) {
    await run("UPDATE users SET leetcode_username = NULL, lc_synced_at = NULL WHERE id = ?", [user.id]);
    refresh();
    return { ok: "Unlinked LeetCode." };
  }
  if (!/^[A-Za-z0-9_-]+$/.test(username)) return { error: "That doesn't look like a LeetCode username." };
  let profile;
  try {
    profile = await fetchLeetCodeProfile(username);
  } catch (e) {
    return { error: (e as Error).message };
  }
  if (!profile) return { error: `LeetCode has no user called "${username}".` };
  if (profile.username.toLowerCase() !== (user.leetcode_username ?? "").toLowerCase()) {
    // New account: reset the baseline so only solves from now on score.
    await run(
      "UPDATE users SET leetcode_username = ?, lc_synced_at = NULL, lc_easy = 0, lc_medium = 0, lc_hard = 0 WHERE id = ?",
      [profile.username, user.id],
    );
  }
  await syncUser(user.id);
  refresh();
  const total = profile.counts.Easy + profile.counts.Medium + profile.counts.Hard;
  return { ok: `Linked ${profile.username} with ${total} solved. New solves score from here on.` };
}

export async function syncNow() {
  const user = await requireUser();
  await syncUser(user.id);
  refresh();
}

// ---------- Interviews ----------

export async function addInterview(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const company = str(fd, "company", 80);
  const round = str(fd, "round", 60);
  const day = str(fd, "day", 10);
  if (!company) return { error: "Add the company." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day))) return { error: "Pick the interview date." };
  const today = dayKey(Date.now());
  if (day < today) return { error: "That date has passed. Add upcoming interviews only." };
  if (day > dayKey(Date.now() + 365 * MS.DAY)) return { error: "Pick a date within the next year." };
  const hidden = fd.get("hidden") ? 1 : 0;
  const now = Date.now();
  const { id } = await run(
    "INSERT INTO interviews (user_id, company, round, day, hidden, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    [user.id, company, round || null, day, hidden, now],
  );
  const when = formatDay(Date.parse(`${day}T00:00:00Z`) - MS.OFFSET);
  await run(
    `INSERT OR IGNORE INTO activities (user_id, track, kind, title, detail, points, external_id, created_at)
     VALUES (?, 'jobs', 'interview', ?, ?, 0, ?, ?)`,
    [user.id, `Has an interview with ${hidden ? "a company" : company} on ${when}`, round || null, `iv:${id}`, now],
  );
  refresh();
  return { ok: `Added. Your squad can see the countdown.` };
}

export async function deleteInterview(fd: FormData) {
  const user = await requireUser();
  const id = Number(fd.get("id"));
  const res = await run("DELETE FROM interviews WHERE id = ? AND user_id = ?", [id, user.id]);
  if (res.changes) {
    await run(
      "DELETE FROM kudos WHERE activity_id IN (SELECT id FROM activities WHERE user_id = ? AND external_id = ?)",
      [user.id, `iv:${id}`],
    );
    await run("DELETE FROM activities WHERE user_id = ? AND external_id = ?", [user.id, `iv:${id}`]);
  }
  refresh();
}

// ---------- Squad target lists ----------

const MAX_LIST = 300;

async function memberSquad(userId: number, squadId: number) {
  return one<Squad>(
    "SELECT s.* FROM squads s JOIN squad_members m ON m.squad_id = s.id AND m.user_id = ? WHERE s.id = ?",
    [userId, squadId],
  );
}

/** Pull LeetCode problem slugs out of pasted links, slugs or a CSV export. */
function parseSlugs(text: string) {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const m of text.matchAll(/leetcode\.(?:com|cn)\/problems\/([a-z0-9-]+)/gi)) add(m[1]);
  if (!out.length) for (const tok of text.split(/[\s,;]+/)) if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(tok) && /[a-z]/i.test(tok)) add(tok);
  function add(slug: string) {
    const s = slug.toLowerCase();
    if (!seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  return out;
}

async function insertList(squadId: number, userId: number, name: string, items: [string, string, string | null][]) {
  const { id } = await run("INSERT INTO squad_lists (squad_id, name, created_by, created_at) VALUES (?, ?, ?, ?)", [
    squadId, name, userId, Date.now(),
  ]);
  let pos = 0;
  for (const [slug, title, difficulty] of items) {
    await run(
      "INSERT OR IGNORE INTO squad_list_items (list_id, slug, title, difficulty, position) VALUES (?, ?, ?, ?, ?)",
      [id, slug, title, difficulty, pos++],
    );
  }
  return id!;
}

export async function createList(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const squad = await memberSquad(user.id, Number(fd.get("squad")));
  if (!squad) return { error: "Only squad members can add lists." };
  const name = str(fd, "name", 60);
  if (!name) return { error: "Name the list, like \"Amazon, last 90 days\"." };
  const slugs = parseSlugs(String(fd.get("problems") ?? "").slice(0, 60_000));
  if (!slugs.length) return { error: "Paste LeetCode problem links, one per line." };
  if (slugs.length > MAX_LIST) return { error: `Lists can hold up to ${MAX_LIST} problems. This one has ${slugs.length}.` };
  let found;
  try {
    found = await lookupProblems(slugs);
  } catch (e) {
    return { error: (e as Error).message };
  }
  const items = slugs.filter((s) => found.has(s)).map((s) => [s, found.get(s)!.title, found.get(s)!.difficulty] as [string, string, string]);
  if (!items.length) return { error: "None of those are LeetCode problems Pacer could find." };
  const id = await insertList(squad.id, user.id, name, items);
  refresh();
  redirect(`/s/${squad.slug}/lists/${id}`);
}

export async function addStarterList(fd: FormData) {
  const user = await requireUser();
  const squad = await memberSquad(user.id, Number(fd.get("squad")));
  const starter = STARTER_LISTS.find((l) => l.id === str(fd, "starter"));
  if (!squad || !starter) return;
  const exists = await one<{ id: number }>("SELECT id FROM squad_lists WHERE squad_id = ? AND name = ?", [squad.id, starter.name]);
  const id = exists?.id ?? (await insertList(squad.id, user.id, starter.name, starter.items));
  refresh();
  redirect(`/s/${squad.slug}/lists/${id}`);
}

export async function deleteList(fd: FormData) {
  const user = await requireUser();
  const id = Number(fd.get("id"));
  const list = await one<{ id: number; squad_id: number; created_by: number; squad_owner: number; slug: string }>(
    `SELECT l.id, l.squad_id, l.created_by, s.created_by AS squad_owner, s.slug
     FROM squad_lists l JOIN squads s ON s.id = l.squad_id WHERE l.id = ?`,
    [id],
  );
  if (!list || (list.created_by !== user.id && list.squad_owner !== user.id)) return;
  await run("DELETE FROM squad_list_items WHERE list_id = ?", [id]);
  await run("DELETE FROM squad_lists WHERE id = ?", [id]);
  refresh();
  redirect(`/s/${list.slug}`);
}

/** "I solved this before linking LeetCode": counts toward lists, scores nothing. */
export async function toggleMarkSolved(fd: FormData) {
  const user = await requireUser();
  const slug = str(fd, "slug", 120);
  const item = await one<{ title: string; difficulty: string | null }>(
    "SELECT title, difficulty FROM squad_list_items WHERE slug = ? LIMIT 1",
    [slug],
  );
  if (!item) return;
  const removed = await run("DELETE FROM solved WHERE user_id = ? AND slug = ? AND source = 'mark'", [user.id, slug]);
  if (!removed.changes) {
    const now = Date.now();
    await run(
      `INSERT OR IGNORE INTO solved (user_id, slug, title, difficulty, source, first_at, last_at, next_due)
       VALUES (?, ?, ?, ?, 'mark', ?, ?, ?)`,
      [user.id, slug, item.title, item.difficulty, now, now - REVISION.minGapDays * MS.DAY, now],
    );
  }
  refresh();
}

// ---------- Revision queue ----------

export async function setRevision(fd: FormData) {
  const user = await requireUser();
  const slug = str(fd, "slug", 120);
  const when = str(fd, "when", 10);
  const now = Date.now();
  const due = when === "now" ? now : when === "later" ? now + 3 * MS.DAY : null;
  await run("UPDATE solved SET next_due = ? WHERE user_id = ? AND slug = ?", [due, user.id, slug]);
  refresh();
}
