import Link from "next/link";
import { requireUser } from "@/lib/session";
import { squadsFor, standings } from "@/lib/queries";
import { weekStart } from "@/lib/time";
import { CreateSquadForm, JoinSquadForm } from "@/components/client";

export const metadata = { title: "Squads" };

export default async function Squads() {
  const user = await requireUser();
  const squads = await squadsFor(user.id);
  const since = weekStart();
  const ranked = await Promise.all(
    squads.map(async (s) => {
      const rows = await standings(s.id, since, undefined, !!s.verified_only);
      return { s, rank: rows.findIndex((r) => r.id === user.id) + 1, leader: rows[0] };
    }),
  );
  return (
    <div>
      <h1>Squads</h1>
      {ranked.length ? (
        <ul className="squad-list">
          {ranked.map(({ s, rank, leader }) => (
            <li key={s.id}>
              <Link href={`/s/${s.slug}`}>
                <span className="rank">#{rank}</span>
                <span className="squad-name">{s.name}</span>
                <span className="muted">
                  {s.members} {s.members === 1 ? "member" : "members"}
                  {leader && leader.points > 0 ? `, ${leader.name ?? leader.login} leads with ${leader.points}` : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Squads are small groups, ideally 3 to 8 friends, who race each other every week.</p>
      )}
      <div className="two-col">
        <section>
          <h2>Start a squad</h2>
          <CreateSquadForm />
        </section>
        <section>
          <h2>Join with a code</h2>
          <JoinSquadForm />
        </section>
      </div>
    </div>
  );
}
