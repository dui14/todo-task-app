import type { Task } from "../../App"
import { timeSlotMinutes, toDateStr } from "../../dateUtils"

/**
 * Keeps `status` and `completed` in step: choosing "Completed" ticks Done, any other status clears it;
 * ticking Done sets "Completed", unticking returns to "Not Started". A patch that sets both is left alone.
 */
export function syncCompletion(patch: Partial<Task>): Partial<Task> {
  const hasStatus = patch.status !== undefined
  const hasDone = patch.completed !== undefined
  if (hasStatus && !hasDone) return { ...patch, completed: patch.status === "Completed" }
  if (hasDone && !hasStatus) return { ...patch, status: patch.completed ? "Completed" : "Not Started" }
  return patch
}

/**
 * True once the task's start has passed: any task on an earlier day, or a task today whose time slot
 * is at or before `now`. A task today without a valid time slot only counts as started tomorrow.
 */
export function hasStarted(task: Pick<Task, "date" | "timeSlot">, now: Date = new Date()): boolean {
  const today = toDateStr(now)
  if (task.date < today) return true
  if (task.date > today) return false
  const start = timeSlotMinutes(task.timeSlot)
  if (start === Number.MAX_SAFE_INTEGER) return false
  return start <= now.getHours() * 60 + now.getMinutes()
}

/** "Not Started" is only offered while the task's start is still ahead (or it already has that status). */
export function canBeNotStarted(task: Pick<Task, "date" | "timeSlot">, now: Date = new Date()): boolean {
  return !hasStarted(task, now)
}

/** Patch for the Done checkbox. Unticking a task whose start has passed returns it to "In Progress". */
export function doneToggle(task: Pick<Task, "date" | "timeSlot" | "status">, checked: boolean, now: Date = new Date()): Partial<Task> {
  if (checked) return { completed: true, status: "Completed" }
  if (task.status !== "Completed") return { completed: false, status: task.status }
  return { completed: false, status: hasStarted(task, now) ? "In Progress" : "Not Started" }
}
