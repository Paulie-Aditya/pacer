import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { getUser } from "@/lib/session";
import { feed, squadBySlug, squadMemberIds, standings } from "@/lib/queries";
import { rivalNudge } from "@/lib/fun";
import { daysLeftInWeek, formatDay, MS, weekStart } from "@/lib/time";
import { syncStale } from "@/lib/sync";
import { leaveSquad, setSquadGoal } from "@/app/actions";
import { Feed, RaceTrack } from "@/components/race";
import { Avatar, Legend, StackBar } from "@/components/ui";
import { CopyButton } from "@/components/client";

export async function generateMetadata(props: PageProps<"/s/[slug]">) {
  const squad = await squadBySlug((await props.params).slug);
  return { title: squad?.name ?? "Squad" };
}

export default async function SquadPage(props: PageProps<"/s/[slug]">) {
  const { slug } = await props.params;
  const view = (await props.searchParams).view === "all" ? "all" : "week";
  const squad = await squadBySlug(slug);
  if (!squad) notFound();
  const user = await getUser();
  const memberIds = await squadMemberIds(squad.id);
  const isMember = !!user && memberIds.includes(user.id);
  // Refresh members' LeetCode and GitHub data in the background.
  after(() => syncStale(memberIds, 30 * 60_000, 10).catch(() => {}));

  const since = weekStart();
  const [week, lastWeek, all, items] = await Promise.all([
    standings(squad.id, since),
    standings(squad.id, since - 7 * MS.DAY, since),
    view === "all" ? standings(squad.id, 0) : Promise.resolve(null),
    feed(memberIds, user?.id ?? null, 40),
  ]);
  const rows = all ?? week;
  const champ = lastWeek[0]?.points > 0 ? lastWeek[0] : null;
  const max = Math.max(...rows.map((r) => r.points), 1);
  const nudge = isMember && user ? rivalNudge(week, user.id) : null;
  const days = daysLeftInWeek();

  return (
    <div className="squad">
      <header className="squad-head">
        <div>
          <h1>{squad.name}</h1>
          <p className="muted">
            Week of {formatDay(since)}. Resets in {days} {days === 1 ? "day" : "days"}.
            {champ ? ` Last week's winner: ${champ.name ?? champ.login} with ${champ.points}.` : ""}
          </p>
        </div>
        {isMember ? (
          <div className="invite">
            <span className="muted">Invite code</span>
            <code className="code">{squad.invite_code}</code>
            <CopyButton text={`/join/${squad.invite_code}`} label="Copy invite link" />
          </div>
        ) : user ? (
          <Link className="btn" href={`/join/${squad.invite_code}`}>Join this squad</Link>
        ) : null}
      </header>

      {nudge?.kind === "chase" ? (
        <p className="nudge nudge-big">
          {nudge.gap - 1 === 0 ? "Tied with" : `${nudge.gap - 1} behind`} {nudge.rival.name ?? nudge.rival.login}.{" "}
          {nudge.move.charAt(0).toUpperCase() + nudge.move.slice(1)} would get you past.
        </p>
      ) : nudge?.kind === "lead" && nudge.gap > 0 ? (
        <p className="nudge nudge-big">You&apos;re in front by {nudge.gap}. Everyone can see it.</p>
      ) : null}

      <RaceTrack rows={week} goal={squad.goal} meId={user?.id ?? null} champId={champ?.id} />

      <div className="squad-grid">
        <section>
          <div className="section-head">
            <h2>Standings</h2>
            <div className="tabs" role="tablist">
              <Link href={`/s/${slug}`} aria-current={view === "week" ? "page" : undefined}>This week</Link>
              <Link href={`/s/${slug}?view=all`} aria-current={view === "all" ? "page" : undefined}>All time</Link>
            </div>
          </div>
          <table className="standings">
            <thead>
              <tr><th>#</th><th>Member</th><th className="col-bar">Split</th><th>LeetCode</th><th>Points</th></tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id} className={r.id === user?.id ? "is-me" : undefined}>
                  <td className="pos">{i + 1}</td>
                  <td>
                    <Link href={`/u/${r.login}`} className="member">
                      <Avatar src={r.avatar_url} login={r.login} size={26} />
                      <span>{r.name ?? r.login}</span>
                      {r.streak >= 3 ? <span className="flame" title={`${r.streak}-day streak`}>🔥{r.streak}</span> : null}
                    </Link>
                  </td>
                  <td className="col-bar"><StackBar parts={r} max={max} /></td>
                  <td className="num">{r.lc_total || "–"}</td>
                  <td className="num pts">{r.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Legend />
          {isMember && user ? (
            <div className="squad-admin">
              {squad.created_by === user.id ? (
                <form action={setSquadGoal} className="form-inline-small">
                  <input type="hidden" name="squad" value={squad.id} />
                  <label>Weekly finish line <input name="goal" type="number" min={20} max={1000} defaultValue={squad.goal} /></label>
                  <button className="btn btn-ghost">Save</button>
                </form>
              ) : null}
              <form action={leaveSquad}>
                <input type="hidden" name="squad" value={squad.id} />
                <button className="link-btn">Leave squad</button>
              </form>
            </div>
          ) : null}
        </section>
        <section>
          <h2>What everyone did</h2>
          <Feed items={items} viewerId={isMember ? user!.id : null} />
        </section>
      </div>
    </div>
  );
}
