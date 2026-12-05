import { BrowserRouter, Routes, Route, NavLink, Navigate, useLocation } from "react-router-dom"
import { useState, useEffect, useCallback, useRef } from "react"
import DailyView from "./views/DailyView"
import WeekView from "./views/WeekView"
import MonthView from "./views/MonthView"
import AnalyseView from "./views/AnalyseView"
import SettingsView from "./views/SettingsView"
import * as repo from "./data/repository"
import { formatTimeSlot, toDateStr } from "./dateUtils"
import { SettingsProvider, useSettings } from "./settings/SettingsContext"
import { I18nProvider, useT } from "./i18n"
import { useTaskNotifications } from "./features/notifications/useTaskNotifications"
import SeasonalLayer from "./features/themes/SeasonalLayer"
import SeasonScene from "./features/themes/SeasonScene"
import { syncCompletion } from "./features/tasks/status"
import { useDataSync } from "./data/useDataSync"
import { resolveSeason } from "./features/themes/seasons"
import { Shape } from "./features/themes/shapes"

export type Priority = "High" | "Medium" | "Low"
export type Status = "Not Started" | "In Progress" | "Completed" | "Deferred"

export interface Task {
  id: string
  timeSlot: string
  description: string
  priority: Priority
  status: Status
  duration: string
  notes: string
  completed: boolean
  date: string // YYYY-MM-DD
}

export interface ImportantDate {
  id: string
  date: string
  description: string
}

export interface AppData {
  tasks: Task[]
  importantDates: ImportantDate[]
  /** Top priorities, any length (the field keeps its old name for stored data). */
  top3: string[]
}

const EMPTY_DATA: AppData = { tasks: [], importantDates: [], top3: [] }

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

function Countdown({ tasks }: { tasks: Task[] }) {
  const { t } = useT()
  const { settings } = useSettings()
  const [now, setNow] = useState(new Date())

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(t)
  }, [])

  const todayStr = toDateStr(now)
  const todayTasks = tasks
    .filter(t => t.date === todayStr && !t.completed && t.status !== "Completed" && t.status !== "Deferred")
    .map(t => {
      const [time, ampm] = [t.timeSlot.slice(0, -2).trim(), t.timeSlot.slice(-2)]
      const [h, m] = time.split(":").map(Number)
      let hour = h
      if (ampm === "PM" && h !== 12) hour += 12
      if (ampm === "AM" && h === 12) hour = 0
      const d = new Date(now)
      d.setHours(hour, m || 0, 0, 0)
      return { task: t, time: d }
    })
    .filter(({ time }) => time > now)
    .sort((a, b) => a.time.getTime() - b.time.getTime())

  const next = todayTasks[0]

  if (!next) {
    return (
      <div className="countdown-widget">
        <div className="countdown-label">{t("countdown.none")}</div>
        <div className="countdown-time">✓ {t("countdown.allDone")}</div>
      </div>
    )
  }

  const diff = Math.floor((next.time.getTime() - now.getTime()) / 1000)
  const hrs = Math.floor(diff / 3600)
  const mins = Math.floor((diff % 3600) / 60)
  const secs = diff % 60
  const pad = (n: number) => String(n).padStart(2, "0")

  return (
    <div className="countdown-widget">
      <div className="countdown-label">{t("countdown.next")} <span className="countdown-task-name">{next.task.description || t("common.untitled")}</span></div>
      <div className="countdown-time">{pad(hrs)}:{pad(mins)}:{pad(secs)}</div>
      <div className="countdown-slot">@ {formatTimeSlot(next.task.timeSlot, settings.timeFormat)}</div>
    </div>
  )
}

export default function App() {
  return (
    <SettingsProvider>
      <LocalizedApp />
    </SettingsProvider>
  )
}

function LocalizedApp() {
  const { settings } = useSettings()
  return (
    <I18nProvider lang={settings.language}>
      <AppShell />
    </I18nProvider>
  )
}

/** Small season scene in the empty right gutter of very wide screens (Settings has its own, larger one). */
function CornerScene() {
  const { pathname } = useLocation()
  return pathname.startsWith("/settings") ? null : <SeasonScene variant="corner" />
}

const SEASON_GLYPH = { spring: "blossom", summer: "sun", autumn: "leaf", winter: "flake" } as const

function AppShell() {
  const { settings, update } = useSettings()
  const { t, locale, lang } = useT()
  const [clock, setClock] = useState(new Date())
  // A seasonal theme is a full palette of its own: light/dark is suspended while one is active.
  const season = resolveSeason(settings.season)
  const dark = settings.colorMode === "dark" && !season
  const [data, setData] = useState<AppData>(EMPTY_DATA)
  const [loading, setLoading] = useState(true)

  // Always-fresh ref to avoid stale closures in intervals
  const dataRef = useRef<AppData>(EMPTY_DATA)
  dataRef.current = data

  const reloadData = useCallback(
    () => repo.getAllData().then(setData).catch(err => console.error("Failed to load data:", err)),
    [],
  )

  useEffect(() => {
    reloadData().finally(() => setLoading(false))
  }, [reloadData])

  // Desktop window <-> Live web page: pick up the other side's changes without a reload.
  useDataSync(setData)

  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 1000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark)
  }, [dark])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const updateTask = useCallback((id: string, raw: Partial<Task>) => {
    const patch = syncCompletion(raw)
    setData(prev => ({ ...prev, tasks: prev.tasks.map(t => t.id === id ? { ...t, ...patch } : t) }))
    repo.updateTask(id, patch).catch(err => console.error("updateTask failed:", err))
  }, [])

  const addTask = useCallback((task: Task) => {
    setData(prev => ({ ...prev, tasks: [...prev.tasks, task] }))
    repo.addTask(task).catch(err => console.error("addTask failed:", err))
  }, [])

  /** Many tasks in one state update and one backend transaction (copy day/week/month). */
  const addTasks = useCallback((tasks: Task[]) => {
    if (tasks.length === 0) return
    setData(prev => ({ ...prev, tasks: [...prev.tasks, ...tasks] }))
    repo.addTasks(tasks).catch(err => console.error("addTasks failed:", err))
  }, [])

  const deleteTask = useCallback((id: string) => {
    setData(prev => ({ ...prev, tasks: prev.tasks.filter(t => t.id !== id) }))
    repo.deleteTask(id).catch(err => console.error("deleteTask failed:", err))
  }, [])

  const updateTop3 = useCallback((top3: string[]) => {
    setData(prev => ({ ...prev, top3 }))
    repo.setTop3(top3).catch(err => console.error("setTop3 failed:", err))
  }, [])

  const updateImportantDates = useCallback((importantDates: ImportantDate[]) => {
    setData(prev => ({ ...prev, importantDates }))
    repo.setImportantDates(importantDates).catch(err => console.error("setImportantDates failed:", err))
  }, [])

  // Auto-update task status: Not Started → In Progress when time has passed
  useEffect(() => {
    const autoStatus = () => {
      const now = new Date()
      const todayStr = toDateStr(now)
      const nowMin = now.getHours() * 60 + now.getMinutes()
      dataRef.current.tasks.forEach(task => {
        if (task.status !== "Not Started" || task.completed) return
        const taskMin = parseTimeSlot(task.timeSlot)
        const shouldProgress =
          task.date < todayStr ||
          (task.date === todayStr && nowMin >= taskMin)
        if (shouldProgress) {
          updateTask(task.id, { status: "In Progress" })
        }
      })
    }
    autoStatus()
    const t = setInterval(autoStatus, 60_000)
    return () => clearInterval(t)
  }, [updateTask])

  useTaskNotifications(data.tasks)

  const dateLabel = clock.toLocaleDateString(locale, { weekday: "long", year: "numeric", month: "long", day: "numeric" })
  const timeLabel = clock.toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: settings.timeFormat === "12h",
  })
  const navClass = ({ isActive }: { isActive: boolean }) => `nav-link ${isActive ? "active" : ""}`

  const sharedProps = { data, updateTask, addTask, addTasks, deleteTask, updateTop3, updateImportantDates }

  return (
    <BrowserRouter>
      <div className={`app-shell ${dark ? "dark" : ""}`}>
        <SeasonalLayer />
        <CornerScene />
        <header className="app-header">
          <div className="header-inner">
            <div className="header-left">
              <div className="app-logo">
                <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
                  <rect x="2" y="2" width="8" height="8" rx="2" fill="currentColor" opacity="0.9"/>
                  <rect x="12" y="2" width="8" height="8" rx="2" fill="currentColor" opacity="0.5"/>
                  <rect x="2" y="12" width="8" height="8" rx="2" fill="currentColor" opacity="0.5"/>
                  <rect x="12" y="12" width="8" height="8" rx="2" fill="currentColor" opacity="0.9"/>
                </svg>
                <span className="app-title">TDoTask</span>
              </div>
              <nav className="app-nav">
                <NavLink to="/daily" className={navClass}>{t("nav.daily")}</NavLink>
                <NavLink to="/week" className={navClass}>{t("nav.weekly")}</NavLink>
                <NavLink to="/month" className={navClass}>{t("nav.monthly")}</NavLink>
                <NavLink to="/analytics" className={navClass}>{t("nav.analytics")}</NavLink>
                <NavLink to="/settings" className={navClass}>{t("nav.settings")}</NavLink>
              </nav>
            </div>
            <div className="header-right">
              <Countdown tasks={data.tasks} />
              <div className="clock-display">
                <div className="clock-date">{dateLabel}</div>
                <div className="clock-time">{timeLabel}</div>
              </div>
              {season ? (
                <button
                  className="theme-toggle theme-toggle-season"
                  data-testid="season-toggle-off"
                  onClick={() => update({ season: "off" })}
                  aria-label={t("theme.seasonOff")}
                  title={t("theme.seasonOff")}
                >
                  <span className="theme-toggle-glyph" aria-hidden="true">
                    <Shape kind={SEASON_GLYPH[season]} />
                  </span>
                </button>
              ) : (
              <button className="theme-toggle" onClick={() => update({ colorMode: dark ? "light" : "dark" })} aria-label={t("theme.toggle")}>
                {dark ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
                  </svg>
                )}
              </button>
              )}
            </div>
          </div>
        </header>
        <main className="app-main">
          <div className="app-content">
            {loading ? (
              <div style={{ textAlign: "center", color: "var(--text-faint)", padding: "48px 12px", fontSize: 13 }}>{t("app.loading")}</div>
            ) : (
            <Routes>
              <Route path="/" element={<Navigate to="/daily" replace />} />
              <Route path="/daily" element={<DailyView {...sharedProps} />} />
              <Route path="/week" element={<WeekView {...sharedProps} />} />
              <Route path="/month" element={<MonthView {...sharedProps} />} />
              <Route path="/analytics" element={<AnalyseView data={data} />} />
              <Route path="/analyse" element={<Navigate to="/analytics" replace />} />
              <Route path="/settings" element={<SettingsView data={data} onImported={reloadData} />} />
            </Routes>
            )}
          </div>
        </main>
      </div>
    </BrowserRouter>
  )
}
