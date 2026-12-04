import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { appOrigin, githubLoginEnabled, safeNext } from "@/lib/session";

export async function GET(req: NextRequest) {
  // Parked: GitHub sign-in is off unless GITHUB_LOGIN_ENABLED=1.
  if (!githubLoginEnabled()) return new NextResponse("Not found", { status: 404 });
  const clientId = process.env.GITHUB_CLIENT_ID!;
  const state = crypto.randomBytes(16).toString("hex");
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", `${appOrigin(req)}/api/auth/github/callback`);
  // read:user lets us read your contribution calendar, including private-repo counts.
  url.searchParams.set("scope", "read:user");
  url.searchParams.set("state", state);
  const res = NextResponse.redirect(url);
  res.cookies.set("ps_oauth", JSON.stringify({ state, next: safeNext(req.nextUrl.searchParams.get("next")) }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return res;
}
