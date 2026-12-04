import { requireUser } from "@/lib/session";
import { syncNow } from "@/app/actions";
import { LeetCodeForm } from "@/components/client";
import { timeAgo } from "@/lib/time";

export const metadata = { title: "Settings" };

export default async function Settings() {
  const user = await requireUser();
  return (
    <div className="narrow">
      <h1>Settings</h1>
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
          Signed in as <a href={`https://github.com/${user.login}`}>@{user.login}</a>.{" "}
          {user.gh_token
            ? "Contributions come from your contribution calendar, including private repos if you show them on your profile."
            : "Contributions come from your public activity. Sign in with GitHub again to include your full contribution calendar."}
          {user.gh_synced_at ? ` Synced ${timeAgo(user.gh_synced_at)}.` : ""}
        </p>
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
