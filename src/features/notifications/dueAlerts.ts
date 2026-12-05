import type { Task } from "../../App"
import { timeSlotMinutes, toDateStr } from "../../dateUtils"
import type { NotificationPrefs } from "../../settings/types"

export interface DueAlert {
  key: string
  kind: "before" | "start"
  task: Task
  minutesLeft: number
}

/** Pure: which alerts should fire right now. Keys ignore the lead time so changing it never re-fires a sent alert. */
export function dueAlerts(tasks: Task[], now: Date, prefs: NotificationPrefs, sent: ReadonlySet<string>): DueAlert[] {
  if (!prefs.enabled) return []
  const today = toDateStr(now)
  const out: DueAlert[] = []
  for (const task of tasks) {
    if (task.date !== today || task.completed || task.status === "Completed" || task.status === "Deferred") continue
    const mins = timeSlotMinutes(task.timeSlot)
    if (mins === Number.MAX_SAFE_INTEGER) continue
    const at = new Date(now)
    at.setHours(Math.floor(mins / 60), mins % 60, 0, 0)
    const diff = Math.round((at.getTime() - now.getTime()) / 60_000)
    const base = `${task.id}@${task.date} ${task.timeSlot}`
    const lead = prefs.beforeMinutes
    if (prefs.beforeEnabled && diff <= lead && diff > Math.max(lead - 5, 0)) {
      const key = `${base}#before`
      if (!sent.has(key)) out.push({ key, kind: "before", task, minutesLeft: diff })
    }
    if (prefs.atStart && diff <= 0 && diff > -5) {
      const key = `${base}#start`
      if (!sent.has(key)) out.push({ key, kind: "start", task, minutesLeft: diff })
    }
  }
  return out
}
