import { beforeEach, describe, expect, it } from "vitest"
import * as repo from "../../src/data/repository"
import type { Task } from "../../src/App"
import { toDateStr } from "../../src/dateUtils"

const KEY = "taskmanager_v1"

const task = (over: Partial<Task> = {}): Task => ({
  id: "t1",
  timeSlot: "9:00 AM",
  description: "Write tests",
  priority: "High",
  status: "Not Started",
  duration: "1h",
  notes: "",
  completed: false,
  date: "2026-12-04",
  ...over,
})

beforeEach(() => localStorage.clear())

describe("repository (web / localStorage mode)", () => {
  it("is not desktop in a plain browser", () => {
    expect(repo.isDesktop()).toBe(false)
  })

  it("seeds sample data on first load and persists it", async () => {
    const data = await repo.getAllData()
    expect(data.tasks).toHaveLength(6)
    expect(data.tasks.every(t => t.date === toDateStr(new Date()))).toBe(true)
    expect(data.importantDates).toHaveLength(3)
    expect(data.top3).toHaveLength(3)
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(data)
  })

  it("keeps the storage key so existing browser data survives", async () => {
    localStorage.setItem(KEY, JSON.stringify({ tasks: [task()], importantDates: [], top3: ["", "", ""] }))
    const data = await repo.getAllData()
    expect(data.tasks).toEqual([task()])
  })

  it("falls back to seed data when storage is corrupted", async () => {
    localStorage.setItem(KEY, "{not json")
    const data = await repo.getAllData()
    expect(data.tasks).toHaveLength(6)
  })

  it("adds, updates and deletes a task", async () => {
    await repo.getAllData()
    await repo.addTask(task({ id: "new" }))
    expect((await repo.getAllData()).tasks.find(t => t.id === "new")).toBeDefined()

    await repo.updateTask("new", { status: "Completed", completed: true })
    const updated = (await repo.getAllData()).tasks.find(t => t.id === "new")!
    expect(updated.status).toBe("Completed")
    expect(updated.completed).toBe(true)
    expect(updated.description).toBe("Write tests")

    await repo.deleteTask("new")
    expect((await repo.getAllData()).tasks.find(t => t.id === "new")).toBeUndefined()
    expect((await repo.getAllData()).tasks).toHaveLength(6)
  })

  it("updating an unknown id changes nothing", async () => {
    const before = await repo.getAllData()
    await repo.updateTask("missing", { description: "x" })
    expect(await repo.getAllData()).toEqual(before)
  })

  it("rejects revealInExplorer outside the desktop app", async () => {
    await expect(repo.revealInExplorer("C:\\\\Users\\\\x\\\\a.xlsx")).rejects.toThrow(/desktop app/)
  })

  it("saves top3 and important dates", async () => {
    await repo.setTop3(["a", "b", "c"])
    await repo.setImportantDates([{ id: "d1", date: "2026-12-25", description: "Xmas" }])
    const data = await repo.getAllData()
    expect(data.top3).toEqual(["a", "b", "c"])
    expect(data.importantDates).toEqual([{ id: "d1", date: "2026-12-25", description: "Xmas" }])
  })
})
