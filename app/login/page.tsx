import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser, githubLoginEnabled, safeNext } from "@/lib/session";
import { APP_NAME } from "@/lib/brand";
import { SignInForm } from "@/components/client";

export const metadata = { title: "Sign in" };

export default async function Login(props: PageProps<"/login">) {
  const sp = await props.searchParams;
  const rawNext = typeof sp.next === "string" ? sp.next : "";
  if (await getUser()) redirect(safeNext(rawNext));
  return (
    <div className="narrow">
      <h1>Sign in to {APP_NAME}</h1>
      <SignInForm next={rawNext} />
      <p className="muted auth-switch">
        New here? <Link href={`/signup${rawNext ? `?next=${encodeURIComponent(rawNext)}` : ""}`}>Create an account</Link>
      </p>
      {githubLoginEnabled() ? (
        <a className="btn btn-ghost" href={`/api/auth/github?next=${encodeURIComponent(safeNext(rawNext))}`}>Continue with GitHub</a>
      ) : null}
    </div>
  );
}
