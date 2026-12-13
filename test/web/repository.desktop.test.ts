import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const invoke = vi.fn()
vi.mock("@tauri-apps/api/core", () => ({ invoke: (...a: unknown[]) => invoke(...a) }))

import * as repo from "../../src/data/repository"

beforeEach(() => {
  invoke.mockReset().mockResolvedValue(undefined)
  ;(window as any).__TAURI_INTERNALS__ = {}
  localStorage.clear()
})
afterEach(() => {
  delete (window as any).__TAURI_INTERNALS__
})

describe("repository (desktop / Tauri mode)", () => {
  it("detects Tauri", () => {
    expect(repo.isDesktop()).toBe(true)
  })

  it("routes every operation to the matching IPC command with camelCase args", async () => {
    const data = { tasks: [], importantDates: [], top3: ["", "", ""] }
    invoke.mockResolvedValueOnce(data)
    expect(await repo.getAllData()).toBe(data)

    const t = { id: "1", timeSlot: "9:00 AM", description: "d", priority: "High", status: "Not Started", duration: "", notes: "", completed: false, date: "2026-12-04" } as const
    await repo.addTask(t)
    await repo.updateTask("1", { completed: true })
    await repo.deleteTask("1")
    await repo.setTop3(["a", "b", "c"])
    await repo.setImportantDates([])

    expect(invoke.mock.calls).toEqual([
      ["get_all_data", undefined],
      ["add_task", { task: t }],
      ["update_task", { id: "1", patch: { completed: true } }],
      ["delete_task", { id: "1" }],
      ["set_top3", { top3: ["a", "b", "c"] }],
      ["set_important_dates", { dates: [] }],
    ])
  })

  it("never touches localStorage in desktop mode", async () => {
    invoke.mockResolvedValueOnce({ tasks: [], importantDates: [], top3: ["", "", ""] })
    await repo.getAllData()
    expect(localStorage.length).toBe(0)
  })

  it("propagates backend errors", async () => {
    invoke.mockRejectedValueOnce("db locked")
    await expect(repo.deleteTask("1")).rejects.toBe("db locked")
  })

  it("reveals a file in Explorer through IPC", async () => {
    const path = "C:\\Users\\x\\Downloads\\a.xlsx"
    await repo.revealInExplorer(path)
    expect(invoke).toHaveBeenCalledWith("reveal_in_explorer", { path })
  })
})
