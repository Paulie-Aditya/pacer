import { redirect } from "next/navigation";
import { getUser, safeNext } from "@/lib/session";
import { APP_NAME } from "@/lib/brand";

export const metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  not_configured: "GitHub sign-in isn't set up on this server yet. Add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET.",
  state: "The sign-in link expired. Try again.",
  token: "GitHub didn't accept the sign-in. Try again.",
  profile: "Couldn't read your GitHub profile. Try again.",
  dev_login: "That GitHub username wasn't found.",
};

export default async function Login(props: PageProps<"/login">) {
  const sp = await props.searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : null);
  if (await getUser()) redirect(next);
  const error = typeof sp.error === "string" ? ERRORS[sp.error] : null;
  const devLogin = process.env.ALLOW_DEV_LOGIN === "1" && process.env.NODE_ENV !== "production";
  return (
    <div className="narrow">
      <h1>Sign in to {APP_NAME}</h1>
      <p className="muted">Your GitHub account is your profile. We read your public profile and contribution counts, nothing else.</p>
      {error ? <p className="msg msg-err">{error}</p> : null}
      <a className="btn btn-big" href={`/api/auth/github?next=${encodeURIComponent(next)}`}>Continue with GitHub</a>
      {devLogin ? (
        <form method="post" action="/api/auth/dev" className="form dev-login">
          <h2>Dev sign-in</h2>
          <p className="muted">Only on local dev servers. Sign in as any public GitHub user to try squads with several people.</p>
          <input type="hidden" name="next" value={next} />
          <label>GitHub username<input name="login" required placeholder="octocat" /></label>
          <button className="btn btn-ghost">Sign in as this user</button>
        </form>
      ) : null}
    </div>
  );
}
