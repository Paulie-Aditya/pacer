import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser, safeNext } from "@/lib/session";
import { SignUpForm } from "@/components/client";

export const metadata = { title: "Create an account" };

export default async function SignUp(props: PageProps<"/signup">) {
  const sp = await props.searchParams;
  const rawNext = typeof sp.next === "string" ? sp.next : "";
  if (await getUser()) redirect(safeNext(rawNext));
  return (
    <div className="narrow">
      <h1>Create your account</h1>
      <p className="muted">Next you&apos;ll link LeetCode and GitHub so your solves and commits score on their own.</p>
      <SignUpForm next={rawNext} />
      <p className="muted auth-switch">
        Already racing? <Link href={`/login${rawNext ? `?next=${encodeURIComponent(rawNext)}` : ""}`}>Sign in</Link>
      </p>
    </div>
  );
}
