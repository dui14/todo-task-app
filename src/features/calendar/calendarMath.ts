import type { Task } from "../../App"
import { parseDateStr, toDateStr } from "../../dateUtils"
import { newId } from "../lists/ids"

const pad2 = (n: number) => String(n).padStart(2, "0")

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
}

/** Monday 00:00 local of the week containing d. */
export function weekStart(d: Date): Date {
  const back = (d.getDay() + 6) % 7
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back)
}

export function daysInMonth(year: number, month0: number): number {
  return new Date(year, month0 + 1, 0).getDate()
}

/** Adds n months, clamping the day (Jan 31 + 1 month -> Feb 28/29). */
export function addMonths(d: Date, n: number): Date {
  const total = d.getFullYear() * 12 + d.getMonth() + n
  const y = Math.floor(total / 12)
  const m = total - y * 12
  return new Date(y, m, Math.min(d.getDate(), daysInMonth(y, m)))
}

export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`
}

/** "YYYY-MM" -> first day of that month; null when invalid. */
export function parseMonthKey(s: string | null | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})$/.exec(s ?? "")
  if (!m) return null
  const month = Number(m[2])
  if (month < 1 || month > 12) return null
  return new Date(Number(m[1]), month - 1, 1)
}

/** "YYYY-MM-DD" -> local Date; null when invalid. */
export function parseDateParam(s: string | null | undefined): Date | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null
  const d = parseDateStr(s)
  return toDateStr(d) === s ? d : null
}

export function monthRange(ym: string): { first: Date; last: Date } {
  const first = parseMonthKey(ym) ?? new Date()
  return { first, last: new Date(first.getFullYear(), first.getMonth(), daysInMonth(first.getFullYear(), first.getMonth())) }
}

function fresh(t: Task, date: string, id: string): Task {
  return { ...t, id, date, completed: false, status: "Not Started" }
}

export function weekTasks(tasks: Task[], monday: Date): Task[] {
  const start = toDateStr(monday)
  const end = toDateStr(addDays(monday, 6))
  return tasks.filter(t => t.date >= start && t.date <= end)
}

/** Weekday-aligned copy (Mon->Mon ... Sun->Sun). */
export function copyWeek(tasks: Task[], fromMonday: Date, toMonday: Date, makeId: () => string): Task[] {
  const from = weekStart(fromMonday)
  const to = weekStart(toMonday)
  const out: Task[] = []
  for (const t of weekTasks(tasks, from)) {
    const offset = Math.round((parseDateStr(t.date).getTime() - from.getTime()) / 86400000)
    out.push(fresh(t, toDateStr(addDays(to, offset)), makeId()))
  }
  return out
}

/** Day-of-month-aligned copy; days missing in the target month are skipped and counted. */
export function copyMonth(tasks: Task[], fromYM: string, toYM: string, makeId: () => string): { tasks: Task[]; skipped: number } {
  const target = parseMonthKey(toYM)
  const out: Task[] = []
  let skipped = 0
  if (!target) return { tasks: out, skipped }
  const max = daysInMonth(target.getFullYear(), target.getMonth())
  for (const t of tasks) {
    if (!t.date.startsWith(fromYM + "-")) continue
    const day = Number(t.date.slice(8, 10))
    if (day > max) skipped++
    else out.push(fresh(t, `${toYM}-${pad2(day)}`, makeId()))
  }
  return { tasks: out, skipped }
}

export function makeIdFactory(): () => string {
  return newId
}

export function yearOptions(currentYear: number, taskYears: number[], selected: number): number[] {
  const set = new Set<number>([selected, ...taskYears])
  for (let y = currentYear - 10; y <= currentYear + 10; y++) set.add(y)
  return [...set].sort((a, b) => a - b)
}

/** ISO-8601 week number (weeks start Monday; week 1 holds the year's first Thursday). */
export function isoWeek(d: Date): number {
  const thursday = addDays(weekStart(d), 3)
  const jan1 = new Date(thursday.getFullYear(), 0, 1)
  return 1 + Math.floor(Math.round((thursday.getTime() - jan1.getTime()) / 86400000) / 7)
}

/** Mondays offered as copy targets: `before` weeks back to `after` weeks ahead of `around`. */
export function weekChoices(around: Date, before = 12, after = 26): Date[] {
  const start = weekStart(around)
  return Array.from({ length: before + after + 1 }, (_, i) => addDays(start, (i - before) * 7))
}
