// Everything that earns points lives here, so the rules are in one place and
// the same for every squad.

export type TrackId = "dsa" | "hld" | "lld" | "cs" | "prep" | "jobs" | "build";

export const TRACKS: Record<TrackId, { label: string; short: string; color: string }> = {
  dsa: { label: "DSA", short: "DSA", color: "#1F6FEB" },
  hld: { label: "System design (HLD)", short: "HLD", color: "#0E8A6A" },
  lld: { label: "Low-level design", short: "LLD", color: "#7B4CD3" },
  cs: { label: "Core CS", short: "CS", color: "#9A6200" },
  prep: { label: "Interview prep", short: "Prep", color: "#E3672A" },
  jobs: { label: "Job hunt", short: "Jobs", color: "#C93370" },
  build: { label: "GitHub", short: "Code", color: "#3A4357" },
};
export const TRACK_IDS = Object.keys(TRACKS) as TrackId[];

/**
 * Activity kinds Pacer checks itself (pulled from LeetCode and GitHub), as
 * opposed to work members log or tick off by hand. Squads can race on these only.
 */
export const VERIFIED_KINDS = ["lc_solve", "lc_revise", "gh_day"] as const;
export const isVerified = (kind: string) => (VERIFIED_KINDS as readonly string[]).includes(kind);

export const POINTS = {
  leetcode: { Easy: 1, Medium: 3, Hard: 6 } as Record<string, number>,
  githubPerContribution: 1,
  githubDailyCap: 5,
  manualDailyCap: 40,
};

/**
 * Tier decides which crunch plan an item is in: 1 = essentials (interview
 * tomorrow), 2 = core (a few days out), 3 = everything else.
 */
export type Tier = 1 | 2 | 3;
export type ChecklistItem = { id: string; track: TrackId; group: string; title: string; points: number; tier: Tier };

// Titles starting with "!" are essentials and "+" are core; the rest are tier 3.
const items = (track: TrackId, group: string, points: number, titles: string[]): ChecklistItem[] =>
  titles.map((raw) => {
    const tier: Tier = raw.startsWith("!") ? 1 : raw.startsWith("+") ? 2 : 3;
    const title = raw.replace(/^[!+]/, "");
    return {
      id: `${track}:${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}`,
      track,
      group,
      title,
      points,
      tier,
    };
  });

export const CHECKLIST: ChecklistItem[] = [
  ...items("hld", "Building blocks", 5, [
    "+Back-of-the-envelope estimation",
    "!Load balancing",
    "!Caching strategies and invalidation",
    "!SQL vs NoSQL and indexing",
    "+Sharding and partitioning",
    "+Replication and consensus (Raft)",
    "+Consistent hashing",
    "!CAP and consistency models",
    "+Message queues and Kafka",
    "+Rate limiting algorithms",
  ]),
  ...items("hld", "Design problems", 10, [
    "!URL shortener",
    "!Rate limiter",
    "+Distributed key-value store",
    "+Distributed cache",
    "!News feed",
    "!Chat app like WhatsApp",
    "+Notification service",
    "+Ride hailing like Uber",
    "+Video streaming like YouTube",
    "File sync like Dropbox",
    "+Search autocomplete",
    "Web crawler",
    "+Payment system",
    "Ticket booking like BookMyShow",
    "Food delivery like Swiggy",
    "Distributed job scheduler",
    "Metrics and logging pipeline",
    "Real-time leaderboard",
  ]),
  ...items("lld", "Principles and patterns", 3, [
    "!SOLID principles",
    "!Strategy",
    "!Observer",
    "+Factory and builder",
    "+Singleton and its pitfalls",
    "+Decorator",
    "+State",
    "Command",
    "+Concurrency: locks and thread safety",
  ]),
  ...items("lld", "Machine coding problems", 6, [
    "!Parking lot",
    "+Elevator system",
    "!Splitwise",
    "+Movie ticket booking",
    "+Snakes and ladders",
    "Chess",
    "+Tic-tac-toe",
    "!LRU cache",
    "+In-memory rate limiter",
    "Logging framework",
    "+Vending machine",
    "Library management",
    "Cab booking",
    "In-memory file system",
    "+Pub-sub message queue",
    "Hotel booking",
  ]),
  ...items("dsa", "Patterns you can solve mediums in", 4, [
    "!Arrays and hashing",
    "!Two pointers",
    "!Sliding window",
    "+Stack and monotonic stack",
    "!Binary search, including on the answer",
    "+Linked lists",
    "!Trees and BST",
    "Tries",
    "+Heaps and priority queues",
    "+Backtracking",
    "!Graphs: BFS and DFS",
    "+Topological sort",
    "+Union-find",
    "Shortest paths",
    "+Intervals",
    "+Greedy",
    "!1-D dynamic programming",
    "+2-D dynamic programming",
    "Bit manipulation",
    "Segment tree and Fenwick tree",
  ]),
  ...items("cs", "Object-oriented programming", 3, [
    "!Classes, objects and the four pillars",
    "!Overloading vs overriding",
    "+Abstract classes vs interfaces",
    "+Composition vs inheritance",
    "+Constructors, destructors and copying",
    "+Access modifiers and encapsulation",
    "Virtual functions and vtables",
    "Exceptions and error handling",
  ]),
  ...items("cs", "Operating systems", 3, [
    "!Processes vs threads",
    "!CPU scheduling algorithms",
    "!Deadlocks: conditions, prevention, avoidance",
    "!Mutexes, semaphores and critical sections",
    "+Producer-consumer, readers-writers, dining philosophers",
    "+Paging, segmentation and virtual memory",
    "+Page replacement: FIFO, LRU, optimal",
    "+Context switches and system calls",
    "Thrashing and the working set",
    "File systems and inodes",
    "Inter-process communication",
  ]),
  ...items("cs", "DBMS", 3, [
    "!Normalisation from 1NF to BCNF",
    "!ACID and transactions",
    "!Joins, GROUP BY and subqueries",
    "!Indexes: B+ trees and hash indexes",
    "+Isolation levels and their anomalies",
    "+Locking and MVCC",
    "+Keys and ER modelling",
    "+Nth-highest-salary style queries",
    "Query plans and EXPLAIN",
    "Recovery: write-ahead logs and checkpoints",
    "Views, triggers and stored procedures",
  ]),
  ...items("cs", "Computer networks", 3, [
    "!OSI and TCP/IP layers",
    "!TCP vs UDP",
    "!What happens when you type a URL",
    "!HTTP, HTTPS and the TLS handshake",
    "+DNS resolution",
    "+TCP handshake, flow and congestion control",
    "+IP addressing, subnets and CIDR",
    "+HTTP/1.1 vs HTTP/2 vs HTTP/3",
    "+WebSockets, polling and server-sent events",
    "ARP, DHCP and NAT",
    "Routing: distance vector and link state",
  ]),
  ...items("prep", "Stories and pitch", 4, [
    "!Tell-me-about-yourself pitch",
    "!Story: a conflict you resolved",
    "+Story: a failure and what changed",
    "+Story: ownership beyond your role",
    "+Story: shipping under a tight deadline",
    "!Deep dive on your best project",
    "!Questions to ask interviewers",
  ]),
  ...items("prep", "Materials", 4, [
    "Resume reviewed by someone else",
    "LinkedIn profile updated",
    "Target company list of 20+",
    "+Salary negotiation plan",
  ]),
];

export const CHECKLIST_BY_ID = new Map(CHECKLIST.map((i) => [i.id, i]));

// ---------- Crunch plans: shrink the checklists to fit the days you have ----------

export const PLANS = [
  { id: "essentials", label: "Essentials", fits: "1 day", maxTier: 1 },
  { id: "core", label: "Core", fits: "3 to 6 days", maxTier: 2 },
  { id: "all", label: "Everything", fits: "a week or more", maxTier: 3 },
] as const;
export type PlanId = (typeof PLANS)[number]["id"];

export function planForDays(days: number): PlanId {
  return days <= 1 ? "essentials" : days <= 6 ? "core" : "all";
}

// ---------- Revision: re-solving an old problem on LeetCode ----------

export const REVISION = {
  points: 2,
  dailyCap: 5,
  /** Days until the next revision is due, after the 1st, 2nd and 3rd solve. Then it leaves the queue. */
  intervals: [7, 21, 60],
  /** A re-solve counts as a revision only if the last solve was at least this many days ago. */
  minGapDays: 5,
  /** Extra points for a fresh solve that's on one of your squads' target lists. */
  listBonus: 1,
};

export type LogType = { id: string; track: TrackId; label: string; points: number };

export const LOG_TYPES: LogType[] = [
  { id: "contest", track: "dsa", label: "Took part in a contest", points: 6 },
  { id: "offsite", track: "dsa", label: "Solved a problem off LeetCode", points: 2 },
  { id: "hld_writeup", track: "hld", label: "Wrote up a system design", points: 8 },
  { id: "hld_read", track: "hld", label: "Read an engineering blog or paper", points: 3 },
  { id: "lld_code", track: "lld", label: "Coded a low-level design", points: 6 },
  { id: "cs_quiz", track: "cs", label: "Took a Core CS quiz or mock", points: 3 },
  { id: "mock_candidate", track: "prep", label: "Mock interview as the candidate", points: 8 },
  { id: "mock_interviewer", track: "prep", label: "Mock interview as the interviewer", points: 6 },
  { id: "study", track: "prep", label: "Focused study hour", points: 2 },
  { id: "referral", track: "jobs", label: "Asked for a referral", points: 2 },
  { id: "network", track: "jobs", label: "Networking call", points: 3 },
  { id: "ship", track: "build", label: "Shipped a project or feature", points: 10 },
];
export const LOG_TYPES_BY_ID = new Map(LOG_TYPES.map((t) => [t.id, t]));

export const JOB_STATUSES = [
  { id: "wishlist", label: "Wishlist", points: 0, verb: "Added to wishlist" },
  { id: "applied", label: "Applied", points: 2, verb: "Applied to" },
  { id: "oa", label: "Online assessment", points: 4, verb: "Got an online assessment from" },
  { id: "interview", label: "Interviewing", points: 6, verb: "Landed interviews with" },
  { id: "offer", label: "Offer", points: 25, verb: "Got an offer from" },
  { id: "rejected", label: "Rejected", points: 1, verb: "Closed out" },
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number]["id"];
export const JOB_STATUS_BY_ID = new Map<string, (typeof JOB_STATUSES)[number]>(
  JOB_STATUSES.map((s) => [s.id, s]),
);
