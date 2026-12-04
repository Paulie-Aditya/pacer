import Link from "next/link";
import { TRACKS, TRACK_IDS, type TrackId } from "@/lib/curriculum";

const AVATAR_COLORS = ["#2D56B3", "#0E8A6A", "#7B4CD3", "#E3672A", "#C93370", "#3A4357"];

/** Profile picture, or initials on a colour picked from the username when there's no picture. */
export function Avatar({ src, login, size = 32 }: { src: string | null; login: string; size?: number }) {
  if (!src) {
    const hue = [...login].reduce((h, c) => h + c.charCodeAt(0), 0) % AVATAR_COLORS.length;
    return (
      <span
        className="avatar avatar-initials"
        aria-hidden
        style={{ width: size, height: size, fontSize: size * 0.42, background: AVATAR_COLORS[hue] }}
      >
        {login.slice(0, 2).toUpperCase()}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="avatar" src={src} alt="" width={size} height={size} loading="lazy" />
  );
}

export function TrackChip({ track }: { track: TrackId }) {
  const t = TRACKS[track];
  return (
    <span className="chip" style={{ "--c": t.color } as React.CSSProperties}>
      {t.short}
    </span>
  );
}

/** Points split by track, scaled against `max` so rows compare at a glance. */
export function StackBar({ parts, max }: { parts: Record<TrackId, number>; max: number }) {
  return (
    <div className="stackbar" aria-hidden>
      {TRACK_IDS.map((t) =>
        parts[t] > 0 ? (
          <span key={t} style={{ width: `${(parts[t] / Math.max(max, 1)) * 100}%`, background: TRACKS[t].color }} />
        ) : null,
      )}
    </div>
  );
}

export function Legend() {
  return (
    <ul className="legend">
      {TRACK_IDS.map((t) => (
        <li key={t}>
          <span style={{ background: TRACKS[t].color }} />
          {TRACKS[t].label}
        </li>
      ))}
    </ul>
  );
}

export function LevelMeter({ level, into, span, toNext }: { level: number; into: number; span: number; toNext: number }) {
  return (
    <div className="level">
      <span className="level-badge">Lv {level}</span>
      <div className="level-bar" role="progressbar" aria-valuenow={into} aria-valuemax={span} aria-label={`Level ${level}`}>
        <span style={{ width: `${(into / span) * 100}%` }} />
      </div>
      <span className="level-next">{toNext} to level {level + 1}</span>
    </div>
  );
}

export function Empty({ children, href, cta }: { children: React.ReactNode; href?: string; cta?: string }) {
  return (
    <div className="empty">
      <p>{children}</p>
      {href && cta ? (
        <Link className="btn" href={href}>
          {cta}
        </Link>
      ) : null}
    </div>
  );
}
