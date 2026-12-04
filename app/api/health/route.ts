import { NextResponse } from "next/server";
import { dbConfig, one } from "@/lib/db";

/** Reports which settings are present (never their values) and whether the database answers. */
export async function GET() {
  let database = "ok";
  try {
    await one("SELECT 1 AS ok");
  } catch (e) {
    database = `error: ${(e as Error).message.slice(0, 160)}`;
  }
  return NextResponse.json({
    database,
    databaseKind: dbConfig.url.startsWith("libsql:") || dbConfig.url.startsWith("https:") ? "turso" : dbConfig.url ? "file" : "missing",
    sessionSecretSource: process.env.SESSION_SECRET ? "SESSION_SECRET" : "derived from database token",
    githubLogin: process.env.GITHUB_LOGIN_ENABLED === "1" ? "enabled" : "parked",
    appUrl: process.env.APP_URL ?? null,
    cronSecret: !!process.env.CRON_SECRET,
  });
}
