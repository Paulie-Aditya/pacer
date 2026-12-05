# Pacer

**Interview prep is a race. Run it with friends.**

Pacer is an open-source tracker for people job hunting together. Sign up with a username, make a squad, link LeetCode and GitHub, and race each other every week across everything that gets you hired:

- **DSA**: LeetCode solves sync automatically (easy 1, medium 3, hard 6)
- **System design (HLD)**: 18 classic design problems and 10 building blocks to check off
- **Low-level design**: 16 machine coding problems and the patterns behind them
- **Core CS**: OOPS, operating systems, DBMS and networks, the theory round many companies still run
- **Interview prep**: mock interviews (both sides of the table), STAR stories, your pitch
- **Job hunt**: every stage of every application, rejections included
- **GitHub**: daily contributions, capped at 5 points a day

Everything you do shows up in your squad's feed. The squad page draws the week as a running track: one lane per person, a finish line at the squad's weekly goal, a crown for last week's winner. The track resets every Monday.

A few things built for crunch time:

- **Interview countdowns.** Add an interview date and your lane shows "Interview in 3d". The squad sees who's under pressure, and your checklists shrink to a plan that fits the days left: essentials for tomorrow, core topics for a few days, everything for a week or more.
- **Target lists.** A squad races through the same LeetCode problems: paste links from wherever you keep your company list, or start with Pacer's own classics list. Solves on a list score a bonus point and the list shows who got each one first.
- **Revision.** Every problem you solve comes back 7, 21 and 60 days later. Solve it again on LeetCode and the sync gives +2.

On top of that: levels, streaks, 17 badges, kudos on each other's work, and a nudge that tells you exactly what would get you past the person just ahead ("7 behind Arjun. A mock interview would get you past.").

## Run it locally

Needs Node 20+.

```bash
git clone https://github.com/Paulie-Aditya/pacer && cd pacer
npm install
cp .env.example .env.local
# set SESSION_SECRET to the output of: openssl rand -hex 32
npm run seed      # optional: a demo squad, invite code DEMO42
npm run dev
```

Open http://localhost:3000 and create an account. After `npm run seed` you can also sign in as `demo-riya`, `demo-arjun`, `demo-meera` or `demo-kabir` with the password `demo-password`.

### Accounts

Accounts are a username and password (scrypt-hashed, 15-minute lockout after 10 wrong tries). GitHub and LeetCode are linked by username in Settings; GitHub counts public contributions.

GitHub sign-in is built but parked. To turn it on, create an OAuth app with the callback URL `<APP_URL>/api/auth/github/callback` and set `GITHUB_LOGIN_ENABLED=1`, `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`. It reads the full contribution calendar (private counts included) with the `read:user` scope. See the note in `lib/session.ts` about mapping GitHub sign-ins onto existing usernames before enabling it.

## Deploy

Pacer is a plain Next.js app with a SQLite-compatible database.

1. Create a database on [Turso](https://turso.tech) (free tier is plenty) and set `DATABASE_URL` (`libsql://...`) and `DATABASE_AUTH_TOKEN`. The schema creates itself on first request.
2. Deploy to Vercel or anywhere that runs Next.js. That's enough to run: without `SESSION_SECRET`, the session key is derived from the database token. Setting your own `SESSION_SECRET` (`openssl rand -hex 32`) is better, and `CRON_SECRET` turns on the scheduled sync.
3. On Vercel, `vercel.json` runs `/api/cron/sync` daily (the Hobby plan's limit) and sends `CRON_SECRET` automatically. For hourly syncs, call `GET /api/cron/sync` with `Authorization: Bearer $CRON_SECRET` from any cron service. Home and squad pages also refresh stale members in the background whenever someone opens them.
4. Open `/api/health` to check which settings are present.

### Host it for free

Pacer runs on SQLite everywhere, so it can cost nothing:

- **Vercel Hobby + Turso free tier** (easiest): Turso is hosted SQLite (libsql). Its free tier (about 5 GB and 10M row writes a month at the time of writing) is far more than a few hundred people logging work every day need. No code changes: set `DATABASE_URL=libsql://...`.
- **One small VM + a SQLite file**: any always-free VM can run `npm run build && npm start` with `DATABASE_URL=file:/data/pacer.db`. Back the file up with `sqlite3 pacer.db ".backup backup.db"` or Litestream.

Serverless hosts like Vercel can't keep a local SQLite file between requests, so use Turso there.

## How scoring stays fair

- LeetCode points are capped by how much your solved counts actually went up, so re-submitting old problems never scores as a new solve. Problems solved before you linked LeetCode don't count.
- A re-solve counts as a revision only if your last solve of that problem was at least 5 days ago, for +2, at most 5 a day.
- Marking a list problem as "solved before" only fixes the list's progress; it scores nothing.
- Logged work (mocks, write-ups, contests) is capped at 40 points a day. Add a proof link and your squad can see it.
- Each job application stage scores once. Deleting an application removes its points.
- A squad's creator can switch it to a **verified race**: only points Pacer pulls from LeetCode and GitHub count, so nobody can type their way to the top. Synced items carry a "✓ synced" tag in the feed either way.
- Weeks reset Monday 00:00 in `TZ_OFFSET_MINUTES` (IST by default) for everyone.

All the point values and checklists live in [`lib/curriculum.ts`](lib/curriculum.ts). That's the easiest place to contribute.

## Project layout

```
app/                 pages and server actions (actions.ts)
app/api/auth/        GitHub OAuth, dev sign-in, sign-out
app/api/cron/sync    hourly LeetCode/GitHub sync
components/          race track, feed, forms
lib/curriculum.ts    tracks, checklists, point values
lib/sync.ts          LeetCode GraphQL and GitHub sync
lib/fun.ts           levels, badges, rival nudges
lib/db.ts            libsql client and schema
lib/partner.ts       the GullyHire offer on the Jobs and Home pages (set PARTNER = null to remove it)
scripts/seed.ts      demo data
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Good first issues: new checklist items, new badges, company-specific prep tracks, Codeforces or GeeksforGeeks sync.

## License

MIT
