// Core analysis engine — transforms raw GitHub API responses into the
// derived stats the frontend renders (peak activity, streaks, trends).

// Finds which hour of the day (0-23) has the highest commit count
function getMostActiveHour(commits) {
  const hourCounts = new Array(24).fill(0);

  commits.forEach((commit) => {
    const dateStr = commit.commit?.author?.date;
    if (!dateStr) return;
    const hour = new Date(dateStr).getHours();
    hourCounts[hour]++;
  });

  const maxCount = Math.max(...hourCounts);
  const mostActiveHour = hourCounts.indexOf(maxCount);

  return { hourCounts, mostActiveHour, maxCount };
}

// Finds which day of the week (Sun-Sat) has the highest commit count
function getMostActiveDay(commits) {
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const dayCounts = new Array(7).fill(0);

  commits.forEach((commit) => {
    const dateStr = commit.commit?.author?.date;
    if (!dateStr) return;
    const day = new Date(dateStr).getDay();
    dayCounts[day]++;
  });

  const maxCount = Math.max(...dayCounts);
  const mostActiveDay = dayNames[dayCounts.indexOf(maxCount)];

  return { dayNames, dayCounts, mostActiveDay };
}

// Combines language byte-counts across all analyzed repos into one
// aggregate percentage breakdown
function aggregateLanguages(reposLanguages) {
  // reposLanguages = array of { JavaScript: 4000, CSS: 1200 } objects, one per repo
  const totals = {};

  reposLanguages.forEach((langObj) => {
    Object.entries(langObj).forEach(([lang, bytes]) => {
      totals[lang] = (totals[lang] || 0) + bytes;
    });
  });

  const totalBytes = Object.values(totals).reduce((a, b) => a + b, 0);

  // Convert to percentage and sort descending
  const breakdown = Object.entries(totals)
    .map(([lang, bytes]) => ({
      language: lang,
      percentage: totalBytes > 0 ? +((bytes / totalBytes) * 100).toFixed(1) : 0,
    }))
    .sort((a, b) => b.percentage - a.percentage);

  return breakdown;
}

// Computes the current commit streak — consecutive days with at least
// one commit, walking backward from the most recent commit date
function calculateStreak(commits) {
  if (commits.length === 0) return 0;

  // Get unique dates (YYYY-MM-DD) the user committed on
  const commitDates = new Set(
    commits
      .map((c) => c.commit?.author?.date)
      .filter(Boolean)
      .map((d) => d.split("T")[0])
  );

  const sortedDates = [...commitDates].sort().reverse(); // most recent first
  if (sortedDates.length === 0) return 0;

  let streak = 1;
  let current = new Date(sortedDates[0]);

  for (let i = 1; i < sortedDates.length; i++) {
    const prev = new Date(sortedDates[i]);
    const diffDays = Math.round((current - prev) / (1000 * 60 * 60 * 24));

    if (diffDays === 1) {
      streak++;
      current = prev;
    } else if (diffDays > 1) {
      break; // streak broken
    }
  }

  return streak;
}

// Flattens weekly commit_activity data across all repos into a single
// chronological trend line, used to show activity direction over time
function getActivityTrend(commitActivityPerRepo) {
  // Each repo gives 52 weeks: [{ week: unixTimestamp, total: commitCount }, ...]
  const weeklyTotals = {};

  commitActivityPerRepo.forEach((weeks) => {
    weeks.forEach((w) => {
      if (!w || typeof w.week === "undefined") return;
      weeklyTotals[w.week] = (weeklyTotals[w.week] || 0) + w.total;
    });
  });

  return Object.entries(weeklyTotals)
    .map(([week, total]) => ({
      date: new Date(Number(week) * 1000).toISOString().split("T")[0],
      commits: total,
    }))
    .sort((a, b) => new Date(a.date) - new Date(b.date));
}

// Maps peak activity hour to a developer "archetype" label
function getDeveloperArchetype(mostActiveHour) {
  if (mostActiveHour >= 5 && mostActiveHour < 11) return "Early Bird 🌅";
  if (mostActiveHour >= 11 && mostActiveHour < 17) return "Daytime Grinder ☀️";
  if (mostActiveHour >= 17 && mostActiveHour < 22) return "Evening Coder 🌆";
  return "Night Owl 🦉";
}

module.exports = {
  getMostActiveHour,
  getMostActiveDay,
  aggregateLanguages,
  calculateStreak,
  getActivityTrend,
  getDeveloperArchetype,
};
