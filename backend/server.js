require("dotenv").config();
const express = require("express");
const cors = require("cors");

const {
  getUserProfile,
  getUserRepos,
  getRepoCommitActivity,
  getRepoCommits,
  getRepoLanguages,
} = require("./githubService");

const {
  getMostActiveHour,
  getMostActiveDay,
  aggregateLanguages,
  calculateStreak,
  getActivityTrend,
  getDeveloperArchetype,
  resolveTimeZone,
} = require("./analyzer");

const app = express();
app.use(cors());
app.use(express.json());

// In-memory cache of the RAW GitHub data per username. The analysis (hours,
// weekdays, streak) is computed per request from this, so changing the time
// zone never costs another GitHub call. Fresh for 15 min; if GitHub rate-limits
// us, stale data (up to 6 h old) is served instead of an error.
const cache = new Map();
const FRESH_MS = 15 * 60 * 1000;
const STALE_OK_MS = 6 * 60 * 60 * 1000;

async function fetchRaw(username) {
  const profile = await getUserProfile(username);
  const repos = await getUserRepos(username);

  // Limit to the 8 most recently active repos to stay within GitHub's
  // unauthenticated rate limit (60 req/hr). Each repo costs ~3 API calls.
  const topRepos = repos.slice(0, 8);

  const repoData = await Promise.all(
    topRepos.map(async (repo) => {
      const [commits, languages, commitActivity] = await Promise.all([
        getRepoCommits(username, repo.name),
        getRepoLanguages(username, repo.name),
        getRepoCommitActivity(username, repo.name),
      ]);
      return { repo, commits, languages, commitActivity };
    })
  );
  return { profile, repoData, timestamp: Date.now() };
}

function analyze(raw, tz, stale = false) {
  const { profile, repoData } = raw;
  const allCommits = repoData.flatMap((r) => r.commits);
  const allLanguages = repoData.map((r) => r.languages);
  const allCommitActivity = repoData.map((r) => r.commitActivity);

  const { hourCounts, mostActiveHour } = getMostActiveHour(allCommits, tz);
  const { dayCounts, dayNames, mostActiveDay } = getMostActiveDay(allCommits, tz);
  const languageBreakdown = aggregateLanguages(allLanguages);
  const streak = calculateStreak(allCommits, tz);
  const activityTrend = getActivityTrend(allCommitActivity);
  const archetype = getDeveloperArchetype(mostActiveHour);

  return {
    profile,
    stats: {
      totalReposAnalyzed: repoData.length,
      totalCommitsAnalyzed: allCommits.length,
      currentStreak: streak,
      timeZone: tz,
      mostActiveHour,
      mostActiveDay,
      archetype,
      dataFetchedAt: new Date(raw.timestamp).toISOString(),
      dataStale: stale, // true when older cached data is served because GitHub rate-limited us
    },
    charts: {
      hourCounts, // for a bar chart: commits by hour of day
      dayCounts,  // for a bar chart: commits by day of week
      dayNames,
      languageBreakdown, // for a pie chart
      activityTrend,     // for a line chart over time
    },
  };
}

function isRateLimited(err) {
  const r = err.response;
  if (!r) return false;
  return r.status === 429 || (r.status === 403 && r.headers?.["x-ratelimit-remaining"] === "0");
}

app.get("/api/analyze/:username", async (req, res) => {
  const { username } = req.params;
  // All hour/day/streak maths use this IANA zone (default UTC), echoed back in stats.timeZone
  const tz = resolveTimeZone(req.query.tz);
  const key = username.toLowerCase();

  let servedStale = false;
  let raw = cache.get(key);
  const isFresh = raw && Date.now() - raw.timestamp < FRESH_MS;

  if (!isFresh) {
    try {
      raw = await fetchRaw(username);
      cache.set(key, raw);
    } catch (err) {
      if (err.response?.status === 404) {
        return res.status(404).json({ error: "GitHub user not found" });
      }
      if (isRateLimited(err)) {
        const resetHeader = err.response.headers?.["x-ratelimit-reset"];
        const resetAt = resetHeader ? new Date(Number(resetHeader) * 1000).toISOString() : null;
        console.log("GitHub rate limit hit; x-ratelimit-reset =", resetHeader || "none");
        const stale = cache.get(key);
        if (stale && Date.now() - stale.timestamp < STALE_OK_MS) {
          raw = stale; // serve older data rather than an error
          servedStale = true;
        } else {
          return res.status(429).json({
            error: "GitHub API rate limit hit (shared limit, no token configured).",
            resetAt,
          });
        }
      } else {
        console.error(err.message);
        return res.status(500).json({ error: "Something went wrong analyzing this profile" });
      }
    }
  }

  res.json(analyze(raw, tz, servedStale));
});

// Serve the built React app in production (single-service deploy)
const path = require("path");
const distDir = path.join(__dirname, "..", "frontend", "dist");
app.use(express.static(distDir));
app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(distDir, "index.html")));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
