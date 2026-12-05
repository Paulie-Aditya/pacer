import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { getUser } from "@/lib/session";
import {
  feed,
  interviewWhen,
  listProgress,
  listsFor,
  squadBySlug,
  squadMemberIds,
  standings,
  upcomingInterviews,
} from "@/lib/queries";
import { STARTER_LISTS } from "@/lib/starter-lists";
import { rivalNudge } from "@/lib/fun";
import { daysLeftInWeek, formatDay, MS, weekStart } from "@/lib/time";
import { syncStale } from "@/lib/sync";
import { addStarterList, leaveSquad, setSquadGoal, setSquadVerified } from "@/app/actions";
import { Feed, RaceTrack } from "@/components/race";
import { Avatar, Legend, StackBar } from "@/components/ui";
import { CopyButton, ListForm } from "@/components/client";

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
  const verifiedOnly = !!squad.verified_only;
  const [week, lastWeek, all, items, interviews, lists] = await Promise.all([
    standings(squad.id, since, undefined, verifiedOnly),
    standings(squad.id, since - 7 * MS.DAY, since, verifiedOnly),
    view === "all" ? standings(squad.id, 0, undefined, verifiedOnly) : Promise.resolve(null),
    feed(memberIds, user?.id ?? null, 40),
    upcomingInterviews(memberIds, user?.id ?? null, 30),
    listsFor(squad.id),
  ]);
  const progress = await listProgress(lists.map((l) => l.id), memberIds);
  const countdowns = new Map<number, string>();
  for (const iv of interviews) {
    if (iv.daysLeft <= 14 && !countdowns.has(iv.user_id)) {
      countdowns.set(iv.user_id, `${iv.company}${iv.round ? ` ${iv.round}` : ""} ${interviewWhen(iv.daysLeft)}`);
    }
  }
  const nameOf = new Map(week.map((r) => [r.id, r]));
  const starters = STARTER_LISTS.filter((st) => !lists.some((l) => l.name === st.name));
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

      {interviews.length ? (
        <ul className="coming-up" aria-label="Interviews coming up">
          {interviews.map((iv) => (
            <li key={iv.id} className={iv.daysLeft <= 3 ? "is-close" : undefined}>
              <Avatar src={iv.avatar_url} login={iv.login} size={24} />
              <span>
                <strong>{(iv.name ?? iv.login).split(" ")[0]}</strong> has {iv.company}
                {iv.round ? ` (${iv.round})` : ""} {interviewWhen(iv.daysLeft)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <RaceTrack rows={week} goal={squad.goal} meId={user?.id ?? null} champId={champ?.id} countdowns={countdowns} />
      {verifiedOnly ? (
        <p className="verified-note">
          <strong>Verified race.</strong> Only points synced from LeetCode and GitHub count here. Logged work and
          checklists still show in the feed.
        </p>
      ) : null}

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
              <tr><th>#</th><th>Member</th><th className="col-bar">Split</th><th>LeetCode</th>{verifiedOnly ? null : <th title="Synced from LeetCode and GitHub">Verified</th>}<th>Points</th></tr>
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
                  {verifiedOnly ? null : <td className="num">{r.verified || "–"}</td>}
                  <td className="num pts">{r.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Legend />

          <div className="section-head"><h2>Target lists</h2></div>
          <p className="muted">
            Race through the same problems. Solving one on a list scores a bonus point, and the list shows who got there first.
          </p>
          {lists.length ? (
            <ul className="lists">
              {lists.map((l) => {
                const counts = progress.get(l.id) ?? new Map<number, number>();
                const ranked = [...memberIds].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0)).slice(0, 5);
                return (
                  <li key={l.id}>
                    <Link href={`/s/${slug}/lists/${l.id}`} className="list-name">{l.name}</Link>
                    <span className="muted"> {l.size} problems</span>
                    <ul className="list-bars">
                      {ranked.map((id) => {
                        const m = nameOf.get(id);
                        const n = counts.get(id) ?? 0;
                        return m ? (
                          <li key={id} className={id === user?.id ? "is-me" : undefined}>
                            <span className="lb-who">{(m.name ?? m.login).split(" ")[0]}</span>
                            <span className="meter"><span style={{ width: `${(n / Math.max(l.size, 1)) * 100}%` }} /></span>
                            <span className="lb-n">{n}</span>
                          </li>
                        ) : null;
                      })}
                    </ul>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {isMember ? (
            <div className="list-add">
              {starters.map((st) => (
                <form key={st.id} action={addStarterList}>
                  <input type="hidden" name="squad" value={squad.id} />
                  <input type="hidden" name="starter" value={st.id} />
                  <button className="btn btn-ghost">Add {st.name} ({st.items.length})</button>
                </form>
              ))}
              <details>
                <summary className="btn btn-ghost">Paste your own list</summary>
                <ListForm squadId={squad.id} />
              </details>
            </div>
          ) : null}
          {isMember && user ? (
            <div className="squad-admin">
              {squad.created_by === user.id ? (
                <form action={setSquadGoal} className="form-inline-small">
                  <input type="hidden" name="squad" value={squad.id} />
                  <label>Weekly finish line <input name="goal" type="number" min={20} max={1000} defaultValue={squad.goal} /></label>
                  <button className="btn btn-ghost">Save</button>
                </form>
              ) : null}
              {squad.created_by === user.id ? (
                <form action={setSquadVerified} className="form-inline-small">
                  <input type="hidden" name="squad" value={squad.id} />
                  <input type="hidden" name="on" value={verifiedOnly ? "0" : "1"} />
                  <button className="btn btn-ghost" title="Verified points come from LeetCode and GitHub syncs, not from logs or checklists">
                    {verifiedOnly ? "Count all points again" : "Race on verified points only"}
                  </button>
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
