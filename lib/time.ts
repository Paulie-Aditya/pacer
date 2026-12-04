// Weeks and days are counted in one timezone for everyone, so a squad's week
// ends at the same moment for all members. Defaults to IST (+5:30).
const OFFSET_MS = Number(process.env.TZ_OFFSET_MINUTES ?? 330) * 60_000;
const DAY = 86_400_000;

export function dayKey(ms: number) {
  return new Date(ms + OFFSET_MS).toISOString().slice(0, 10);
}

export function dayStart(ms: number = Date.now()) {
  return Math.floor((ms + OFFSET_MS) / DAY) * DAY - OFFSET_MS;
}

/** Monday 00:00 of the week containing `ms`. */
export function weekStart(ms: number = Date.now()) {
  const start = dayStart(ms);
  const dow = (new Date(start + OFFSET_MS).getUTCDay() + 6) % 7;
  return start - dow * DAY;
}

export function daysLeftInWeek(ms: number = Date.now()) {
  return Math.ceil((weekStart(ms) + 7 * DAY - ms) / DAY);
}

/** Consecutive days with activity, ending today (or yesterday if today is still empty). */
export function streak(days: Set<string>, now: number = Date.now()) {
  let cursor = dayStart(now);
  if (!days.has(dayKey(cursor))) cursor -= DAY;
  let n = 0;
  while (days.has(dayKey(cursor))) {
    n++;
    cursor -= DAY;
  }
  return n;
}

export function timeAgo(ms: number, now: number = Date.now()) {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function formatDay(ms: number) {
  return new Date(ms + OFFSET_MS).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export const MS = { DAY, OFFSET: OFFSET_MS };
