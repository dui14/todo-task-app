import { useMemo, useEffect, useState } from "react"
import type { AppData, Task } from "../App"
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Line,
} from "recharts"

interface Props {
  data: AppData
}

// ─── helpers ──────────────────────────────────────────────────────────────────

// Local calendar day (toISOString would shift the date for non-UTC zones).
import { formatTimeSlot, parseDateStr, toDateStr } from "../dateUtils"
import { useT, type MessageKey } from "../i18n"
import { useSettings } from "../settings/SettingsContext"

function parseTimeSlot(s: string): number {
  try {
    const clean = s.trim()
    const ampm = clean.slice(-2).toUpperCase()
    const parts = clean.slice(0, -2).trim().split(":").map(Number)
    let h = parts[0] ?? 0
    const m = parts[1] ?? 0
    if (ampm === "PM" && h !== 12) h += 12
    if (ampm === "AM" && h === 12) h = 0
    return h * 60 + m
  } catch { return 0 }
}

// ─── Completion Rate Card ──────────────────────────────────────────────────────

function CompletionRate({ tasks }: { tasks: Task[] }) {
  const { t } = useT()
  const todayStr = toDateStr(new Date())
  const todayTasks = tasks.filter(t => t.date === todayStr)
  const weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate() - 6)
  const weekTasks = tasks.filter(t => t.date >= toDateStr(weekAgo))
  const monthAgo = new Date(); monthAgo.setDate(monthAgo.getDate() - 29)
  const monthTasks = tasks.filter(t => t.date >= toDateStr(monthAgo))

  const rate = (arr: Task[]) => arr.length === 0 ? 0 : Math.round((arr.filter(t => t.completed).length / arr.length) * 100)

  const segments = [
    { label: t("common.today"), value: rate(todayTasks), fill: "#3b5bdb", total: todayTasks.length, done: todayTasks.filter(t => t.completed).length },
    { label: t("analytics.days7"), value: rate(weekTasks), fill: "#22c55e", total: weekTasks.length, done: weekTasks.filter(t => t.completed).length },
    { label: t("analytics.days30"), value: rate(monthTasks), fill: "#f59e0b", total: monthTasks.length, done: monthTasks.filter(t => t.completed).length },
  ]

  return (
    <div className="an-card">
      <div className="an-card-header">
        <span className="an-icon">◎</span>
        <span className="an-title">{t("analytics.completionRate")}</span>
      </div>
      <div className="an-completion-grid">
        {segments.map(s => (
          <div key={s.label} className="an-rate-item">
            <div className="an-rate-circle-wrap">
              <svg viewBox="0 0 80 80" className="an-rate-svg">
                <circle cx="40" cy="40" r="32" fill="none" stroke="var(--border)" strokeWidth="7" />
                <circle
                  cx="40" cy="40" r="32" fill="none"
                  stroke={s.fill} strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={`${(s.value / 100) * 201} 201`}
                  strokeDashoffset="50"
                  style={{ transition: "stroke-dasharray 0.8s ease" }}
                />
              </svg>
              <div className="an-rate-pct" style={{ color: s.fill }}>{s.value}%</div>
            </div>
            <div className="an-rate-label">{s.label}</div>
            <div className="an-rate-sub">{s.done}/{s.total} done</div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── Task Distribution (Pie) ───────────────────────────────────────────────────

const STATUS_COLORS: Record<string, string> = {
  "Not Started": "#6b7280",
  "In Progress": "#3b5bdb",
  "Completed": "#22c55e",
  "Deferred": "#8b5cf6",
}
const PRIORITY_COLORS: Record<string, string> = {
  High: "#ef4444",
  Medium: "#f59e0b",
  Low: "#22c55e",
}

function TaskDistribution({ tasks }: { tasks: Task[] }) {
  const { t } = useT()
  const [mode, setMode] = useState<"status" | "priority">("status")

  const pieData = useMemo(() => {
    if (mode === "status") {
      return ["Not Started", "In Progress", "Completed", "Deferred"].map(s => ({
        key: s, name: t(`status.${s}` as MessageKey), value: tasks.filter(t => t.status === s).length, fill: STATUS_COLORS[s],
      })).filter(d => d.value > 0)
    } else {
      return ["High", "Medium", "Low"].map(p => ({
        key: p, name: t(`priority.${p}` as MessageKey), value: tasks.filter(t => t.priority === p).length, fill: PRIORITY_COLORS[p],
      })).filter(d => d.value > 0)
    }
  }, [tasks, mode, t])

  const total = pieData.reduce((s, d) => s + d.value, 0)

  return (
    <div className="an-card">
      <div className="an-card-header">
        <span className="an-icon">◑</span>
        <span className="an-title">{t("analytics.distribution")}</span>
        <div className="an-toggle-group">
          <button className={`an-toggle ${mode === "status" ? "active" : ""}`} onClick={() => setMode("status")}>{t("table.status")}</button>
          <button className={`an-toggle ${mode === "priority" ? "active" : ""}`} onClick={() => setMode("priority")}>{t("table.priority")}</button>
        </div>
      </div>
      {total === 0 ? (
        <div className="an-empty">{t("analytics.noTasks")}</div>
      ) : (
        <div className="an-pie-wrap">
          <div className="an-pie-chart-wrap">
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={88}
                  paddingAngle={3}
                  dataKey="value"
                  strokeWidth={0}
                >
                  {pieData.map((d, i) => <Cell key={i} fill={d.fill} />)}
                </Pie>
                <Tooltip
                  // @ts-ignore
                  formatter={(v: number, name: string) => [t("analytics.tasksPct", { count: v, pct: Math.round(v / total * 100) }), name]}
                  contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}
                  itemStyle={{ color: "var(--text)" }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="an-pie-legend">
            {pieData.map(d => (
              <div key={d.key} className="an-pie-legend-item">
                <span className="an-pie-dot" style={{ background: d.fill }} />
                <span className="an-pie-name">{d.name}</span>
                <span className="an-pie-count">{d.value}</span>
                <span className="an-pie-pct">{Math.round(d.value / total * 100)}%</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Daily Productivity (Bar + Line) ──────────────────────────────────────────

function DailyProductivity({ tasks }: { tasks: Task[] }) {
  const { t, locale } = useT()
  const days = 14
  const data = useMemo(() => {
    return Array.from({ length: days }, (_, i) => {
      const d = new Date()
      d.setDate(d.getDate() - (days - 1 - i))
      const ds = toDateStr(d)
      const dayTasks = tasks.filter(t => t.date === ds)
      const completed = dayTasks.filter(t => t.completed).length
      const total = dayTasks.length
      const rate = total > 0 ? Math.round(completed / total * 100) : 0
      const label = d.toLocaleDateString(locale, { month: "short", day: "numeric" })
      return { date: ds, label, total, completed, rate }
    })
  }, [tasks, locale])

  const maxVal = Math.max(...data.map(d => d.total), 1)

  return (
    <div className="an-card an-card-wide">
      <div className="an-card-header">
        <span className="an-icon">△</span>
        <span className="an-title">{t("analytics.productivity")} <span className="an-title-sub">— {t("analytics.last14")}</span></span>
      </div>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} margin={{ top: 8, right: 16, left: -10, bottom: 0 }} barCategoryGap="30%">
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: "var(--text-muted)", fontSize: 11 }}
            axisLine={false} tickLine={false}
            interval={1}
          />
          <YAxis
            yAxisId="left"
            allowDecimals={false}
            tick={{ fill: "var(--text-muted)", fontSize: 11 }}
            axisLine={false} tickLine={false}
            domain={[0, maxVal + 1]}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            domain={[0, 100]}
            tick={{ fill: "var(--text-muted)", fontSize: 11 }}
            axisLine={false} tickLine={false}
            tickFormatter={v => `${v}%`}
          />
          <Tooltip
            contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}
            itemStyle={{ color: "var(--text)" }}
            // @ts-ignore
            formatter={(v: number, name: string, item: { dataKey?: string }) => [item?.dataKey === "rate" ? `${v}%` : v, name]}
          />
          <Bar yAxisId="left" dataKey="total" fill="var(--primary)" fillOpacity={0.18} radius={[3, 3, 0, 0]} name={t("analytics.totalTasks")} />
          <Bar yAxisId="left" dataKey="completed" fill="var(--primary)" radius={[3, 3, 0, 0]} name={t("stats.completed")} />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="rate"
            stroke="#22c55e"
            strokeWidth={2}
            dot={{ r: 3, fill: "#22c55e", strokeWidth: 0 }}
            activeDot={{ r: 5 }}
            name={t("analytics.rate")}
          />
        </BarChart>
      </ResponsiveContainer>
      <div className="an-legend-row">
        <span className="an-legend-item"><span className="an-legend-swatch" style={{ background: "var(--primary)", opacity: 0.35 }} />{t("analytics.totalTasks")}</span>
        <span className="an-legend-item"><span className="an-legend-swatch" style={{ background: "var(--primary)" }} />{t("stats.completed")}</span>
        <span className="an-legend-item"><span className="an-legend-swatch" style={{ background: "#22c55e", borderRadius: "50%" }} />{t("analytics.rate")}</span>
      </div>
    </div>
  )
}

// ─── Activity Heatmap ─────────────────────────────────────────────────────────

function ActivityHeatmap({ tasks }: { tasks: Task[] }) {
  const { t, locale } = useT()
  // Count completed tasks per day for last 17 weeks (119 days)
  const WEEKS = 17
  const DAYS_BACK = WEEKS * 7

  const counts = useMemo(() => {
    const map: Record<string, number> = {}
    for (const t of tasks) {
      if (t.completed) {
        map[t.date] = (map[t.date] ?? 0) + 1
      }
    }
    return map
  }, [tasks])

  // Build grid: start from the most recent full week ending today
  const today = new Date()
  const startDate = new Date(today)
  startDate.setDate(today.getDate() - DAYS_BACK + 1)
  // Align to Monday
  const dow = (startDate.getDay() + 6) % 7
  startDate.setDate(startDate.getDate() - dow)

  const cells: { date: string; count: number; month: number; day: number }[] = []
  for (let i = 0; i < WEEKS * 7; i++) {
    const d = new Date(startDate)
    d.setDate(startDate.getDate() + i)
    const ds = toDateStr(d)
    cells.push({ date: ds, count: counts[ds] ?? 0, month: d.getMonth(), day: d.getDay() })
  }

  const weeks: (typeof cells)[] = []
  for (let w = 0; w < WEEKS; w++) {
    weeks.push(cells.slice(w * 7, w * 7 + 7))
  }

  const maxCount = Math.max(...cells.map(c => c.count), 1)

  function cellColor(count: number) {
    if (count === 0) return "var(--border)"
    const intensity = Math.min(count / maxCount, 1)
    if (intensity < 0.25) return "#bbf7d0"
    if (intensity < 0.5) return "#4ade80"
    if (intensity < 0.75) return "#16a34a"
    return "#15803d"
  }

  function darkCellColor(count: number) {
    if (count === 0) return "var(--border)"
    const intensity = Math.min(count / maxCount, 1)
    if (intensity < 0.25) return "#14532d"
    if (intensity < 0.5) return "#166534"
    if (intensity < 0.75) return "#15803d"
    return "#22c55e"
  }

  const isDark = document.documentElement.classList.contains("dark")

  // Month labels for x-axis
  const monthLabels: { label: string; col: number }[] = []
  const MONTH_NAMES = Array.from({ length: 12 }, (_, m) => new Date(2000, m, 1).toLocaleDateString(locale, { month: "short" }))
  let lastMonth = -1
  weeks.forEach((week, wi) => {
    const m = week[0].month
    if (m !== lastMonth) {
      monthLabels.push({ label: MONTH_NAMES[m], col: wi })
      lastMonth = m
    }
  })

  // Monday-first, every other row labelled, in the app language (2024-01-01 was a Monday).
  const dowFmt = new Intl.DateTimeFormat(locale, { weekday: "short" })
  const DOW_LABELS = Array.from({ length: 7 }, (_, i) => (i % 2 === 0 ? dowFmt.format(new Date(2024, 0, 1 + i)) : ""))

  const totalCompleted = cells.reduce((s, c) => s + c.count, 0)
  const activeDays = cells.filter(c => c.count > 0).length

  return (
    <div className="an-card an-card-wide">
      <div className="an-card-header">
        <span className="an-icon">▦</span>
        <span className="an-title">{t("analytics.heatmap")} <span className="an-title-sub">— {t("analytics.heatmapSub")}</span></span>
        <div className="an-heatmap-stats">
          <span className="an-hmap-stat">{t("analytics.completedInWeeks", { count: totalCompleted, weeks: WEEKS })}</span>
          <span className="an-hmap-dot" />
          <span className="an-hmap-stat">{t("analytics.activeDaysCount", { count: activeDays })}</span>
        </div>
      </div>
      <div className="an-heatmap-wrap">
        <div className="an-heatmap-dow">
          {DOW_LABELS.map((d, i) => (
            <div key={i} className="an-hmap-dow-label">{d}</div>
          ))}
        </div>
        <div className="an-heatmap-grid-wrap">
          <div className="an-heatmap-months" style={{ gridTemplateColumns: `repeat(${WEEKS}, var(--hm-cell))` }}>
            {monthLabels.map(m => (
              <div key={`${m.label}-${m.col}`} className="an-hmap-month" style={{ gridColumn: m.col + 1 }}>{m.label}</div>
            ))}
          </div>
          <div className="an-heatmap-grid" style={{ gridTemplateColumns: `repeat(${WEEKS}, var(--hm-cell))` }}>
            {weeks.map((week, wi) => (
              <div key={wi} className="an-hmap-col">
                {week.map((cell) => (
                  <div
                    key={cell.date}
                    className="an-hmap-cell"
                    style={{ background: isDark ? darkCellColor(cell.count) : cellColor(cell.count) }}
                    title={t("analytics.cellTitle", { date: cell.date, count: cell.count })}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="an-heatmap-legend">
          <span className="an-hmap-leg-label">{t("analytics.less")}</span>
          {[0, 0.2, 0.5, 0.8, 1].map(v => (
            <div key={v} className="an-hmap-cell" style={{ background: isDark ? darkCellColor(Math.round(v * maxCount)) : cellColor(Math.round(v * maxCount)) }} />
          ))}
          <span className="an-hmap-leg-label">{t("analytics.more")}</span>
        </div>
      </div>
    </div>
  )
}

// ─── Upcoming Tasks ────────────────────────────────────────────────────────────

function UpcomingTasks({ tasks }: { tasks: Task[] }) {
  const { t, locale } = useT()
  const tr = t
  const { settings } = useSettings()
  const today = new Date()
  const todayStr = toDateStr(today)
  const endDate = new Date(today)
  endDate.setDate(today.getDate() + 6)
  const endStr = toDateStr(endDate)

  const upcoming = tasks
    .filter(t => t.date >= todayStr && t.date <= endStr && !t.completed && t.status !== "Deferred")
    .sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date)
      return parseTimeSlot(a.timeSlot) - parseTimeSlot(b.timeSlot)
    })
    .slice(0, 12)

  const PRIORITY_COLORS_MAP: Record<string, string> = { High: "#ef4444", Medium: "#f59e0b", Low: "#22c55e" }

  function dayLabel(dateStr: string) {
    if (dateStr === todayStr) return t("common.today")
    const tomorrow = new Date(today); tomorrow.setDate(today.getDate() + 1)
    if (dateStr === toDateStr(tomorrow)) return t("analytics.tomorrow")
    return parseDateStr(dateStr).toLocaleDateString(locale, { weekday: "short", month: "short", day: "numeric" })
  }

  return (
    <div className="an-card">
      <div className="an-card-header">
        <span className="an-icon">◷</span>
        <span className="an-title">{t("analytics.upcoming")} <span className="an-title-sub">— {t("analytics.next7")}</span></span>
        <span className="an-badge">{upcoming.length}</span>
      </div>
      {upcoming.length === 0 ? (
        <div className="an-empty">{t("analytics.noUpcoming")}</div>
      ) : (
        <div className="an-upcoming-list">
          {upcoming.map(t => (
            <div key={t.id} className="an-upcoming-item">
              <div className="an-upcoming-bar" style={{ background: PRIORITY_COLORS_MAP[t.priority] }} />
              <div className="an-upcoming-body">
                <div className="an-upcoming-desc">{t.description || <em style={{ color: "var(--text-faint)" }}>{tr("common.untitled")}</em>}</div>
                <div className="an-upcoming-meta">
                  <span>{dayLabel(t.date)}</span>
                  <span className="an-upcoming-dot">·</span>
                  <span>{formatTimeSlot(t.timeSlot, settings.timeFormat)}</span>
                  {t.duration && <><span className="an-upcoming-dot">·</span><span>{t.duration}</span></>}
                </div>
              </div>
              <div className="an-upcoming-status">
                <span className={`status-badge status-${t.status.replace(" ", "\\ ")}`}>
                  <span className="status-dot" />
                  {tr(`status.${t.status}` as MessageKey)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Current Streak ────────────────────────────────────────────────────────────
// Streak = consecutive calendar days (back from today) where ≥1 task was completed

function CurrentStreak({ tasks }: { tasks: Task[] }) {
  const { t } = useT()
  const completedDays = useMemo(() => {
    const set = new Set<string>()
    for (const t of tasks) {
      if (t.completed) set.add(t.date)
    }
    return set
  }, [tasks])

  const today = new Date()
  const todayStr = toDateStr(today)

  // Current streak: go back from today
  let streak = 0
  const d = new Date(today)
  while (true) {
    const ds = toDateStr(d)
    if (!completedDays.has(ds)) break
    streak++
    d.setDate(d.getDate() - 1)
  }

  // Longest streak ever
  const allDays = Array.from(completedDays).sort()
  let longestStreak = 0, cur = 0, prevDate: Date | null = null
  for (const ds of allDays) {
    const dd = new Date(ds + "T00:00")
    if (prevDate) {
      const diff = (dd.getTime() - prevDate.getTime()) / 86400000
      if (diff === 1) { cur++ } else { cur = 1 }
    } else { cur = 1 }
    longestStreak = Math.max(longestStreak, cur)
    prevDate = dd
  }

  // Last 10 days for mini heatmap
  const last10 = Array.from({ length: 10 }, (_, i) => {
    const dd = new Date(today)
    dd.setDate(today.getDate() - (9 - i))
    return { date: toDateStr(dd), active: completedDays.has(toDateStr(dd)) }
  })

  // Total completed tasks
  const totalCompleted = tasks.filter(t => t.completed).length
  // Avg per active day
  const avgPerDay = completedDays.size > 0 ? (totalCompleted / completedDays.size).toFixed(1) : "0"

  const isStreakActive = completedDays.has(todayStr)

  return (
    <div className="an-card">
      <div className="an-card-header">
        <span className="an-icon">◆</span>
        <span className="an-title">{t("analytics.streak")}</span>
      </div>
      <div className="an-streak-body">
        <div className="an-streak-main">
          <div className="an-streak-num" style={{ color: streak > 0 ? "#f59e0b" : "var(--text-faint)" }}>
            {streak}
          </div>
          <div className="an-streak-unit">{streak === 1 ? t("analytics.dayOne") : t("analytics.dayMany")}</div>
          <div className="an-streak-status">{isStreakActive ? t("analytics.activeToday") : t("analytics.startStreak")}</div>
        </div>

        <div className="an-streak-dots">
          {last10.map(({ date, active }) => (
            <div
              key={date}
              className="an-streak-dot"
              style={{ background: active ? "#f59e0b" : "var(--border)" }}
              title={date}
            />
          ))}
          <div className="an-streak-dots-label">{t("analytics.last10")}</div>
        </div>

        <div className="an-streak-stats">
          <div className="an-streak-stat">
            <div className="an-streak-stat-val">{longestStreak}</div>
            <div className="an-streak-stat-label">{t("analytics.bestStreak")}</div>
          </div>
          <div className="an-streak-stat">
            <div className="an-streak-stat-val">{totalCompleted}</div>
            <div className="an-streak-stat-label">{t("analytics.totalDone")}</div>
          </div>
          <div className="an-streak-stat">
            <div className="an-streak-stat-val">{completedDays.size}</div>
            <div className="an-streak-stat-label">{t("analytics.activeDays")}</div>
          </div>
          <div className="an-streak-stat">
            <div className="an-streak-stat-val">{avgPerDay}</div>
            <div className="an-streak-stat-label">{t("analytics.avgPerDay")}</div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function AnalyseView({ data }: Props) {
  const { t } = useT()
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick(n => n + 1), 60_000)
    return () => clearInterval(t)
  }, [])

  return (
    <div>
      <div className="view-header">
        <div>
          <div className="view-title">{t("nav.analytics")}</div>
          <div className="view-subtitle">{t("analytics.subtitle")}</div>
        </div>
      </div>

      <div className="an-grid">
        {/* Row 1: wide charts */}
        <DailyProductivity tasks={data.tasks} />
        <ActivityHeatmap tasks={data.tasks} />

        {/* Row 2: smaller cards */}
        <CompletionRate tasks={data.tasks} />
        <TaskDistribution tasks={data.tasks} />

        {/* Row 3 */}
        <UpcomingTasks tasks={data.tasks} />
        <CurrentStreak tasks={data.tasks} />
      </div>
    </div>
  )
}
