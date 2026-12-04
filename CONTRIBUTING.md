# Contributing to Pacer

Thanks for helping. A few things keep the project easy to work on:

- **Run it first.** `npm install`, copy `.env.example` to `.env.local`, set `SESSION_SECRET`, `npm run seed`, `npm run dev`.
- **Check the build.** `npm run build` must pass, including TypeScript.
- **Scoring changes need a reason.** Points decide who wins a squad's week, so explain in the PR why a value should change. Keep all values in `lib/curriculum.ts`.
- **Respect privacy.** Pacer stores as little as it can. Don't add new GitHub OAuth scopes or new personal data without discussing it in an issue first.
- **Write UI copy plainly.** Sentence case, active verbs, say what a button does.

Ideas that would land well:

- More sync sources: Codeforces, CodeChef, GeeksforGeeks, AtCoder
- Company-specific checklists (e.g. "Amazon leadership principles")
- Weekly recap emails or a Discord/Slack webhook for squads
- Head-to-head challenges between two squad members
