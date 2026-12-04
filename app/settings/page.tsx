import { requireUser } from "@/lib/session";
import { syncNow } from "@/app/actions";
import { GitHubForm, LeetCodeForm } from "@/components/client";
import { timeAgo } from "@/lib/time";

export const metadata = { title: "Settings" };

export default async function Settings(props: PageProps<"/settings">) {
  const user = await requireUser();
  const welcome = (await props.searchParams).welcome === "1";
  return (
    <div className="narrow">
      <h1>{welcome ? "Link your accounts" : "Settings"}</h1>
      {welcome ? (
        <p className="lede-small">
          Your account is ready. Link LeetCode and GitHub so they score on their own, then{" "}
          <a href="/squads">start or join a squad</a>.
        </p>
      ) : null}
      <section>
        <h2>LeetCode</h2>
        <p className="muted">
          Solves sync every half hour or so. Problems you solved before linking don&apos;t score; everything after does.
        </p>
        <LeetCodeForm current={user.leetcode_username} />
        {user.leetcode_username ? (
          <p className="muted">
            {user.lc_easy} easy, {user.lc_medium} medium, {user.lc_hard} hard.
            {user.lc_synced_at ? ` Synced ${timeAgo(user.lc_synced_at)}.` : ""}
          </p>
        ) : null}
      </section>
      <section>
        <h2>GitHub</h2>
        <p className="muted">
          Public activity scores up to 5 points a day: pushes, opened pull requests and issues, and new repos.
          Work in private repos doesn&apos;t show up yet.
        </p>
        <GitHubForm current={user.github_login} />
        {user.github_login && user.gh_synced_at ? <p className="muted">Synced {timeAgo(user.gh_synced_at)}.</p> : null}
      </section>
      {user.sync_error ? <p className="msg msg-err">Last sync had a problem: {user.sync_error}</p> : null}
      <form action={syncNow}><button className="btn btn-ghost">Sync now</button></form>
      <section>
        <h2>Sign out</h2>
        <form method="post" action="/api/auth/logout"><button className="btn btn-ghost">Sign out</button></form>
      </section>
    </div>
  );
}
