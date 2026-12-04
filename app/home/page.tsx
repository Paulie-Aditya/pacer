import Link from "next/link";
import { after } from "next/server";
import { requireUser } from "@/lib/session";
import { feed, pointsSince, squadsFor, standings, streaksFor } from "@/lib/queries";
import { badgesFor, levelFor, nextBadge, rivalNudge } from "@/lib/fun";
import { daysLeftInWeek, weekStart } from "@/lib/time";
import { syncStale } from "@/lib/sync";
import { LogForm } from "@/components/client";
import { Feed } from "@/components/race";
import { LevelMeter } from "@/components/ui";

export const metadata = { title: "Home" };

export default async function Home() {
  const user = await requireUser();
  after(() => syncStale([user.id], 20 * 60_000).catch(() => {}));
  const since = weekStart();
  const [week, total, squads, streaks, mine] = await Promise.all([
    pointsSince(user.id, since),
    pointsSince(user.id, 0),
    squadsFor(user.id),
    streaksFor([user.id]),
    feed([user.id], user.id, 15),
  ]);
  const streak = streaks.get(user.id) ?? 0;
  const lvl = levelFor(total);
  const badges = await badgesFor(user.id, streak);
  const next = nextBadge(badges);
  const earned = badges.filter((b) => b.earned).length;
  const boards = await Promise.all(squads.map(async (s) => ({ squad: s, rows: await standings(s.id, since) })));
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
