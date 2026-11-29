import React, { useState } from "react";
import axios from "axios";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line,
} from "recharts";

const PALETTE = ["#4ade80", "#f0b429", "#60a5fa", "#f87171", "#a78bfa", "#2dd4bf", "#fb923c"];

export default function App() {
  const [username, setUsername] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const [tz, setTz] = useState(browserTz);
  const tzOptions = [...new Set([browserTz, "UTC", "Asia/Kolkata", "Europe/London", "America/New_York", "America/Los_Angeles"])];

  async function handleAnalyze(e, tzOverride) {
    if (e) e.preventDefault();
    if (!username.trim()) return;
    const useTz = tzOverride || tz;
    setLoading(true);
    setError("");
    setData(null);
    try {
      const res = await axios.get(`/api/analyze/${encodeURIComponent(username.trim())}`, { params: { tz: useTz } });
      setData(res.data);
    } catch (err) {
      const d = err.response?.data;
      let msg = d?.error || "Something went wrong. Try again.";
      if (d?.resetAt) {
        const t = new Date(d.resetAt).toLocaleTimeString("en-US", { timeZone: useTz, hour: "2-digit", minute: "2-digit" });
        msg += ` GitHub says it resets at ${t} (${useTz}).`;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div style={styles.terminalDot}>
          <span style={{ background: "#f87171" }} />
          <span style={{ background: "#f0b429" }} />
          <span style={{ background: "#4ade80" }} />
        </div>
        <h1 style={styles.title}>
          commit<span style={{ color: "var(--del)" }}>--log</span>
        </h1>
        <p style={styles.subtitle}>A developer's year, told through their commits.</p>
      </header>

      <form onSubmit={handleAnalyze} style={styles.form}>
        <span style={styles.prompt}>$ analyze</span>
        <input
          style={styles.input}
          placeholder="github-username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
        <button style={styles.button} disabled={loading}>
          {loading ? "running..." : "run"}
        </button>
      </form>

      {tz && (
        <p style={styles.hint}>
          // times shown in{" "}
          <select
            value={tz}
            onChange={(e) => { setTz(e.target.value); if (data) handleAnalyze(null, e.target.value); }}
            style={{ background: "transparent", color: "var(--text-dim)", fontFamily: "var(--mono)", border: "1px solid #232936", borderRadius: 4 }}
          >
            {tzOptions.map((z) => (<option key={z} value={z}>{z}</option>))}
          </select>
        </p>
      )}

      {error && <p style={styles.error}>✗ {error}</p>}

      {data && <Results data={data} />}

      {!data && !loading && !error && (
        <p style={styles.hint}>// enter any public GitHub username to begin</p>
      )}
    </div>
  );
}

function Results({ data }) {
  const { profile, stats, charts } = data;

  const hourData = charts.hourCounts.map((count, hour) => ({ hour: `${hour}h`, commits: count }));
  const dayData = charts.dayCounts.map((count, i) => ({ day: charts.dayNames[i], commits: count }));
  const langData = charts.languageBreakdown.slice(0, 6);
  const trendData = charts.activityTrend.slice(-26); // last 26 weeks

  return (
    <div style={styles.results}>
      {/* Profile card */}
      <div style={styles.profileCard}>
        <img src={profile.avatar} alt={profile.login} style={styles.avatar} />
        <div>
          <h2 style={{ margin: 0 }}>{profile.name || profile.login}</h2>
          <p style={{ margin: "4px 0", color: "var(--text-dim)" }}>@{profile.login}</p>
          <p style={{ margin: 0, color: "var(--amber)", fontFamily: "var(--mono)" }}>
            {stats.archetype}
          </p>
        </div>
      </div>

      <p style={styles.hint}>
        // data fetched {new Date(stats.dataFetchedAt).toLocaleString("en-US", { timeZone: stats.timeZone, hour: "2-digit", minute: "2-digit", month: "short", day: "numeric" })} ({stats.timeZone})
        {stats.dataStale ? " - older data: GitHub rate limit reached, try again later for fresh numbers" : ""}
      </p>

      {/* Stat tiles */}
      <div style={styles.statGrid}>
        <StatTile label="current streak" value={`${stats.currentStreak}d`} accent="var(--add)" />
        <StatTile label="commits analyzed" value={stats.totalCommitsAnalyzed} accent="var(--amber)" />
        <StatTile label="repos analyzed" value={stats.totalReposAnalyzed} accent="#60a5fa" />
        <StatTile label="most active day" value={stats.mostActiveDay} accent="#f87171" />
      </div>

      {/* Charts */}
      <ChartPanel title={`commits by hour of day (${stats.timeZone})`}>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={hourData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#232936" />
            <XAxis dataKey="hour" stroke="#8b96a5" fontSize={11} interval={2} />
            <YAxis stroke="#8b96a5" fontSize={11} />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar dataKey="commits" fill="#4ade80" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartPanel>

      <ChartPanel title={`commits by day of week (${stats.timeZone})`}>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={dayData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#232936" />
            <XAxis dataKey="day" stroke="#8b96a5" fontSize={11} />
            <YAxis stroke="#8b96a5" fontSize={11} />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar dataKey="commits" fill="#f0b429" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartPanel>

      <ChartPanel title="language breakdown">
        <ResponsiveContainer width="100%" height={260}>
          <PieChart>
            <Pie data={langData} dataKey="percentage" nameKey="language" outerRadius={90} label={(d) => `${d.language} ${d.percentage}%`}>
              {langData.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} />
          </PieChart>
        </ResponsiveContainer>
      </ChartPanel>

      <ChartPanel title="activity trend (last 26 weeks)">
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={trendData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#232936" />
            <XAxis dataKey="date" stroke="#8b96a5" fontSize={10} interval={4} />
            <YAxis stroke="#8b96a5" fontSize={11} />
            <Tooltip contentStyle={tooltipStyle} />
            <Line type="monotone" dataKey="commits" stroke="#4ade80" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </ChartPanel>
    </div>
  );
}

function StatTile({ label, value, accent }) {
  return (
    <div style={{ ...styles.statTile, borderColor: accent }}>
      <div style={{ fontSize: 26, fontFamily: "var(--mono)", fontWeight: 700, color: accent }}>{value}</div>
      <div style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 4 }}>{label}</div>
    </div>
  );
}

function ChartPanel({ title, children }) {
  return (
    <div style={styles.panel}>
      <p style={styles.panelTitle}>{title}</p>
      {children}
    </div>
  );
}

const tooltipStyle = { background: "#12161f", border: "1px solid #232936", borderRadius: 6, fontFamily: "var(--mono)", fontSize: 12 };

const styles = {
  page: { maxWidth: 880, margin: "0 auto", padding: "48px 20px 80px" },
  header: { textAlign: "center", marginBottom: 36 },
  terminalDot: { display: "inline-flex", gap: 6, marginBottom: 16 },
  title: { fontFamily: "var(--mono)", fontSize: 40, fontWeight: 800, margin: 0, letterSpacing: -1 },
  subtitle: { color: "var(--text-dim)", marginTop: 8 },
  form: { display: "flex", alignItems: "center", gap: 10, background: "var(--panel)", border: "1px solid var(--panel-border)", borderRadius: 8, padding: "12px 16px", fontFamily: "var(--mono)" },
  prompt: { color: "var(--add)", fontWeight: 700 },
  input: { flex: 1, background: "transparent", border: "none", outline: "none", color: "var(--text)", fontFamily: "var(--mono)", fontSize: 15 },
  button: { background: "var(--add)", color: "#0b0e14", border: "none", borderRadius: 6, padding: "8px 18px", fontFamily: "var(--mono)", fontWeight: 700, cursor: "pointer" },
  error: { color: "var(--del)", fontFamily: "var(--mono)", marginTop: 16 },
  hint: { color: "var(--text-dim)", fontFamily: "var(--mono)", marginTop: 20, fontSize: 13 },
  results: { marginTop: 32, display: "flex", flexDirection: "column", gap: 20 },
  profileCard: { display: "flex", alignItems: "center", gap: 16, background: "var(--panel)", border: "1px solid var(--panel-border)", borderRadius: 10, padding: 20 },
  avatar: { width: 64, height: 64, borderRadius: "50%", border: "2px solid var(--add)" },
  statGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 },
  statTile: { background: "var(--panel)", border: "1px solid", borderRadius: 10, padding: "16px 18px" },
  panel: { background: "var(--panel)", border: "1px solid var(--panel-border)", borderRadius: 10, padding: 20 },
  panelTitle: { fontFamily: "var(--mono)", fontSize: 13, color: "var(--text-dim)", marginTop: 0, marginBottom: 12 },
};
