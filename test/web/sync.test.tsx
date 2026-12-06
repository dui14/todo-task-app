// @vitest-environment-options {"url":"http://localhost:8444/daily"}
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import * as repo from "../../src/data/repository"
import { useDataSync, POLL_MS, EDIT_GRACE_MS } from "../../src/data/useDataSync"
import type { AppData, Task } from "../../src/App"

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

const task = (id: string, description = id): Task => ({
  id, timeSlot: "9:00 AM", description, priority: "Low", status: "Not Started",
  duration: "", notes: "", completed: false, date: "2026-12-06",
})

/** A fake desktop app behind /api: SQLite rows + the revision counter. */
let server: { rev: number; data: AppData; calls: string[] }
function fakeFetch(url: string, init: RequestInit) {
  const cmd = url.replace("/api/", "")
  server.calls.push(cmd)
  const args = init.body ? JSON.parse(String(init.body)) : {}
  const prev = server.rev
  let ok: unknown = null
  if (cmd === "get_revision") ok = server.rev
  else if (cmd === "get_all_data") ok = structuredClone(server.data)
  else if (cmd === "update_task") {
    server.data.tasks = server.data.tasks.map(t => (t.id === args.id ? { ...t, ...args.patch } : t))
    server.rev++
  }
  return Promise.resolve(new Response(JSON.stringify({ ok, prev, rev: server.rev }), { status: 200 }))
}
/** Someone else (the desktop window) writes. */
function remoteEdit(id: string, description: string) {
  server.data.tasks = server.data.tasks.map(t => (t.id === id ? { ...t, description } : t))
  server.rev++
}

let root: Root
let host: HTMLDivElement
let applied: AppData[]

function Probe() {
  useDataSync(d => applied.push(d))
  return null
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] })
  server = { rev: 10, data: { tasks: [task("a", "first")], importantDates: [], top3: [] }, calls: [] }
  vi.stubGlobal("fetch", vi.fn(fakeFetch))
  repo.setKnownRevision(null)
  applied = []
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
  // Well past any earlier edit, so the grace period does not hold the first sync back.
  vi.setSystemTime(Date.now() + 60_000)
  await act(async () => root.render(<Probe />))
  await act(async () => { await vi.advanceTimersByTimeAsync(0) })
})
afterEach(async () => {
  // The write queue is module state: leave it empty for the next test.
  await act(async () => { const done = repo.flushWrites(); await vi.advanceTimersByTimeAsync(0); await done })
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

describe("Live web sync (polling the data revision)", () => {
  it("is a Live origin in this test", () => {
    expect(repo.isLiveWeb()).toBe(true)
  })

  it("polls only the revision while nothing changes", async () => {
    await tick(POLL_MS * 5)
    expect(server.calls.filter(c => c === "get_all_data")).toHaveLength(0)
    expect(server.calls.filter(c => c === "get_revision").length).toBeGreaterThanOrEqual(5)
    expect(applied).toHaveLength(0)
  })

  it("picks up a change made in the app within one poll, without a reload", async () => {
    remoteEdit("a", "changed in the app")
    await tick(POLL_MS)
    expect(applied).toHaveLength(1)
    expect(applied[0].tasks[0].description).toBe("changed in the app")
  })

  it("its own write does not trigger a re-download", async () => {
    const saved = repo.updateTask("a", { description: "typed here" })
    await tick(300)
    await saved
    await tick(POLL_MS * 2)
    expect(server.data.tasks[0].description).toBe("typed here")
    expect(server.calls.filter(c => c === "get_all_data")).toHaveLength(0)
  })

  it("never overwrites what the user is typing: waits until they pause", async () => {
    remoteEdit("a", "from the app")
    // The user types 100 ms before the poll fires.
    await tick(POLL_MS - 100)
    void repo.updateTask("a", { description: "typing" })
    await tick(100)
    expect(applied).toHaveLength(0)
    await tick(EDIT_GRACE_MS + 1000)
    expect(applied).toHaveLength(1)
    // What they typed was saved first, so the refreshed data still has it.
    expect(applied[0].tasks[0].description).toBe("typing")
  })

  it("stops polling while the tab is hidden and checks at once when it comes back", async () => {
    const vis = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden")
    const before = server.calls.length
    await tick(POLL_MS * 4)
    expect(server.calls.length).toBe(before)
    remoteEdit("a", "while hidden")
    vis.mockReturnValue("visible")
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); await vi.advanceTimersByTimeAsync(0) })
    expect(applied.at(-1)?.tasks[0].description).toBe("while hidden")
  })
})
