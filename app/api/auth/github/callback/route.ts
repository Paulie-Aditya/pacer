import { after, NextResponse, type NextRequest } from "next/server";
import { appOrigin, githubLoginEnabled, makeSessionValue, parseGitHubTokens, safeNext, SESSION_COOKIE, sessionCookieOptions, upsertGitHubUser } from "@/lib/session";
import { syncUser } from "@/lib/sync";

const fail = (req: NextRequest, code: string) => NextResponse.redirect(new URL(`/login?error=${code}`, req.url));

export async function GET(req: NextRequest) {
  if (!githubLoginEnabled()) return new NextResponse("Not found", { status: 404 });
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  let saved: { state?: string; next?: string } = {};
  try {
    saved = JSON.parse(req.cookies.get("ps_oauth")?.value ?? "{}");
  } catch {}
  if (!code || !state || state !== saved.state) return fail(req, "state");

  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.GITHUB_CLIENT_ID,
      client_secret: process.env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: `${appOrigin(req)}/api/auth/github/callback`,
    }),
  });
  const tokens = parseGitHubTokens(await tokenRes.json());
  if (!tokens) return fail(req, "token");

  const ghRes = await fetch("https://api.github.com/user", {
    headers: { Authorization: `Bearer ${tokens.access}`, "User-Agent": "Pacer", Accept: "application/vnd.github+json" },
  });
  if (!ghRes.ok) return fail(req, "profile");
  const userId = await upsertGitHubUser(await ghRes.json(), tokens);
  after(() => syncUser(userId).catch(() => {}));

  const res = NextResponse.redirect(new URL(safeNext(saved.next), req.url));
  res.cookies.set(SESSION_COOKIE, makeSessionValue(userId), sessionCookieOptions);
  res.cookies.delete("ps_oauth");
  return res;
}
