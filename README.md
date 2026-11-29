# Commit Log

A full-stack analytics tool that turns any public GitHub profile into a visual breakdown of coding habits — peak activity hours, commit streaks, language usage, and long-term activity trends.

**Live demo:** https://commit-log.onrender.com (free Render instance: the first request after idle takes about a minute to wake)
**Repo:** github.com/Aryadeep2116/GIT_ANALYZER

![Commit Log Screenshot](docs/screenshot.png)

---

## Why I built this

I wanted a project that went beyond CRUD and actually involved processing real-world data at scale — parsing raw commit timestamps into meaningful patterns, handling third-party API constraints (rate limits, partial data), and presenting it in a way that's genuinely useful, not just a demo.

## What it does

Enter any public GitHub username and get:
- Peak coding hour and day of the week
- Current commit streak
- Language usage breakdown across repositories
- 6-month commit activity trend
- A "developer archetype" (Early Bird / Night Owl / etc.) based on activity patterns

## Tech stack

**Frontend:** React, Vite, Recharts
**Backend:** Node.js, Express
**Data source:** GitHub REST API

## Architecture

```
├── backend/
│   ├── server.js          # API layer — request handling, caching, error responses
│   ├── githubService.js   # GitHub API integration
│   └── analyzer.js        # Core analysis engine
└── frontend/
    └── src/App.jsx         # UI + data visualization
```

I kept data-fetching and analysis logic in separate modules (`githubService.js` vs `analyzer.js`) rather than mixing them — made it much easier to test the analysis logic independently of network calls, and to swap data sources later without touching the analysis code.

## Engineering decisions worth noting

- **Parallelized API calls** with `Promise.all` across repositories instead of fetching sequentially, cutting fetch time significantly for multi-repo profiles
- **In-memory caching** with a 10-minute TTL to avoid redundant calls against GitHub's rate limit on repeat lookups
- **Explicit handling of GitHub's edge cases** — 403 rate-limit responses, 202 "stats still computing" responses, and 404s all return meaningful errors instead of crashing
- **Stateless design** — no database, no auth required for the core flow, which keeps the app simple to deploy and reason about

## Running locally

```bash
# backend
cd backend
npm install
npm run dev

# frontend (separate terminal)
cd frontend
npm install
npm run dev
```

Add a GitHub personal access token to `backend/.env` (see `.env.example`) to raise the API rate limit from 60 to 5,000 requests/hour.

## What I'd add next

- Persist historical snapshots to show trend-over-time across visits (currently computed fresh each time)
- OAuth support to analyze private repos
- Side-by-side comparison mode for two profiles
