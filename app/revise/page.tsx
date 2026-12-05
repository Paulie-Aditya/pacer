import Link from "next/link";
import { requireUser } from "@/lib/session";
import { revisionQueue, revisionStats, type SolvedRow } from "@/lib/queries";
import { REVISION } from "@/lib/curriculum";
import { setRevision } from "@/app/actions";
import { formatDay, MS, timeAgo } from "@/lib/time";

export const metadata = { title: "Revise" };

export default async function Revise() {
  const user = await requireUser();
  const [queue, stats] = await Promise.all([revisionQueue(user.id), revisionStats(user.id)]);
  const now = Date.now();
  const due = queue.filter((r) => r.next_due! <= now);
  const soon = queue.filter((r) => r.next_due! > now && r.next_due! <= now + 7 * MS.DAY);

  return (
    <div>
      <h1>Revise</h1>
      <p className="muted lede-small">
        Solve an old problem again on LeetCode, from scratch, and Pacer notices on the next sync: +{REVISION.points} per
        revision, up to {REVISION.dailyCap} a day. Each problem comes back after {REVISION.intervals.join(", then ")} days.
      </p>

      {!user.leetcode_username ? (
        <div className="callout">
          <p>Link LeetCode first. Problems you solve after linking land here a week later.</p>
          <Link className="btn" href="/settings">Link LeetCode</Link>
        </div>
      ) : null}

      <dl className="stats-row">
        <div><dt>Due now</dt><dd>{stats.due}</dd></div>
        <div><dt>Tracked problems</dt><dd>{stats.solved}</dd></div>
        <div><dt>Revisions done</dt><dd>{stats.revised}</dd></div>
      </dl>

      <section>
        <h2>Due now</h2>
        {due.length ? (
          <RevisionTable rows={due} now={now} />
        ) : (
          <p className="muted">
            Nothing due. {soon.length ? `${soon.length} coming up this week.` : "Solve something new and it shows up here in a week."}
          </p>
        )}
      </section>

      {soon.length ? (
        <section>
          <h2>Coming up this week</h2>
          <RevisionTable rows={soon} now={now} />
        </section>
      ) : null}
    </div>
  );
}

function RevisionTable({ rows, now }: { rows: SolvedRow[]; now: number }) {
  return (
    <table className="revise">
      <thead>
        <tr><th>Problem</th><th>Last solved</th><th>Revisions</th><th /></tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.slug}>
            <td>
              <a href={`https://leetcode.com/problems/${r.slug}/`} target="_blank" rel="noreferrer">{r.title}</a>
              {r.difficulty ? <span className={`diff diff-${r.difficulty.toLowerCase()}`}>{r.difficulty}</span> : null}
              {r.next_due! > now ? <span className="muted"> due {formatDay(r.next_due!)}</span> : null}
            </td>
            <td className="muted">{r.source === "mark" ? "before linking" : timeAgo(r.last_at)}</td>
            <td className="num">{r.revisions}</td>
            <td className="row-actions">
              {r.next_due! <= now ? (
                <form action={setRevision}>
                  <input type="hidden" name="slug" value={r.slug} />
                  <input type="hidden" name="when" value="later" />
                  <button className="link-btn">In 3 days</button>
                </form>
              ) : null}
              <form action={setRevision}>
                <input type="hidden" name="slug" value={r.slug} />
                <input type="hidden" name="when" value="never" />
                <button className="link-btn" title="Stop reminding me about this one">I know it</button>
              </form>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
