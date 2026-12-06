import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { WriteQueue, type WriteSink } from "../../src/data/writeQueue"
import type { Task } from "../../src/App"

const task = (id: string): Task => ({
  id, timeSlot: "9:00 AM", description: id, priority: "Low", status: "Not Started",
  duration: "", notes: "", completed: false, date: "2026-12-06",
})

let calls: string[]
let sink: WriteSink
let q: WriteQueue

beforeEach(() => {
  vi.useFakeTimers()
  calls = []
  sink = {
    addTasks: vi.fn(async (tasks: Task[]) => { calls.push(`add:${tasks.map(t => t.id).join(",")}`) }),
    updateTask: vi.fn(async (id: string, patch: Partial<Task>) => { calls.push(`update:${id}:${JSON.stringify(patch)}`) }),
  }
  q = new WriteQueue(sink, { quietMs: 250, maxWaitMs: 1000, now: () => Date.now() })
})
afterEach(() => {
  vi.useRealTimers()
})

describe("WriteQueue", () => {
  it("merges consecutive edits of one task into one update after a pause", async () => {
    q.updateTask("a", { description: "H" })
    q.updateTask("a", { description: "He" })
    q.updateTask("a", { description: "Hello", priority: "High" })
    await vi.advanceTimersByTimeAsync(249)
    expect(calls).toEqual([])
    await vi.advanceTimersByTimeAsync(1)
    expect(calls).toEqual([`update:a:${JSON.stringify({ description: "Hello", priority: "High" })}`])
  })

  it("a long typing burst is still saved within maxWait", async () => {
    for (let i = 0; i < 20; i++) {
      q.updateTask("a", { description: "x".repeat(i + 1) })
      await vi.advanceTimersByTimeAsync(100)
    }
    // 2 s of typing with 100 ms gaps: without maxWait nothing would have been sent yet.
    expect(calls.length).toBeGreaterThanOrEqual(1)
    expect(calls.length).toBeLessThanOrEqual(3)
  })

  it("batches back-to-back adds into one call (one transaction for copy week/month)", async () => {
    const ids = Array.from({ length: 10_000 }, (_, i) => `t${i}`)
    const promises = ids.map(id => q.addTasks([task(id)]))
    await vi.advanceTimersByTimeAsync(0)
    await Promise.all(promises)
    expect(sink.addTasks).toHaveBeenCalledTimes(1)
    expect((sink.addTasks as any).mock.calls[0][0]).toHaveLength(10_000)
  })

  it("keeps the user's order across different kinds of writes", async () => {
    q.addTasks([task("a")])
    q.updateTask("a", { description: "x" })
    q.run(async () => { calls.push("delete:b") })
    q.updateTask("c", { notes: "n" })
    await q.flush()
    expect(calls).toEqual([
      "add:a",
      `update:a:${JSON.stringify({ description: "x" })}`,
      "delete:b",
      `update:c:${JSON.stringify({ notes: "n" })}`,
    ])
  })

  it("does not merge edits of the same task across another write", async () => {
    q.updateTask("a", { description: "1" })
    q.updateTask("b", { description: "2" })
    q.updateTask("a", { description: "3" })
    await q.flush()
    expect(calls).toHaveLength(3)
  })

  it("delivers a backend error to that write's caller and keeps going", async () => {
    sink.updateTask = vi.fn(async () => { throw "db locked" })
    q = new WriteQueue(sink)
    const failed = q.updateTask("a", { description: "x" })
    const after = q.run(async () => { calls.push("next") })
    await q.flush()
    await expect(failed).rejects.toBe("db locked")
    await expect(after).resolves.toBeUndefined()
    expect(calls).toEqual(["next"])
  })

  it("reports pending writes and the last edit time", async () => {
    expect(q.pending).toBe(0)
    q.updateTask("a", { description: "x" })
    expect(q.pending).toBe(1)
    expect(q.lastEditAt).toBe(Date.now())
    await q.flush()
    expect(q.pending).toBe(0)
  })
})
