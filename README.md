# Commit Log — Git Commit Analyzer ("Developer Wrapped")

Enter any public GitHub username and get a visual breakdown of their coding
habits: most active hour/day, language breakdown, current commit streak,
and a 6-month activity trend — like Spotify Wrapped, for developers.

## How it works (the actual idea, in plain terms)

1. User types a GitHub username into the frontend.
2. Backend calls **GitHub's public REST API** to pull:
   - Profile info
   - Their most recently active repos (top 8, to stay within rate limits)
   - Commit history, language bytes, and weekly commit activity for each repo
3. Backend **processes** this raw data (see `backend/analyzer.js`):
   - Groups commits by hour of day → finds peak coding hour
   - Groups commits by day of week → finds peak coding day
   - Aggregates language bytes across repos → percentage breakdown
   - Walks commit dates to compute a consecutive-day streak
   - Flattens 52-week commit_activity data into a trend line
4. Frontend (`frontend/src/App.jsx`) renders this as bar/pie/line charts
   using Recharts, styled as a terminal/git-diff themed dashboard.

No database, no login required — this is a stateless, on-demand analysis
tool with a simple 10-minute in-memory cache to avoid re-hitting GitHub's
rate limit for repeat lookups of the same user.

## Project structure

```
git-analyzer/
├── backend/
│   ├── server.js          # Express server, main /api/analyze/:username route
│   ├── githubService.js   # All raw GitHub API calls live here
│   ├── analyzer.js        # All data-processing/analysis logic lives here
│   ├── package.json
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── App.jsx         # UI + charts
    │   ├── main.jsx
    │   └── index.css       # design tokens (terminal/diff theme)
    ├── index.html
    ├── vite.config.js
    └── package.json
```

## Running it locally

**Backend:**
```bash
cd backend
npm install
cp .env.example .env      # optional: add a GITHUB_TOKEN to raise rate limit
npm run dev                # or: npm start
```
Runs on http://localhost:5000

**Frontend (separate terminal):**
```bash
cd frontend
npm install
npm run dev
```
Runs on http://localhost:5173 and proxies `/api` calls to the backend.

Open http://localhost:5173, type a GitHub username (try your own, or a
well-known one like `gaearon`), and hit Run.

## Why a GITHUB_TOKEN matters

Unauthenticated GitHub API calls are capped at 60 requests/hour per IP.
Each analyzed user costs ~1 + (8 repos × 3 calls) = ~25 requests, so you'll
hit the limit fast without a token. A free personal access token (no scopes
needed for public data) raises this to 5000/hour. Generate one at
GitHub → Settings → Developer Settings → Personal Access Tokens.

## Deploying it (so you have a live link for your resume/LinkedIn)

- **Backend:** Render, Railway, or Fly.io (all have free tiers) — set
  `GITHUB_TOKEN` as an environment variable there.
- **Frontend:** Vercel or Netlify — set the API base URL to your deployed
  backend URL instead of the local proxy.

## How to talk about this in an interview

- **Problem:** Developers have no easy way to see their own coding patterns
  or show them off in a portfolio-friendly way.
- **What you built:** A full-stack app that aggregates and analyzes a
  GitHub user's public activity into visual insights, using only the
  GitHub REST API — no scraping, no database.
- **Interesting engineering decisions to mention:**
  - Parallelized API calls with `Promise.all` per repo to reduce latency
    instead of fetching sequentially
  - In-memory caching with TTL to reduce redundant external API calls
  - Handled GitHub's rate-limiting (403) and "still computing stats" (202)
    edge cases explicitly rather than letting them crash the app
  - Cleanly separated **data-fetching** (`githubService.js`) from
    **business logic/analysis** (`analyzer.js`) — a real separation of
    concerns pattern, not just "fetch and dump raw data to the UI"
- **What you'd improve with more time:** persist results in a database to
  build historical trends across visits, add OAuth so it works for private
  repos too, and add comparison mode (two usernames side by side).
