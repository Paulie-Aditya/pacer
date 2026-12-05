"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  addApplication,
  addInterview,
  createList,
  createSquad,
  joinSquad,
  linkGitHub,
  linkLeetCode,
  signIn,
  signUp,
  logActivity,
  toggleChecklist,
  setApplicationStatus,
  type FormState,
} from "@/app/actions";
import { JOB_STATUSES, LOG_TYPES, TRACKS } from "@/lib/curriculum";
import { APP_NAME } from "@/lib/brand";

const BURST_COLORS = Object.values(TRACKS).map((t) => t.color).concat("#FFD23F");

/** "+8" floats up with a little spray of confetti. Fires whenever `trigger` changes. */
export function Burst({ points, trigger }: { points: number; trigger: number }) {
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    if (!trigger) return;
    setShown(trigger);
    const t = setTimeout(() => setShown(null), 1100);
    return () => clearTimeout(t);
  }, [trigger]);
  if (!shown || points <= 0) return null;
  return (
    <span className="burst" key={shown} aria-live="polite">
      <span className="burst-pts">+{points}</span>
      {Array.from({ length: 12 }, (_, i) => (
        <i
          key={i}
          style={
            {
              "--a": `${i * 30 + Math.random() * 20}deg`,
              "--d": `${36 + Math.random() * 30}px`,
              background: BURST_COLORS[i % BURST_COLORS.length],
            } as React.CSSProperties
          }
        />
      ))}
    </span>
  );
}

function Submit({ children, className = "btn" }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={pending}>
      {pending ? "Saving…" : children}
    </button>
  );
}

function Message({ state }: { state: FormState }) {
  if (!state) return null;
  return <p className={state.error ? "msg msg-err" : "msg msg-ok"} role="status">{state.error ?? state.ok}</p>;
}

function useBurstOnOk(state: FormState) {
  const [trigger, setTrigger] = useState(0);
  const points = Number(state?.ok?.match(/\+(\d+)/)?.[1] ?? 0);
  useEffect(() => {
    if (state?.ok) setTrigger(Date.now());
  }, [state]);
  return { trigger, points };
}

export function LogForm() {
  const [state, action] = useActionState(logActivity, null);
  const [type, setType] = useState(LOG_TYPES[0].id);
  const formRef = useRef<HTMLFormElement>(null);
  const { trigger, points } = useBurstOnOk(state);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);
  const chosen = LOG_TYPES.find((t) => t.id === type)!;
  return (
    <form action={action} ref={formRef} className="form log-form">
      <label>
        What did you do?
        <select name="type" value={type} onChange={(e) => setType(e.target.value)}>
          {Object.entries(TRACKS).map(([id, t]) => (
            <optgroup key={id} label={t.label}>
              {LOG_TYPES.filter((l) => l.track === id).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label} (+{l.points})
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <label>
        Title
        <input name="title" required maxLength={140} placeholder={placeholderFor(chosen.id)} />
      </label>
      <label>
        Proof link <span className="hint">optional: notes, a diagram, a repo</span>
        <input name="link" type="url" placeholder="https://" />
      </label>
      <div className="form-row">
        <span className="burst-anchor">
          <Submit>Log it, +{chosen.points}</Submit>
          <Burst points={points} trigger={trigger} />
        </span>
        <Message state={state} />
      </div>
    </form>
  );
}

function placeholderFor(id: string) {
  switch (id) {
    case "hld_writeup": return "Designed a URL shortener with base62 IDs";
    case "hld_read": return "Discord: how we store trillions of messages";
    case "lld_code": return "Parking lot with strategy pattern for pricing";
    case "mock_candidate": return "Graph mock with Riya, solved 1 of 2";
    case "mock_interviewer": return "Ran an LLD mock for Arjun";
    case "contest": return "Weekly Contest 480, solved 3 of 4";
    case "referral": return "Asked a friend at Atlassian";
    case "ship": return "Shipped rate limiter side project";
    default: return "What was it?";
  }
}

export function CheckItem({ id, title, points, done }: { id: string; title: string; points: number; done: boolean }) {
  const [trigger, setTrigger] = useState(0);
  return (
    <form action={toggleChecklist} className={`check ${done ? "is-done" : ""}`}>
      <input type="hidden" name="item" value={id} />
      <button
        className="check-btn"
        aria-pressed={done}
        onClick={() => {
          if (!done) setTrigger(Date.now());
        }}
      >
        <span className="check-box" aria-hidden>{done ? "✓" : ""}</span>
        <span className="check-title">{title}</span>
        <span className="check-pts">+{points}</span>
      </button>
      <Burst points={points} trigger={trigger} />
    </form>
  );
}

export function StatusSelect({ id, status }: { id: number; status: string }) {
  const [trigger, setTrigger] = useState(0);
  const [pts, setPts] = useState(0);
  return (
    <form action={setApplicationStatus} className="burst-anchor">
      <input type="hidden" name="id" value={id} />
      <select
        name="status"
        defaultValue={status}
        aria-label="Status"
        onChange={(e) => {
          const s = JOB_STATUSES.find((x) => x.id === e.target.value);
          setPts(s?.points ?? 0);
          setTrigger(Date.now());
          e.currentTarget.form?.requestSubmit();
        }}
      >
        {JOB_STATUSES.map((s) => (
          <option key={s.id} value={s.id}>{s.label}</option>
        ))}
      </select>
      <Burst points={pts} trigger={trigger} />
    </form>
  );
}

export function AddApplicationForm() {
  const [state, action] = useActionState(addApplication, null);
  const formRef = useRef<HTMLFormElement>(null);
  const { trigger } = useBurstOnOk(state);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);
  return (
    <form action={action} ref={formRef} className="form form-inline">
      <label>Company<input name="company" required maxLength={80} placeholder="Razorpay" /></label>
      <label>Role<input name="role" required maxLength={80} placeholder="SDE 2, Backend" /></label>
      <label>
        Status
        <select name="status" defaultValue="applied">
          {JOB_STATUSES.filter((s) => s.id !== "rejected").map((s) => (
            <option key={s.id} value={s.id}>{s.label}</option>
          ))}
        </select>
      </label>
      <label>Job link<input name="link" type="url" placeholder="https://" /></label>
      <label className="checkbox"><input type="checkbox" name="hidden" /> Hide the company from my squad</label>
      <div className="form-row">
        <span className="burst-anchor">
          <Submit>Add application</Submit>
          <Burst points={2} trigger={trigger} />
        </span>
        <Message state={state} />
      </div>
    </form>
  );
}

export function InterviewForm({ today }: { today: string }) {
  const [state, action] = useActionState(addInterview, null);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);
  return (
    <form action={action} ref={formRef} className="form form-inline">
      <label>Company<input name="company" required maxLength={80} placeholder="Amazon" /></label>
      <label>Round <span className="hint">optional</span><input name="round" maxLength={60} placeholder="Onsite loop" /></label>
      <label>Date<input name="day" type="date" required min={today} /></label>
      <label className="checkbox"><input type="checkbox" name="hidden" /> Hide the company from my squad</label>
      <div className="form-row"><Submit>Add interview</Submit><Message state={state} /></div>
    </form>
  );
}

export function ListForm({ squadId }: { squadId: number }) {
  const [state, action] = useActionState(createList, null);
  const [name, setName] = useState("");
  const [problems, setProblems] = useState("");
  return (
    <form action={action} className="form">
      <input type="hidden" name="squad" value={squadId} />
      <label>List name<input name="name" required maxLength={60} placeholder="Amazon, last 90 days" value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label>
        Problems <span className="hint">LeetCode links, one per line, up to 300</span>
        <textarea
          name="problems"
          required
          rows={6}
          placeholder={"https://leetcode.com/problems/two-sum/\nhttps://leetcode.com/problems/lru-cache/"}
          value={problems}
          onChange={(e) => setProblems(e.target.value)}
        />
      </label>
      <div className="form-row"><Submit>Create list</Submit><Message state={state} /></div>
    </form>
  );
}

export function CreateSquadForm() {
  const [state, action] = useActionState(createSquad, null);
  return (
    <form action={action} className="form">
      <label>Squad name<input name="name" required maxLength={60} placeholder="FAANG or bust" /></label>
      <label>
        Weekly finish line <span className="hint">points each member aims for per week</span>
        <input name="goal" type="number" min={20} max={1000} defaultValue={150} />
      </label>
      <div className="form-row"><Submit>Create squad</Submit><Message state={state} /></div>
    </form>
  );
}

export function JoinSquadForm({ initialCode = "" }: { initialCode?: string }) {
  const [state, action] = useActionState(joinSquad, null);
  return (
    <form action={action} className="form">
      <label>
        Invite code
        <input name="code" required maxLength={20} defaultValue={initialCode} placeholder="K7Q2XM" className="code-input" />
      </label>
      <div className="form-row"><Submit>Join squad</Submit><Message state={state} /></div>
    </form>
  );
}

export function LeetCodeForm({ current }: { current: string | null }) {
  const [state, action] = useActionState(linkLeetCode, null);
  return (
    <form action={action} className="form">
      <label>
        LeetCode username or profile link
        <input name="username" defaultValue={current ?? ""} placeholder="leetcode.com/u/yourname" maxLength={80} />
      </label>
      <div className="form-row">
        <Submit>{current ? "Update LeetCode" : "Link LeetCode"}</Submit>
        <Message state={state} />
      </div>
    </form>
  );
}

export function GitHubForm({ current }: { current: string | null }) {
  const [state, action] = useActionState(linkGitHub, null);
  return (
    <form action={action} className="form">
      <label>
        GitHub username or profile link
        <input name="username" defaultValue={current ?? ""} placeholder="github.com/yourname" maxLength={80} />
      </label>
      <div className="form-row">
        <Submit>{current ? "Update GitHub" : "Link GitHub"}</Submit>
        <Message state={state} />
      </div>
    </form>
  );
}

export function SignUpForm({ next }: { next: string }) {
  const [state, action] = useActionState(signUp, null);
  // Controlled so a failed attempt doesn't clear what was typed (React resets forms after actions).
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  return (
    <form action={action} className="form">
      <input type="hidden" name="next" value={next} />
      <label>
        Username <span className="hint">your squad sees this, and it&apos;s in your profile link</span>
        <input name="username" required minLength={3} maxLength={24} pattern="[A-Za-z0-9_\-]{3,24}" autoComplete="username" autoCapitalize="none" placeholder="riya_codes" value={username} onChange={(e) => setUsername(e.target.value)} />
      </label>
      <label>
        Name <span className="hint">optional</span>
        <input name="name" maxLength={60} autoComplete="name" placeholder="Riya Sharma" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label>
        Password <span className="hint">at least 8 characters</span>
        <input name="password" type="password" required minLength={8} autoComplete="new-password" />
      </label>
      <div className="form-row"><Submit className="btn btn-big">Create account</Submit><Message state={state} /></div>
    </form>
  );
}

export function SignInForm({ next }: { next: string }) {
  const [state, action] = useActionState(signIn, null);
  const [username, setUsername] = useState("");
  return (
    <form action={action} className="form">
      <input type="hidden" name="next" value={next} />
      <label>Username<input name="username" required autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} /></label>
      <label>Password<input name="password" type="password" required autoComplete="current-password" /></label>
      <div className="form-row"><Submit className="btn btn-big">Sign in</Submit><Message state={state} /></div>
    </form>
  );
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-ghost"
      onClick={async () => {
        const value = text.startsWith("/") ? `${location.origin}${text}` : text;
        await navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? "Copied" : label}
    </button>
  );
}

export function Nav({ user }: { user: { login: string; avatar_url: string | null } | null }) {
  const path = usePathname();
  const links = user
    ? [
        ["/home", "Home"],
        ["/squads", "Squads"],
        ["/tracks", "Checklists"],
        ["/revise", "Revise"],
        ["/jobs", "Jobs"],
      ]
    : [];
  return (
    <nav className="nav">
      <Link href={user ? "/home" : "/"} className="brand">
        <span className="brand-mark" aria-hidden />
        {APP_NAME}
      </Link>
      <div className="nav-links">
        {links.map(([href, label]) => (
          <Link key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </div>
      <div className="nav-me">
        {user ? (
          <>
            <Link href={`/u/${user.login}`} className="nav-avatar" aria-label="Your profile">
              {user.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.avatar_url} alt="" width={30} height={30} />
              ) : (
                <span className="avatar avatar-initials" style={{ width: 30, height: 30, fontSize: 13, background: "#2D56B3" }}>
                  {user.login.slice(0, 2).toUpperCase()}
                </span>
              )}
            </Link>
            <Link href="/settings" aria-current={path === "/settings" ? "page" : undefined}>Settings</Link>
          </>
        ) : (
          <Link href="/login" className="btn">Sign in</Link>
        )}
      </div>
    </nav>
  );
}
