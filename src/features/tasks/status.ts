import type { Task } from "../../App"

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
