const axios = require("axios");

// Authenticated requests get 5000 req/hr instead of GitHub's default 60/hr,
// so GITHUB_TOKEN is optional but strongly recommended in production.
const github = axios.create({
  baseURL: "https://api.github.com",
  headers: {
    Accept: "application/vnd.github+json",
    ...(process.env.GITHUB_TOKEN && {
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
    }),
  },
});

// Rate-limit errors must propagate (not be swallowed as empty data) so the
// server never caches a partial result.
function rethrowIfRateLimited(err) {
  const r = err.response;
  if (r && (r.status === 429 || (r.status === 403 && r.headers?.["x-ratelimit-remaining"] === "0"))) throw err;
}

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

async function getUserRepos(username) {
  const { data } = await github.get(`/users/${username}/repos`, {
    params: { per_page: 100, sort: "pushed", direction: "desc" },
  });
  // Forks are excluded — only original work should count toward the analysis
  return data.filter((repo) => !repo.fork);
}

// Weekly commit counts for the trailing year. GitHub occasionally returns
// 202 with an empty body while it computes stats server-side, so this
// normalizes that case to an empty array instead of letting it bubble up.
async function getRepoCommitActivity(username, repoName) {
  try {
    const { data } = await github.get(
      `/repos/${username}/${repoName}/stats/commit_activity`
    );
    return Array.isArray(data) ? data : [];
  } catch (err) {
    rethrowIfRateLimited(err);
    return [];
  }
}

// Capped at 100 commits/repo to keep requests within GitHub's rate limit
// while still giving enough data for hour/day pattern analysis.
async function getRepoCommits(username, repoName) {
  try {
    const { data } = await github.get(
      `/repos/${username}/${repoName}/commits`,
      { params: { per_page: 100, author: username } }
    );
    return data;
  } catch (err) {
    rethrowIfRateLimited(err);
    return [];
  }
}

// Returns bytes of code per language, e.g. { JavaScript: 45000, CSS: 12000 }
async function getRepoLanguages(username, repoName) {
  try {
    const { data } = await github.get(
      `/repos/${username}/${repoName}/languages`
    );
    return data;
  } catch (err) {
    rethrowIfRateLimited(err);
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
