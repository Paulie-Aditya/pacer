// Pacer is free, and the offer below is how it pays its way: GullyHire is a
// job-hunt tool by the same maker. Forks can set PARTNER to null to remove it.
// Prices stay on GullyHire's own site so this file never goes out of date.

export type Moment = "applied" | "interview" | "rejected";

export const PARTNER: {
  name: string;
  /** Where each moment's button goes. /go/<moment> logs the click and adds ref=pacer. */
  links: Record<Moment, string>;
} | null = {
  name: "GullyHire",
  links: {
    applied: "https://gullyhire.in/autopilot",
    interview: "https://gullyhire.in/",
    rejected: "https://gullyhire.in/autopilot",
  },
};

export const MOMENT_COPY: Record<Moment, { title: string; body: string; cta: string }> = {
  applied: {
    title: "Applying off-campus?",
    body:
      "GullyHire's Autopilot finds startup roles that fit your resume and writes each application. You approve or skip, and it sends them. It's free to start.",
    cta: "Try Autopilot free",
  },
  interview: {
    title: "Keep the pipeline full while you prep",
    body:
      "One interview is one chance. GullyHire maps live startup roles across Indian cities and ranks them against your resume, so the next one is already lined up.",
    cta: "See roles that fit you",
  },
  rejected: {
    title: "Rejections are a numbers game",
    body:
      "Widen the net without losing your evenings. GullyHire's Autopilot writes and sends applications to startups that fit your resume, and you approve each one. It's free to start.",
    cta: "Try Autopilot free",
  },
};

export const MOMENTS = Object.keys(MOMENT_COPY) as Moment[];

/** Days a hidden offer stays hidden. */
export const HIDE_DAYS = 14;

export function partnerUrl(moment: Moment) {
  if (!PARTNER) return null;
  const url = new URL(PARTNER.links[moment]);
  url.searchParams.set("ref", "pacer");
  url.searchParams.set("utm_source", "pacer");
  url.searchParams.set("utm_medium", "app");
  url.searchParams.set("utm_campaign", moment);
  return url.toString();
}
