import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/session";
import { RaceTrack } from "@/components/race";
import { TRACKS, POINTS } from "@/lib/curriculum";
import { TAGLINE } from "@/lib/brand";

const DEMO = [
  { id: 1, login: "riya", name: "Riya", avatar_url: "https://api.dicebear.com/9.x/notionists/svg?seed=Riya", points: 168, streak: 9 },
  { id: 2, login: "arjun", name: "Arjun", avatar_url: "https://api.dicebear.com/9.x/notionists/svg?seed=Arjun", points: 121, streak: 4 },
  { id: 3, login: "you", name: "You", avatar_url: "https://api.dicebear.com/9.x/notionists/svg?seed=You", points: 114, streak: 3 },
  { id: 4, login: "meera", name: "Meera", avatar_url: "https://api.dicebear.com/9.x/notionists/svg?seed=Meera", points: 62, streak: 1 },
];

export default async function Landing() {
  if (await getUser()) redirect("/home");
  return (
    <div className="landing">
      <section className="hero">
        <h1>{TAGLINE}</h1>
        <p className="lede">
          Make a squad with friends who are job hunting too. Link LeetCode and GitHub, tick off system design and LLD
          problems, log mock interviews and applications. Everyone sees everyone&apos;s week, and the race restarts every Monday.
        </p>
        <div className="hero-cta">
          <Link className="btn btn-big" href="/signup">Create your account</Link>
          <Link href="/login">Sign in</Link>
          <span className="muted">Free and open source.</span>
        </div>
      </section>

      <section className="demo" aria-label="Example squad">
        <div className="demo-head">
          <h2>FAANG or bust, week of 1 Dec</h2>
          <p className="nudge">You&apos;re 7 behind Arjun. A mock interview would get you past.</p>
        </div>
        <RaceTrack rows={DEMO} goal={150} meId={3} champId={1} />
      </section>

      <section className="scoring">
        <h2>What scores</h2>
        <ul className="score-list">
          <li style={{ "--c": TRACKS.dsa.color } as React.CSSProperties}>
            <strong>LeetCode solves</strong> sync on their own: easy {POINTS.leetcode.Easy}, medium {POINTS.leetcode.Medium}, hard {POINTS.leetcode.Hard}.
          </li>
          <li style={{ "--c": TRACKS.hld.color } as React.CSSProperties}>
            <strong>System design</strong>: 18 classic problems and 10 building blocks to check off.
          </li>
          <li style={{ "--c": TRACKS.lld.color } as React.CSSProperties}>
            <strong>Low-level design</strong>: 16 machine coding problems and the patterns behind them.
          </li>
          <li style={{ "--c": TRACKS.prep.color } as React.CSSProperties}>
            <strong>Interview prep</strong>: mocks on both sides of the table, your stories, your pitch.
          </li>
          <li style={{ "--c": TRACKS.jobs.color } as React.CSSProperties}>
            <strong>Job hunt</strong>: every stage of every application, and yes, rejections score too.
          </li>
          <li style={{ "--c": TRACKS.build.color } as React.CSSProperties}>
            <strong>GitHub</strong>: daily contributions, up to {POINTS.githubDailyCap} a day.
          </li>
        </ul>
      </section>
    </div>
  );
}
