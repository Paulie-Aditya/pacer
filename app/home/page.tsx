import Link from "next/link";
import { after } from "next/server";
import { requireUser } from "@/lib/session";
import {
  feed,
  interviewWhen,
  partnerMoment,
  partnerSquadClicks,
  pointsSince,
  revisionStats,
  squadsFor,
  standings,
  streaksFor,
  upcomingInterviews,
} from "@/lib/queries";
import { PLANS, planForDays } from "@/lib/curriculum";
import { badgesFor, levelFor, nextBadge, rivalNudge } from "@/lib/fun";
import { daysLeftInWeek, weekStart } from "@/lib/time";
import { syncStale } from "@/lib/sync";
import { LogForm } from "@/components/client";
import { Feed } from "@/components/race";
import { LevelMeter } from "@/components/ui";
import { PartnerOffer } from "@/components/partner";

export const metadata = { title: "Home" };

export default async function Home() {
  const user = await requireUser();
  after(() => syncStale([user.id], 20 * 60_000).catch(() => {}));
  const since = weekStart();
  const [week, total, squads, streaks, mine, interviews, rev, moment, squadClicks] = await Promise.all([
    pointsSince(user.id, since),
    pointsSince(user.id, 0),
    squadsFor(user.id),
    streaksFor([user.id]),
    feed([user.id], user.id, 15),
    upcomingInterviews([user.id], user.id, 30),
    revisionStats(user.id),
    partnerMoment(user.id),
    partnerSquadClicks(user.id),
  ]);
  const nextInterview = interviews[0];
  const plan = nextInterview ? PLANS.find((p) => p.id === planForDays(nextInterview.daysLeft))! : null;
  const streak = streaks.get(user.id) ?? 0;
  const lvl = levelFor(total);
  const badges = await badgesFor(user.id, streak);
  const next = nextBadge(badges);
  const earned = badges.filter((b) => b.earned).length;
  const boards = await Promise.all(squads.map(async (s) => ({ squad: s, rows: await standings(s.id, since, undefined, !!s.verified_only) })));
  const days = daysLeftInWeek();

  return (
    <div className="home">
      <header className="home-head">
        <h1>Hey {user.name?.split(" ")[0] ?? user.login}</h1>
        <LevelMeter {...lvl} />
      </header>

      <dl className="scoreboard">
        <div><dt>This week</dt><dd>{week}<small>pts</small></dd></div>
        <div><dt>Streak</dt><dd>{streak}<small>{streak === 1 ? "day" : "days"}</small>{streak >= 3 ? " 🔥" : ""}</dd></div>
        <div><dt>All time</dt><dd>{total}<small>pts</small></dd></div>
        <div><dt>Badges</dt><dd>{earned}<small>of {badges.length}</small></dd></div>
      </dl>

      {boards.length ? (
        <ul className="nudges">
          {boards.map(({ squad, rows }) => {
            const n = rivalNudge(rows, user.id);
            const rank = rows.findIndex((r) => r.id === user.id) + 1;
            return (
              <li key={squad.id}>
                <Link href={`/s/${squad.slug}`} className="nudge-squad">
                  <span className="rank">#{rank}</span> {squad.name}
                </Link>
                <span className="nudge">
                  {n?.kind === "chase"
                    ? `${n.gap - 1 === 0 ? "Tied with" : `${n.gap - 1} behind`} ${n.rival.name ?? n.rival.login}. ${capital(n.move)} would get you past.`
                    : n?.kind === "lead"
                      ? n.gap > 0
                        ? `You lead by ${n.gap}. ${days} ${days === 1 ? "day" : "days"} to hold it.`
                        : "Tied for first. Break it."
                      : "Just you so far. Share the invite code."}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="callout">
          <p>You&apos;re not in a squad yet. Racing alone is just studying.</p>
          <Link className="btn" href="/squads">Start or join a squad</Link>
        </div>
      )}

      <div className="home-grid">
        <section>
          <h2>Log something</h2>
          <p className="muted">LeetCode, GitHub, checklists and applications score on their own. Log everything else here.</p>
          <LogForm />
        </section>
        <aside className="home-side">
          {nextInterview && plan ? (
            <div className={`countdown-card${nextInterview.daysLeft <= 3 ? " is-close" : ""}`}>
              <p className="cd-big">
                {nextInterview.daysLeft === 0 ? "Today" : nextInterview.daysLeft}
                {nextInterview.daysLeft > 0 ? <small>{nextInterview.daysLeft === 1 ? "day" : "days"}</small> : null}
              </p>
              <p>
                {nextInterview.company}{nextInterview.round ? `, ${nextInterview.round}` : ""} {interviewWhen(nextInterview.daysLeft)}.
              </p>
              <Link className="btn" href={`/tracks?plan=${plan.id}`}>Open the {plan.label.toLowerCase()} plan</Link>
            </div>
          ) : null}
          <PartnerOffer moment={moment} squadClicks={squadClicks} compact />
          {rev.due > 0 ? (
            <div className="next-badge">
              <h2>Revision</h2>
              <p className="badge-name">{rev.due} due</p>
              <p className="muted">Solve them again on LeetCode for +2 each.</p>
              <Link href="/revise">See what&apos;s due</Link>
            </div>
          ) : null}
          {!user.leetcode_username || !user.github_login ? (
            <div className="callout">
              <p>
                Link {!user.leetcode_username && !user.github_login ? "LeetCode and GitHub" : !user.leetcode_username ? "LeetCode" : "GitHub"} so
                your {!user.leetcode_username ? "solves" : "commits"} score automatically.
              </p>
              <Link className="btn" href="/settings">Link accounts</Link>
            </div>
          ) : null}
          {next ? (
            <div className="next-badge">
              <h2>Closest badge</h2>
              <p className="badge-name">{next.name}</p>
              <p className="muted">{next.how}</p>
              <div className="meter"><span style={{ width: `${(next.have / next.need) * 100}%` }} /></div>
              <p className="meter-label">{next.have} of {next.need}</p>
              <Link href={`/u/${user.login}#badges`}>See all badges</Link>
            </div>
          ) : null}
        </aside>
      </div>

      <section>
        <h2>Your recent activity</h2>
        <Feed items={mine} viewerId={user.id} showWho={false} />
      </section>
    </div>
  );
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
