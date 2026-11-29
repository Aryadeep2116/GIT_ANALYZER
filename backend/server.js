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

// Simple in-memory cache so repeat requests for the same username
// don't re-hit GitHub's rate limit within 10 minutes.
const cache = new Map();
const CACHE_TTL_MS = 10 * 60 * 1000;

app.get("/api/analyze/:username", async (req, res) => {
  const { username } = req.params;
  // All hour/day/streak maths use this IANA zone (default UTC), echoed back in stats.timeZone
  const tz = resolveTimeZone(req.query.tz);
  const cacheKey = `${username.toLowerCase()}|${tz}`;

  // Serve from cache if fresh
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return res.json(cached.data);
  }

  try {
    // 1. Get profile + repo list
    const profile = await getUserProfile(username);
    const repos = await getUserRepos(username);

    // Limit to the 8 most recently active repos to stay within GitHub's
    // unauthenticated rate limit (60 req/hr). Each repo costs ~3 API calls.
    const topRepos = repos.slice(0, 8);

    // 2. Fetch commits, languages, and activity for each repo in parallel
    const repoDataPromises = topRepos.map(async (repo) => {
      const [commits, languages, commitActivity] = await Promise.all([
        getRepoCommits(username, repo.name),
        getRepoLanguages(username, repo.name),
        getRepoCommitActivity(username, repo.name),
      ]);
      return { repo, commits, languages, commitActivity };
    });

    const repoData = await Promise.all(repoDataPromises);

    // 3. Flatten data across all repos for analysis
    const allCommits = repoData.flatMap((r) => r.commits);
    const allLanguages = repoData.map((r) => r.languages);
    const allCommitActivity = repoData.map((r) => r.commitActivity);

    // 4. Run analysis
    const { hourCounts, mostActiveHour } = getMostActiveHour(allCommits, tz);
    const { dayCounts, dayNames, mostActiveDay } = getMostActiveDay(allCommits, tz);
    const languageBreakdown = aggregateLanguages(allLanguages);
    const streak = calculateStreak(allCommits, tz);
    const activityTrend = getActivityTrend(allCommitActivity);
    const archetype = getDeveloperArchetype(mostActiveHour);

    const result = {
      profile,
      stats: {
        totalReposAnalyzed: topRepos.length,
        totalCommitsAnalyzed: allCommits.length,
        currentStreak: streak,
        timeZone: tz,
        mostActiveHour,
        mostActiveDay,
        archetype,
      },
      charts: {
        hourCounts, // for a bar chart: commits by hour of day
        dayCounts,  // for a bar chart: commits by day of week
        dayNames,
        languageBreakdown, // for a pie chart
        activityTrend,     // for a line chart over time
      },
    };

    cache.set(cacheKey, { data: result, timestamp: Date.now() });
    res.json(result);
  } catch (err) {
    if (err.response?.status === 404) {
      return res.status(404).json({ error: "GitHub user not found" });
    }
    if (err.response?.status === 403) {
      return res
        .status(429)
        .json({ error: "GitHub API rate limit hit. Try again in a few minutes, or add a GITHUB_TOKEN." });
    }
    console.error(err.message);
    res.status(500).json({ error: "Something went wrong analyzing this profile" });
  }
});


// Serve the built React app in production (single-service deploy)
const path = require("path");
const distDir = path.join(__dirname, "..", "frontend", "dist");
app.use(express.static(distDir));
app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(distDir, "index.html")));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
