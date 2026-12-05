import Link from "next/link";
import type { Standing } from "@/lib/queries";
import { deleteActivity, toggleKudos } from "@/app/actions";
import type { FeedItem } from "@/lib/queries";
import { timeAgo } from "@/lib/time";
import { isVerified } from "@/lib/curriculum";
import { Avatar, TrackChip } from "./ui";

type Runner = Pick<Standing, "id" | "login" | "name" | "avatar_url" | "points" | "streak">;

/**
 * The squad's week as a running track: one lane per member, ordered by
 * standing, with the weekly goal as the finish line.
 */
export function RaceTrack({
  rows,
  goal,
  meId,
  champId,
  countdowns,
}: {
  rows: Runner[];
  goal: number;
  meId: number | null;
  champId?: number | null;
  /** Upcoming interview per member, e.g. "Amazon onsite in 3 days". */
  countdowns?: Map<number, string>;
}) {
  const top = Math.max(goal, ...rows.map((r) => r.points), 1);
  const frac = (p: number) => Math.min(1, p / top);
  const leader = rows[0];
  return (
    <div
      className="race"
      style={{ "--f": frac(goal) } as React.CSSProperties}
      role="img"
      aria-label={
        leader
          ? `${leader.name ?? leader.login} leads with ${leader.points} points; finish line at ${goal}.`
          : "No runners yet."
      }
    >
      <div className="race-finish" aria-hidden>
        <span>{goal}</span>
      </div>
      {rows.map((r, i) => {
        const crossed = r.points >= goal;
        return (
          <div className="lane" key={r.id}>
            <span className="lane-no">{i + 1}</span>
            <div className="lane-run">
              <Link
                href={`/u/${r.login}`}
                className={`runner${r.id === meId ? " is-me" : ""}${crossed ? " is-done" : ""}`}
                style={{ "--x": frac(r.points), "--delay": `${i * 90}ms` } as React.CSSProperties}
                title={`${r.name ?? r.login}: ${r.points} points`}
              >
                <Avatar src={r.avatar_url} login={r.login} size={28} />
                <span className="bib">{r.points}</span>
                <span className="runner-name">{(r.name ?? r.login).split(" ")[0]}</span>
                {champId === r.id ? <span className="crown" title="Won last week">♛</span> : null}
                {r.streak >= 3 ? <span className="flame" title={`${r.streak}-day streak`}>🔥{r.streak}</span> : null}
                {countdowns?.get(r.id) ? (
                  <span className="lane-cd" title={countdowns.get(r.id)}>{shortCountdown(countdowns.get(r.id)!)}</span>
                ) : null}
              </Link>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function shortCountdown(text: string) {
  if (text.endsWith("today")) return "Interview today";
  if (text.endsWith("tomorrow")) return "Interview tomorrow";
  const days = text.match(/in (\d+) days$/)?.[1];
  return days ? `Interview in ${days}d` : "Interview soon";
}

export function Feed({ items, viewerId, showWho = true }: { items: FeedItem[]; viewerId: number | null; showWho?: boolean }) {
  if (!items.length) return <p className="muted">Nothing yet this week. The first log of the week gets everyone moving.</p>;
  return (
    <ol className="feed">
      {items.map((a) => (
        <li key={a.id} className={`feed-item${a.points >= 10 ? " is-big" : ""}`}>
          {showWho ? (
            <Link href={`/u/${a.login}`} className="feed-avatar"><Avatar src={a.avatar_url} login={a.login} size={34} /></Link>
          ) : null}
          <div className="feed-body">
            <p className="feed-title">
              {showWho ? <Link href={`/u/${a.login}`} className="who">{a.name ?? a.login}</Link> : null}{" "}
              {a.link ? <a href={a.link} target="_blank" rel="noreferrer">{a.title}</a> : a.title}
            </p>
            <p className="feed-meta">
              <TrackChip track={a.track} />
              {a.detail ? <span>{a.detail}</span> : null}
              {a.points > 0 && isVerified(a.kind) ? (
                <span className="tag tag-verified" title="Synced from LeetCode or GitHub, not typed in">✓ synced</span>
              ) : null}
              <time dateTime={new Date(a.created_at).toISOString()}>{timeAgo(a.created_at)}</time>
            </p>
          </div>
          <div className="feed-side">
            {a.points > 0 ? <span className="feed-pts">+{a.points}</span> : null}
            {viewerId && viewerId !== a.user_id ? (
              <form action={toggleKudos}>
                <input type="hidden" name="id" value={a.id} />
                <button className={`kudos${a.mine ? " is-on" : ""}`} aria-pressed={!!a.mine} title="Give kudos">
                  👏 {a.kudos || ""}
                </button>
              </form>
            ) : a.kudos ? (
              <span className="kudos is-static">👏 {a.kudos}</span>
            ) : null}
            {viewerId === a.user_id && a.kind.startsWith("log:") ? (
              <form action={deleteActivity}>
                <input type="hidden" name="id" value={a.id} />
                <button className="link-btn" title="Delete this log">Delete</button>
              </form>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
