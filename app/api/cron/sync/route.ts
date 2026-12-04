import { NextResponse, type NextRequest } from "next/server";
import { syncStale } from "@/lib/sync";

export const maxDuration = 60;

/** Call hourly from any cron service with `Authorization: Bearer $CRON_SECRET`. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const synced = await syncStale(null, 55 * 60_000, 40);
  return NextResponse.json({ synced });
}
