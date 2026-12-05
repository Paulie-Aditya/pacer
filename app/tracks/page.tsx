import Link from "next/link";
import { requireUser } from "@/lib/session";
import { checklistDone, interviewWhen, upcomingInterviews } from "@/lib/queries";
import { CHECKLIST, PLANS, TRACKS, planForDays, type PlanId, type TrackId } from "@/lib/curriculum";
import { CheckItem } from "@/components/client";

export const metadata = { title: "Checklists" };

const ORDER: TrackId[] = ["hld", "lld", "dsa", "cs", "prep"];

export default async function Tracks(props: PageProps<"/tracks">) {
  const user = await requireUser();
  const [done, interviews] = await Promise.all([checklistDone(user.id), upcomingInterviews([user.id], user.id, 14)]);
  const next = interviews[0];
  const asked = (await props.searchParams).plan;
  const planId: PlanId = PLANS.some((p) => p.id === asked) ? (asked as PlanId) : next ? planForDays(next.daysLeft) : "all";
  const plan = PLANS.find((p) => p.id === planId)!;
  const inPlan = CHECKLIST.filter((i) => i.tier <= plan.maxTier);
  const left = inPlan.filter((i) => !done.has(i.id)).length;

  return (
    <div>
      <h1>Checklists</h1>
      <p className="muted lede-small">
        Check something off when you could explain it in an interview tomorrow. Your squad sees every tick.
      </p>

      <div className={`plan-bar${next ? " has-interview" : ""}`}>
        <div>
          {next ? (
            <p className="plan-title">
              {next.company}{next.round ? ` ${next.round}` : ""} is {interviewWhen(next.daysLeft)}.
            </p>
          ) : (
            <p className="plan-title">Short on time? Pick a plan.</p>
          )}
          <p className="muted">
            {plan.id === "all"
              ? `Showing all ${CHECKLIST.length} topics.`
              : `The ${plan.label.toLowerCase()} plan fits ${plan.fits}: ${inPlan.length} topics, ${left} still to go.`}
            {next ? "" : " Add an interview date on the Jobs page and Pacer picks the plan for you."}
          </p>
        </div>
        <div className="tabs" role="tablist" aria-label="Plan">
          {PLANS.map((p) => (
            <Link key={p.id} href={`/tracks?plan=${p.id}`} aria-current={p.id === plan.id ? "page" : undefined} title={`Fits ${p.fits}`}>
              {p.label}
            </Link>
          ))}
        </div>
      </div>

      <nav className="jump">
        {ORDER.map((t) => (
          <a key={t} href={`#${t}`} style={{ "--c": TRACKS[t].color } as React.CSSProperties}>{TRACKS[t].label}</a>
        ))}
      </nav>
      {ORDER.map((track) => {
        const items = inPlan.filter((i) => i.track === track);
        if (!items.length) return null;
        const n = items.filter((i) => done.has(i.id)).length;
        const groups = [...new Set(items.map((i) => i.group))];
        return (
          <section key={track} id={track} className="track" style={{ "--c": TRACKS[track].color } as React.CSSProperties}>
            <div className="track-head">
              <h2>{TRACKS[track].label}</h2>
              <span className="track-count">{n}/{items.length}</span>
              <div className="meter"><span style={{ width: `${(n / items.length) * 100}%` }} /></div>
            </div>
            {groups.map((g) => (
              <div key={g} className="track-group">
                <h3>{g}</h3>
                <div className="checks">
                  {items.filter((i) => i.group === g).map((i) => (
                    <CheckItem key={i.id} id={i.id} title={i.title} points={i.points} done={done.has(i.id)} />
                  ))}
                </div>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
