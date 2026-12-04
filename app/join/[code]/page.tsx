import { redirect } from "next/navigation";
import { getUser } from "@/lib/session";
import { one, type Squad } from "@/lib/db";
import { JoinSquadForm } from "@/components/client";

export const metadata = { title: "Join a squad" };

export default async function Join(props: PageProps<"/join/[code]">) {
  const { code } = await props.params;
  const user = await getUser();
  if (!user) redirect(`/signup?next=${encodeURIComponent(`/join/${code}`)}`);
  const squad = await one<Squad & { members: number }>(
    "SELECT s.*, (SELECT COUNT(*) FROM squad_members m WHERE m.squad_id = s.id) AS members FROM squads s WHERE invite_code = ?",
    [code.toUpperCase()],
  );
  if (!squad) {
    return (
      <div className="narrow">
        <h1>That invite code doesn&apos;t match a squad</h1>
        <p className="muted">Ask whoever sent it for a fresh link, or type the code below.</p>
        <JoinSquadForm />
      </div>
    );
  }
  const already = await one("SELECT 1 FROM squad_members WHERE squad_id = ? AND user_id = ?", [squad.id, user.id]);
  if (already) redirect(`/s/${squad.slug}`);
  return (
    <div className="narrow">
      <h1>Join {squad.name}</h1>
      <p className="muted">
        {squad.members} {squad.members === 1 ? "person is" : "people are"} racing to {squad.goal} points a week. Everything you
        log will be visible to them.
      </p>
      <JoinSquadForm initialCode={squad.invite_code} />
    </div>
  );
}
