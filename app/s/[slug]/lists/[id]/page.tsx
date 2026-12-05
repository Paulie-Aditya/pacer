import Link from "next/link";
import { notFound } from "next/navigation";
import { one } from "@/lib/db";
import { getUser } from "@/lib/session";
import { listItems, listSolvers, squadBySlug, squadMemberIds, standings } from "@/lib/queries";
import { deleteList, toggleMarkSolved } from "@/app/actions";
import { Avatar } from "@/components/ui";

type ListRow = { id: number; squad_id: number; name: string; created_by: number };

async function load(props: PageProps<"/s/[slug]/lists/[id]">) {
  const { slug, id } = await props.params;
  const squad = await squadBySlug(slug);
  if (!squad) return null;
  const list = await one<ListRow>("SELECT id, squad_id, name, created_by FROM squad_lists WHERE id = ? AND squad_id = ?", [
    Number(id), squad.id,
  ]);
  return list ? { squad, list } : null;
}

export async function generateMetadata(props: PageProps<"/s/[slug]/lists/[id]">) {
  const found = await load(props);
  return { title: found ? `${found.list.name} · ${found.squad.name}` : "List" };
}

export default async function ListPage(props: PageProps<"/s/[slug]/lists/[id]">) {
  const found = await load(props);
  if (!found) notFound();
  const { squad, list } = found;
  const user = await getUser();
  const memberIds = await squadMemberIds(squad.id);
  const isMember = !!user && memberIds.includes(user.id);
  const [items, solvers, members] = await Promise.all([
    listItems(list.id),
    listSolvers(list.id, memberIds),
    standings(squad.id, Date.now(), undefined, !!squad.verified_only),
  ]);
  const byId = new Map(members.map((m) => [m.id, m]));
  const counts = new Map<number, number>();
  for (const who of solvers.values()) for (const s of who) counts.set(s.user_id, (counts.get(s.user_id) ?? 0) + 1);
  const ranked = [...members].sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0));
  const canDelete = !!user && (list.created_by === user.id || squad.created_by === user.id);
  const total = items.length;

  return (
    <div>
      <p className="crumb"><Link href={`/s/${squad.slug}`}>{squad.name}</Link></p>
      <h1>{list.name}</h1>
      <p className="muted lede-small">
        {total} problems. Solves sync from LeetCode, and each one on this list scores a bonus point. Solved one before
        you linked LeetCode? Mark it so the list is right; marks don&apos;t score.
      </p>

      <ol className="list-race">
        {ranked.map((m, i) => {
          const n = counts.get(m.id) ?? 0;
          return (
            <li key={m.id} className={m.id === user?.id ? "is-me" : undefined}>
              <span className="pos">{i + 1}</span>
              <Link href={`/u/${m.login}`} className="member"><Avatar src={m.avatar_url} login={m.login} size={26} /><span>{m.name ?? m.login}</span></Link>
              <span className="meter"><span style={{ width: `${(n / Math.max(total, 1)) * 100}%` }} /></span>
              <span className="lb-n">{n}<small>/{total}</small></span>
            </li>
          );
        })}
      </ol>

      <table className="problems">
        <thead><tr><th>#</th><th>Problem</th><th>Solved by</th>{isMember ? <th /> : null}</tr></thead>
        <tbody>
          {items.map((it, i) => {
            const who = solvers.get(it.slug) ?? [];
            const mine = who.find((w) => w.user_id === user?.id);
            return (
              <tr key={it.slug} className={mine ? "is-solved" : undefined}>
                <td className="pos">{i + 1}</td>
                <td>
                  <a href={`https://leetcode.com/problems/${it.slug}/`} target="_blank" rel="noreferrer">{it.title}</a>
                  {it.difficulty ? <span className={`diff diff-${it.difficulty.toLowerCase()}`}>{it.difficulty}</span> : null}
                </td>
                <td>
                  <span className="solvers">
                    {who.map((w) => {
                      const m = byId.get(w.user_id);
                      return m ? (
                        <span key={w.user_id} className={w.source === "mark" ? "is-marked" : undefined} title={`${m.name ?? m.login}${w.source === "mark" ? " (marked)" : ""}`}>
                          <Avatar src={m.avatar_url} login={m.login} size={22} />
                        </span>
                      ) : null;
                    })}
                  </span>
                </td>
                {isMember ? (
                  <td className="row-actions">
                    {mine && mine.source !== "mark" ? (
                      <span className="muted">Solved</span>
                    ) : (
                      <form action={toggleMarkSolved}>
                        <input type="hidden" name="slug" value={it.slug} />
                        <button className="link-btn">{mine ? "Unmark" : "Solved before"}</button>
                      </form>
                    )}
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>

      {canDelete ? (
        <form action={deleteList} className="danger-row">
          <input type="hidden" name="id" value={list.id} />
          <button className="link-btn">Delete this list</button>
        </form>
      ) : null}
    </div>
  );
}
