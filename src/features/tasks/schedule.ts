import type { Task } from "../../App"
import { timeSlotMinutes } from "../../dateUtils"

const DAY_MINUTES = 24 * 60

/** Minutes in a stored duration such as "45m", "2h" or "30s"; 0 when empty or unreadable. */
export function durationMinutes(s: string): number {
  const m = s?.trim().match(/^(\d+(?:\.\d+)?)\s*(seconds?|minutes?|hours?|s|m|h)$/i)
  if (!m) return 0
  const n = parseFloat(m[1])
  const raw = m[2].toLowerCase()
  if (raw === "h" || raw.startsWith("hou")) return n * 60
  if (raw === "s" || raw.startsWith("sec")) return n / 60
  return n
}

export interface Gap {
  /** Minutes from this task's start to the next task's start (or to midnight). */
  minutes: number
  /** Time slot of the next task on the same day; null when the gap runs to the end of the day. */
  nextSlot: string | null
}

/**
 * Free time after `task` on its day: up to the start of the next later task, else up to midnight.
 * Tasks starting at the same minute are not counted as "next". Null when the task has no valid time.
 */
export function gapAfter(task: Pick<Task, "id" | "date" | "timeSlot">, tasks: Pick<Task, "id" | "date" | "timeSlot">[]): Gap | null {
  const start = timeSlotMinutes(task.timeSlot)
  if (start === Number.MAX_SAFE_INTEGER) return null
  let next: { min: number; slot: string } | null = null
  for (const o of tasks) {
    if (o.id === task.id || o.date !== task.date) continue
    const m = timeSlotMinutes(o.timeSlot)
    if (m === Number.MAX_SAFE_INTEGER || m <= start) continue
    if (!next || m < next.min) next = { min: m, slot: o.timeSlot }
  }
  return next ? { minutes: next.min - start, nextSlot: next.slot } : { minutes: DAY_MINUTES - start, nextSlot: null }
}

/** True when the task's duration runs past the start of the next task (or past midnight). */
export function overlapsNext(task: Pick<Task, "id" | "date" | "timeSlot" | "duration">, tasks: Pick<Task, "id" | "date" | "timeSlot">[]): boolean {
  const gap = gapAfter(task, tasks)
  return gap !== null && durationMinutes(task.duration) > gap.minutes
}

/** Short label for a span of minutes: "45m", "2h", "1h 30m". */
export function formatMinutes(total: number): string {
  const m = Math.floor(total)
  const h = Math.floor(m / 60)
  const r = m % 60
  if (h === 0) return `${r}m`
  return r === 0 ? `${h}h` : `${h}h ${r}m`
}
