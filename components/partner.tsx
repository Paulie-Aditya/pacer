import { hidePartner } from "@/app/actions";
import { HIDE_DAYS, MOMENT_COPY, PARTNER, type Moment } from "@/lib/partner";

/**
 * The GullyHire offer, shown at a job-hunt moment. The button goes through
 * /go/<moment>, which logs the click; "Not now" hides it for two weeks.
 */
export function PartnerOffer({ moment, squadClicks, compact = false }: { moment: Moment | null; squadClicks: number; compact?: boolean }) {
  if (!moment || !PARTNER) return null;
  const copy = MOMENT_COPY[moment];
  return (
    <aside className={`partner${compact ? " is-compact" : ""}`} aria-label={`From ${PARTNER.name}`}>
      <div className="partner-text">
        <p className="partner-from">From {PARTNER.name}, made by Pacer&apos;s maker</p>
        <h2>{copy.title}</h2>
        {compact ? null : <p>{copy.body}</p>}
        {squadClicks >= 2 ? <p className="partner-proof">{squadClicks} people in your squads have checked it out this month.</p> : null}
      </div>
      <div className="partner-actions">
        {/* A plain link, not <Link>, so prefetching never counts as a click. */}
        <a className="btn" href={`/go/${moment}`} target="_blank" rel="noopener">{copy.cta}</a>
        <form action={hidePartner}>
          <input type="hidden" name="moment" value={moment} />
          <button className="link-btn" title={`Hide for ${HIDE_DAYS} days`}>Not now</button>
        </form>
      </div>
    </aside>
  );
}
