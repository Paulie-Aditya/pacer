import { NextResponse, type NextRequest } from "next/server";
import { makeSessionValue, safeNext, SESSION_COOKIE, sessionCookieOptions, upsertGitHubUser } from "@/lib/session";

/**
 * Local development only: sign in as any public GitHub user without OAuth.
 * Enabled only when ALLOW_DEV_LOGIN=1 and never in production.
 */
export async function POST(req: NextRequest) {
  if (process.env.ALLOW_DEV_LOGIN !== "1" || process.env.NODE_ENV === "production") {
    return new NextResponse("Not found", { status: 404 });
  }
  const fd = await req.formData();
  const login = String(fd.get("login") ?? "").trim();
  const next = safeNext(String(fd.get("next") ?? ""));
  if (!/^[A-Za-z0-9-]{1,39}$/.test(login)) return NextResponse.redirect(new URL("/login?error=dev_login", req.url), 303);
  const gh = await fetch(`https://api.github.com/users/${login}`, { headers: { "User-Agent": "Pacer" } });
  if (!gh.ok) return NextResponse.redirect(new URL("/login?error=dev_login", req.url), 303);
  const userId = await upsertGitHubUser(await gh.json(), null);
  const res = NextResponse.redirect(new URL(next, req.url), 303);
  res.cookies.set(SESSION_COOKIE, makeSessionValue(userId), sessionCookieOptions);
  return res;
}
