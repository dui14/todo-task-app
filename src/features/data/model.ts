import type { AppData, ImportantDate, Task } from "../../App"
import { parseDateStr, timeSlotMinutes, toDateStr } from "../../dateUtils"

export type ExportScope = "daily" | "weekly" | "monthly" | "all"
/** Ordered top priorities; any length (files from older versions hold exactly 3). */
export type Top3 = string[]

export const MAX_TOP_PRIORITIES = 1000

/** Drops trailing blanks (a txt file cannot tell them from trailing newlines) and caps the length. */
export function cleanTop(items: string[]): string[] {
  const out = items.slice(0, MAX_TOP_PRIORITIES)
  while (out.length && out[out.length - 1].trim() === "") out.pop()
  return out
}

export interface DayCount {
  date: string
  total: number
  completed: number
}

export interface ExportModel {
  scope: ExportScope
  start: Date
  end: Date
  tasks: Task[]
  analytics: {
    total: number
    completed: number
    inProgress: number
    /** High priority tasks that are not completed. */
    highPriority: number
    /** Rounded percentage 0-100. */
    completionPct: number
    perDay: DayCount[]
  }
}

const pad2 = (n: number) => String(n).padStart(2, "0")

export function weekRange(anchor: Date): [Date, Date] {
  const offset = (anchor.getDay() + 6) % 7 // Monday = 0
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - offset)
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6)
  return [start, end]
}

export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => a.date.localeCompare(b.date) || timeSlotMinutes(a.timeSlot) - timeSlotMinutes(b.timeSlot))
}

export function buildExportModel(data: AppData, scope: ExportScope, anchor: Date): ExportModel {
  let start: Date
  let end: Date
  if (scope === "daily") {
    start = end = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate())
  } else if (scope === "weekly") {
    ;[start, end] = weekRange(anchor)
  } else if (scope === "monthly") {
    start = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
    end = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0)
  } else if (data.tasks.length === 0) {
    start = end = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate())
  } else {
    const dates = data.tasks.map(t => t.date).sort()
    start = parseDateStr(dates[0])
    end = parseDateStr(dates[dates.length - 1])
  }
  const from = toDateStr(start)
  const to = toDateStr(end)
  const tasks = sortTasks(scope === "all" ? data.tasks : data.tasks.filter(t => t.date >= from && t.date <= to))

  const perDayMap = new Map<string, DayCount>()
  for (const t of tasks) {
    const row = perDayMap.get(t.date) ?? { date: t.date, total: 0, completed: 0 }
    row.total++
    if (t.completed) row.completed++
    perDayMap.set(t.date, row)
  }
  const completed = tasks.filter(t => t.completed).length
  return {
    scope,
    start,
    end,
    tasks,
    analytics: {
      total: tasks.length,
      completed,
      inProgress: tasks.filter(t => t.status === "In Progress").length,
      highPriority: tasks.filter(t => t.priority === "High" && !t.completed).length,
      completionPct: tasks.length ? Math.round((completed / tasks.length) * 100) : 0,
      perDay: [...perDayMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
    },
  }
}

export function importantDatesInScope(model: ExportModel, data: AppData): ImportantDate[] {
  if (model.scope === "all") return data.importantDates
  const from = toDateStr(model.start)
  const to = toDateStr(model.end)
  return data.importantDates.filter(d => d.date >= from && d.date <= to)
}

/** TDoTask-yy-mm-dd-hh-mm-ss.ext from LOCAL time. */
export function exportFileName(now: Date, ext: "xlsx" | "txt"): string {
  const stamp = [now.getFullYear() % 100, now.getMonth() + 1, now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds()].map(pad2).join("-")
  return `TDoTask-${stamp}.${ext}`
}

export const TASK_COLUMNS = ["id", "date", "timeSlot", "description", "priority", "status", "duration", "notes", "completed"] as const
export const DATE_COLUMNS = ["id", "date", "description"] as const
export const SIGNATURE = "TDoTask backup"
export const VERSION = "1"

export function taskToRow(t: Task): string[] {
  return [t.id, t.date, t.timeSlot, t.description, t.priority, t.status, t.duration, t.notes, t.completed ? "TRUE" : "FALSE"]
}

export function metaRows(model: ExportModel, exportedAt: Date): [string, string][] {
  return [
    ["format", SIGNATURE],
    ["version", VERSION],
    ["scope", model.scope],
    ["exportedAt", exportedAt.toISOString()],
    ["rangeStart", toDateStr(model.start)],
    ["rangeEnd", toDateStr(model.end)],
  ]
}
