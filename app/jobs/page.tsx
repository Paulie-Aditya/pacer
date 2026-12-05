import Link from "next/link";
import { requireUser } from "@/lib/session";
import { applicationsFor, partnerMoment, partnerSquadClicks, upcomingInterviews } from "@/lib/queries";
import { JOB_STATUSES, PLANS, planForDays } from "@/lib/curriculum";
import { deleteApplication, deleteInterview } from "@/app/actions";
import { AddApplicationForm, InterviewForm, StatusSelect } from "@/components/client";
import { dayKey, timeAgo } from "@/lib/time";
import { PartnerOffer } from "@/components/partner";

export const metadata = { title: "Jobs" };

export default async function Jobs() {
  const user = await requireUser();
  const [apps, interviews, moment, squadClicks] = await Promise.all([
    applicationsFor(user.id),
    upcomingInterviews([user.id], user.id, 366),
    partnerMoment(user.id),
    partnerSquadClicks(user.id),
  ]);
  const count = (s: string) => apps.filter((a) => a.status === s).length;
  return (
    <div>
      <h1>Job hunt</h1>
      <p className="muted lede-small">
        Every stage scores once per application: applied +2, assessment +4, interviews +6, offer +25. Closing out a
        rejection is +1, because sending the next one is the hard part.
      </p>
      <ol className="pipeline">
        {JOB_STATUSES.map((s) => (
          <li key={s.id} className={`stage stage-${s.id}`}>
            <span className="stage-n">{count(s.id)}</span>
            <span className="stage-label">{s.label}</span>
          </li>
        ))}
      </ol>
      <PartnerOffer moment={moment} squadClicks={squadClicks} />
      <section>
        <h2>Interviews coming up</h2>
        <p className="muted">
          Your squad sees a countdown on your lane, and your checklists shrink to what fits the days you have left.
        </p>
        {interviews.length ? (
          <ul className="countdowns">
            {interviews.map((iv) => {
              const plan = PLANS.find((p) => p.id === planForDays(iv.daysLeft))!;
              return (
                <li key={iv.id} className={iv.daysLeft <= 3 ? "is-close" : undefined}>
                  <span className="cd-days">{iv.daysLeft === 0 ? "Today" : iv.daysLeft}<small>{iv.daysLeft === 0 ? "" : iv.daysLeft === 1 ? "day" : "days"}</small></span>
                  <span className="cd-what">
                    <strong>{iv.company}</strong>{iv.round ? `, ${iv.round}` : ""}
                    {iv.hidden ? <span className="tag" title="Your squad sees 'a company'">hidden</span> : null}
                    <br />
                    <Link href={`/tracks?plan=${plan.id}`}>Open the {plan.label.toLowerCase()} plan</Link>
                  </span>
                  <form action={deleteInterview}>
                    <input type="hidden" name="id" value={iv.id} />
                    <button className="link-btn">Remove</button>
                  </form>
                </li>
              );
            })}
          </ul>
        ) : null}
        <InterviewForm today={dayKey(Date.now())} />
      </section>
      <section>
        <h2>Add an application</h2>
        <AddApplicationForm />
      </section>
      <section>
        <h2>Your applications</h2>
        {apps.length ? (
          <table className="apps">
            <thead><tr><th>Company</th><th>Role</th><th>Status</th><th>Updated</th><th /></tr></thead>
            <tbody>
              {apps.map((a) => (
                <tr key={a.id}>
                  <td>
                    {a.link ? <a href={a.link} target="_blank" rel="noreferrer">{a.company}</a> : a.company}
                    {a.hidden ? <span className="tag" title="Your squad sees 'a company'">hidden</span> : null}
                  </td>
                  <td>{a.role}</td>
                  <td><StatusSelect id={a.id} status={a.status} /></td>
                  <td className="muted">{timeAgo(a.updated_at)}</td>
                  <td>
                    <form action={deleteApplication}>
                      <input type="hidden" name="id" value={a.id} />
                      <button className="link-btn" title="Delete removes its points too">Delete</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted">No applications yet. Add the first one and your squad will see it.</p>
        )}
      </section>
    </div>
  );
}
