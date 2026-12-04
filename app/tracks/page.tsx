import { requireUser } from "@/lib/session";
import { checklistDone } from "@/lib/queries";
import { CHECKLIST, TRACKS, type TrackId } from "@/lib/curriculum";
import { CheckItem } from "@/components/client";

export const metadata = { title: "Checklists" };

const ORDER: TrackId[] = ["hld", "lld", "dsa", "prep"];

export default async function Tracks() {
  const user = await requireUser();
  const done = await checklistDone(user.id);
  return (
    <div>
      <h1>Checklists</h1>
      <p className="muted lede-small">
        Check something off when you could explain it in an interview tomorrow. Your squad sees every tick.
      </p>
      <nav className="jump">
        {ORDER.map((t) => (
          <a key={t} href={`#${t}`} style={{ "--c": TRACKS[t].color } as React.CSSProperties}>{TRACKS[t].label}</a>
        ))}
      </nav>
      {ORDER.map((track) => {
        const items = CHECKLIST.filter((i) => i.track === track);
        const n = items.filter((i) => done.has(i.id)).length;
        const groups = [...new Set(items.map((i) => i.group))];
        return (
          <section key={track} id={track} className="track" style={{ "--c": TRACKS[track].color } as React.CSSProperties}>
            <div className="track-head">
              <h2>{TRACKS[track].label}</h2>
              <span className="track-count">{n}/{items.length}</span>
              <div className="meter"><span style={{ width: `${(n / items.length) * 100}%` }} /></div>
            </div>
            {groups.map((g) => (
              <div key={g} className="track-group">
                <h3>{g}</h3>
                <div className="checks">
                  {items.filter((i) => i.group === g).map((i) => (
                    <CheckItem key={i.id} id={i.id} title={i.title} points={i.points} done={done.has(i.id)} />
                  ))}
                </div>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
