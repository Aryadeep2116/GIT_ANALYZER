const axios = require("axios");

// GitHub API client. If you set GITHUB_TOKEN in .env, rate limit goes from
// 60 requests/hour (unauthenticated) to 5000/hour (authenticated).
// Get a token: GitHub -> Settings -> Developer Settings -> Personal Access Tokens (no scopes needed for public data)
const github = axios.create({
  baseURL: "https://api.github.com",
  headers: {
    Accept: "application/vnd.github+json",
    ...(process.env.GITHUB_TOKEN && {
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
    }),
  },
});

// Step 1: Get basic profile info
async function getUserProfile(username) {
  const { data } = await github.get(`/users/${username}`);
  return {
    login: data.login,
    name: data.name,
    avatar: data.avatar_url,
    bio: data.bio,
    followers: data.followers,
    following: data.following,
    publicRepos: data.public_repos,
    createdAt: data.created_at,
  };
}

// Step 2: Get all public repos (sorted by most recently pushed)
async function getUserRepos(username) {
  const { data } = await github.get(`/users/${username}/repos`, {
    params: { per_page: 100, sort: "pushed", direction: "desc" },
  });
  // Ignore forks — we only care about original work
  return data.filter((repo) => !repo.fork);
}

// Step 3: For each repo, get commit activity (weekly commit counts for the last year)
// GitHub gives us 52 weeks of data per repo via the stats/commit_activity endpoint
async function getRepoCommitActivity(username, repoName) {
  try {
    const { data } = await github.get(
      `/repos/${username}/${repoName}/stats/commit_activity`
    );
    // This endpoint sometimes returns 202 (still computing on GitHub's side) with empty body
    return Array.isArray(data) ? data : [];
  } catch (err) {
    return []; // repo might be empty or stats unavailable
  }
}

// Step 4: Get actual commit list (for hour-of-day / day-of-week analysis)
// We limit to last 100 commits per repo to stay within rate limits
async function getRepoCommits(username, repoName) {
  try {
    const { data } = await github.get(
      `/repos/${username}/${repoName}/commits`,
      { params: { per_page: 100, author: username } }
    );
    return data;
  } catch (err) {
    return [];
  }
}

// Step 5: Get language breakdown for a repo (bytes of code per language)
async function getRepoLanguages(username, repoName) {
  try {
    const { data } = await github.get(
      `/repos/${username}/${repoName}/languages`
    );
    return data; // e.g. { JavaScript: 45000, CSS: 12000 }
  } catch (err) {
    return {};
  }
}

module.exports = {
  getUserProfile,
  getUserRepos,
  getRepoCommitActivity,
  getRepoCommits,
  getRepoLanguages,
};
