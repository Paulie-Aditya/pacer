import { NextResponse } from "next/server";
import { run } from "@/lib/db";
import { getUser } from "@/lib/session";
import { MOMENTS, partnerUrl, type Moment } from "@/lib/partner";

// Logs a click on the GullyHire offer, then sends the member on with ref=pacer.
export async function GET(req: Request, ctx: RouteContext<"/go/[moment]">) {
  const { moment } = await ctx.params;
  if (!MOMENTS.includes(moment as Moment)) return NextResponse.redirect(new URL("/home", req.url));
  const url = partnerUrl(moment as Moment);
  if (!url) return NextResponse.redirect(new URL("/home", req.url));
  const user = await getUser();
  if (user) {
    await run("INSERT INTO partner_events (user_id, moment, action, created_at) VALUES (?, ?, 'click', ?)", [
      user.id,
      moment,
      Date.now(),
    ]).catch(() => {});
  }
  return NextResponse.redirect(url, 302);
}
