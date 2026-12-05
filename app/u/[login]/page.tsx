import { notFound } from "next/navigation";
import { one, all, type User } from "@/lib/db";
import { getUser } from "@/lib/session";
import { checklistDone, dailyPoints, feed, interviewWhen, pointsByTrack, pointsSince, streaksFor, upcomingInterviews } from "@/lib/queries";
import { badgesFor, levelFor } from "@/lib/fun";
import { CHECKLIST, JOB_STATUSES, TRACKS, TRACK_IDS } from "@/lib/curriculum";
import { dayKey, formatDay, MS, weekStart } from "@/lib/time";
import { Feed } from "@/components/race";
import { Avatar, LevelMeter } from "@/components/ui";

type PublicUser = Pick<User, "id" | "login" | "name" | "avatar_url" | "github_login" | "leetcode_username" | "lc_easy" | "lc_medium" | "lc_hard" | "created_at">;

export async function generateMetadata(props: PageProps<"/u/[login]">) {
  return { title: (await props.params).login };
}

export default async function Profile(props: PageProps<"/u/[login]">) {
  const { login } = await props.params;
  const u = await one<PublicUser>(
    "SELECT id, login, name, avatar_url, github_login, leetcode_username, lc_easy, lc_medium, lc_hard, created_at FROM users WHERE login = ? COLLATE NOCASE",
    [login],
  );
  if (!u) notFound();
  const viewer = await getUser();
  const start = weekStart() - 11 * 7 * MS.DAY;
  const [total, week, byTrack, streaks, days, done, items, pipeline, interviews] = await Promise.all([
    pointsSince(u.id, 0),
    pointsSince(u.id, weekStart()),
    pointsByTrack(u.id),
    streaksFor([u.id]),
    dailyPoints(u.id, start),
    checklistDone(u.id),
    feed([u.id], viewer?.id ?? null, 25),
    all<{ status: string; n: number }>("SELECT status, COUNT(*) AS n FROM applications WHERE user_id = ? GROUP BY status", [u.id]),
    upcomingInterviews([u.id], viewer?.id ?? null, 60),
  ]);
  const streak = streaks.get(u.id) ?? 0;
  const badges = await badgesFor(u.id, streak);
  const lvl = levelFor(total);
  const peak = Math.max(...days.values(), 1);
  const weeks = Array.from({ length: 12 }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const ms = start + (w * 7 + d) * MS.DAY;
      const pts = days.get(dayKey(ms)) ?? 0;
      return { ms, pts, future: ms > Date.now() };
    }),
  );
  const nApps = (s: string) => pipeline.find((p) => p.status === s)?.n ?? 0;

  return (
    <div className="profile">
      <header className="profile-head">
        <Avatar src={u.avatar_url} login={u.login} size={84} />
        <div>
          <h1>{u.name ?? u.login}</h1>
          <p className="profile-links">
            <span>@{u.login}</span>
            {u.github_login ? (
              <a href={`https://github.com/${u.github_login}`} target="_blank" rel="noreferrer">GitHub {u.github_login}</a>
            ) : null}
            {u.leetcode_username ? (
              <a href={`https://leetcode.com/u/${u.leetcode_username}/`} target="_blank" rel="noreferrer">LeetCode {u.leetcode_username}</a>
            ) : null}
          </p>
          <LevelMeter {...lvl} />
        </div>
      </header>

      {interviews.length ? (
        <ul className="coming-up">
          {interviews.map((iv) => (
            <li key={iv.id} className={iv.daysLeft <= 3 ? "is-close" : undefined}>
              <span>Interview with <strong>{iv.company}</strong>{iv.round ? ` (${iv.round})` : ""} {interviewWhen(iv.daysLeft)}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <dl className="scoreboard">
        <div><dt>This week</dt><dd>{week}<small>pts</small></dd></div>
        <div><dt>Streak</dt><dd>{streak}<small>{streak === 1 ? "day" : "days"}</small>{streak >= 3 ? " 🔥" : ""}</dd></div>
        <div><dt>All time</dt><dd>{total}<small>pts</small></dd></div>
        {u.leetcode_username ? (
          <div className="lc">
            <dt>LeetCode solved</dt>
            <dd>
              {u.lc_easy + u.lc_medium + u.lc_hard}
              <small><span className="e">{u.lc_easy}E</span> <span className="m">{u.lc_medium}M</span> <span className="h">{u.lc_hard}H</span></small>
            </dd>
          </div>
        ) : null}
      </dl>

      <section>
        <h2>Last 12 weeks</h2>
        <div className="heat" role="img" aria-label={`Daily points for the last 12 weeks, best day ${peak} points`}>
          {weeks.map((w, i) => (
            <div className="heat-col" key={i}>
              {w.map((d) => (
                <span
                  key={d.ms}
                  className={`heat-cell${d.future ? " is-future" : ""}`}
                  data-l={d.pts === 0 ? 0 : Math.ceil((d.pts / peak) * 4)}
                  title={`${formatDay(d.ms)}: ${d.pts} pts`}
                />
              ))}
            </div>
          ))}
        </div>
      </section>

      <div className="two-col">
        <section>
          <h2>By track</h2>
          <ul className="track-progress">
            {TRACK_IDS.map((t) => {
              const items = CHECKLIST.filter((i) => i.track === t);
              const n = items.filter((i) => done.has(i.id)).length;
              return (
                <li key={t} style={{ "--c": TRACKS[t].color } as React.CSSProperties}>
                  <span className="tp-label">{TRACKS[t].label}</span>
                  <span className="tp-pts">{byTrack[t]} pts</span>
                  {items.length ? (
                    <>
                      <div className="meter"><span style={{ width: `${(n / items.length) * 100}%` }} /></div>
                      <span className="tp-count">{n} of {items.length} checked</span>
                    </>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <h2>Job pipeline</h2>
          <ol className="pipeline pipeline-small">
            {JOB_STATUSES.filter((s) => s.id !== "wishlist").map((s) => (
              <li key={s.id} className={`stage stage-${s.id}`}>
                <span className="stage-n">{nApps(s.id)}</span>
                <span className="stage-label">{s.label}</span>
              </li>
            ))}
          </ol>
        </section>
        <section id="badges">
          <h2>Badges</h2>
          <ul className="badges">
            {badges.map((b) => (
              <li key={b.id} className={b.earned ? "is-earned" : ""} title={b.how}>
                <span className="badge-medal" aria-hidden>{b.earned ? "★" : ""}</span>
                <span className="badge-name">{b.name}</span>
                <span className="badge-how">{b.earned ? b.how : `${b.have} of ${b.need}: ${b.how.toLowerCase()}`}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section>
        <h2>Activity</h2>
        <Feed items={items} viewerId={viewer?.id ?? null} showWho={false} />
      </section>
    </div>
  );
}
