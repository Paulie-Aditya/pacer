import crypto from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { one, run, type User } from "./db";

export const SESSION_COOKIE = "ps_session";
const MAX_AGE_S = 60 * 60 * 24 * 30;

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET is not set. Add it to .env.local.");
  return s;
}

function sign(value: string) {
  return crypto.createHmac("sha256", secret()).update(value).digest("base64url");
}

export function makeSessionValue(userId: number) {
  const value = `${userId}.${Date.now() + MAX_AGE_S * 1000}`;
  return `${value}.${sign(value)}`;
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: MAX_AGE_S,
};

function verify(raw: string): number | null {
  const [id, exp, sig] = raw.split(".");
  if (!id || !exp || !sig) return null;
  const expected = Buffer.from(sign(`${id}.${exp}`));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  if (Number(exp) < Date.now()) return null;
  return Number(id);
}

export const getUser = cache(async (): Promise<User | null> => {
  const raw = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  const id = verify(raw);
  if (!id) return null;
  return one<User>("SELECT * FROM users WHERE id = ?", [id]);
});

export async function requireUser(): Promise<User> {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

export function appOrigin(req: { nextUrl: { origin: string } }) {
  return process.env.APP_URL?.replace(/\/$/, "") || req.nextUrl.origin;
}

/** Only allow same-site relative paths as post-login destinations. */
export function safeNext(next: string | null | undefined) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/home";
}

type GitHubProfile = { id: number; login: string; name: string | null; avatar_url: string };

export async function upsertGitHubUser(gh: GitHubProfile, token: string | null) {
  const row = await one<{ id: number }>(
    `INSERT INTO users (github_id, login, name, avatar_url, gh_token, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(github_id) DO UPDATE SET
       login = excluded.login,
       name = excluded.name,
       avatar_url = excluded.avatar_url,
       gh_token = COALESCE(excluded.gh_token, users.gh_token)
     RETURNING id`,
    [gh.id, gh.login, gh.name, gh.avatar_url, token, Date.now()],
  );
  if (!row) throw new Error("Could not save the GitHub account.");
  return row.id;
}

export async function clearGitHubToken(userId: number) {
  await run("UPDATE users SET gh_token = NULL WHERE id = ?", [userId]);
}
