import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

const calls: string[] = []
const saveExportFile = vi.fn(async (name: string): Promise<{ path: string | null }> => {
  calls.push(`save:${name}`)
  return { path: "/home/x/Downloads/" + name }
})
const importData = vi.fn(async (_p: unknown) => {
  calls.push("import")
})
const revealInExplorer = vi.fn(async (_path: string) => {})
vi.mock("../../../src/data/repository", () => ({
  saveExportFile: (name: string) => saveExportFile(name),
  importData: (p: unknown) => importData(p),
  revealInExplorer: (path: string) => revealInExplorer(path),
}))

import DataSettings from "../../../src/features/data/DataSettings"
import { buildExportModel } from "../../../src/features/data/model"
import { exportTxt } from "../../../src/features/data/txt"
import { sample } from "./fixtures"

let root: Root
let host: HTMLDivElement
const $ = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const must = (id: string) => {
  const el = $(id)
  if (!el) throw new Error(`missing ${id}`)
  return el
}
const click = (id: string) => act(async () => void must(id).click())
const text = (id: string) => $(id)?.textContent ?? ""
// The first export lazily loads exceljs; under a parallel full run that can take > 4 s.
async function waitFor(fn: () => void, ms = 12_000) {
  const end = Date.now() + ms
  for (;;) {
    try {
      fn()
      return
    } catch (e) {
      if (Date.now() > end) throw e
      await act(async () => void (await new Promise(r => setTimeout(r, 20))))
    }
  }
}
const setFile = (f: File) =>
  act(async () => {
    const input = must("import-file-input") as HTMLInputElement
    Object.defineProperty(input, "files", { value: [f], configurable: true })
    input.dispatchEvent(new Event("change", { bubbles: true }))
  })
const mount = (el: React.ReactElement) => act(async () => root.render(el))

const backupFile = (scope: "all" | "weekly") => new File([exportTxt(buildExportModel(sample, scope, new Date(2026, 11, 2)), sample)], "b.txt")

async function openDialog(scope: "all" | "weekly", onImported = vi.fn()) {
  await mount(<DataSettings data={{ ...sample, tasks: sample.tasks.slice(0, 2) }} onImported={onImported} />)
  await setFile(backupFile(scope))
  await waitFor(() => must("import-dialog"))
  return onImported
}

beforeEach(() => {
  calls.length = 0
  saveExportFile.mockClear()
  importData.mockClear()
  revealInExplorer.mockClear()
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe("DataSettings", () => {
  it("exports with a timestamped name and shows the saved path as a reveal control", async () => {
    await mount(<DataSettings data={sample} onImported={() => {}} />)
    await click("export-btn")
    await waitFor(() => expect(text("data-status")).toMatch(/^Saved to .*TDoTask-/))
    expect(saveExportFile.mock.calls[0][0]).toMatch(/^TDoTask-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}\.xlsx$/)
    const pathBtn = must("export-path")
    expect(pathBtn.textContent).toMatch(/TDoTask-.*\.xlsx$/)
    expect(pathBtn.getAttribute("title")).toBe(pathBtn.textContent)
    await act(async () => void pathBtn.click())
    expect(revealInExplorer).toHaveBeenCalledWith(pathBtn.textContent)
  }, 30_000)

  it("does not show a path control when the download has no saved path", async () => {
    saveExportFile.mockResolvedValueOnce({ path: null })
    await mount(<DataSettings data={sample} onImported={() => {}} />)
    await click("export-btn")
    await waitFor(() => expect(text("data-status")).toMatch(/^Downloaded /))
    expect($("export-path")).toBeNull()
  }, 30_000)

  it("hides the date input for All and exports txt", async () => {
    await mount(<DataSettings data={sample} onImported={() => {}} />)
    expect($("export-date")).not.toBeNull()
    await click("export-scope-all")
    expect($("export-date")).toBeNull()
    await click("export-format-txt")
    await click("export-btn")
    await waitFor(() => expect(saveExportFile).toHaveBeenCalled())
    expect(saveExportFile.mock.calls[0][0]).toMatch(/\.txt$/)
  })

  it("uses a week stepper for Weekly and a month stepper for Monthly instead of a day picker", async () => {
    await mount(<DataSettings data={sample} onImported={() => {}} />)
    await click("export-scope-weekly")
    expect($("export-date")).toBeNull()
    const week = text("export-period-label")
    expect(week).toMatch(/^\d{2}\/\d{2} – \d{2}\/\d{2}\/\d{2}$/)
    await click("export-next")
    expect(text("export-period-label")).not.toBe(week)
    await click("export-prev")
    expect(text("export-period-label")).toBe(week)
    await click("export-scope-monthly")
    expect($("export-date")).toBeNull()
    const month = text("export-period-label")
    await click("export-next")
    expect(text("export-period-label")).not.toBe(month)
  })

  it("shows an inline error when saving fails", async () => {
    saveExportFile.mockRejectedValueOnce(new Error("disk full"))
    await mount(<DataSettings data={sample} onImported={() => {}} />)
    await click("export-btn")
    await waitFor(() => expect(text("data-status")).toContain("disk full"))
  })

  it("rejects a bad file without opening the dialog", async () => {
    await mount(<DataSettings data={sample} onImported={() => {}} />)
    await setFile(new File(["x"], "a.csv"))
    await waitFor(() => expect(text("data-status")).toMatch(/Cannot import/))
    expect($("import-dialog")).toBeNull()
  })

  it("makes the safety backup before importing, then reloads", async () => {
    const onImported = await openDialog("all")
    expect(text("import-counts")).toBe("4 new, 2 updated, 0 invalid")
    await click("import-confirm-btn")
    await waitFor(() => expect(text("data-status")).toMatch(/Imported/))
    expect(calls[0]).toMatch(/^save:TDoTask-.*\.xlsx$/)
    expect(calls[1]).toBe("import")
    expect(importData).toHaveBeenCalledWith(expect.objectContaining({ mode: "merge" }))
    expect(onImported).toHaveBeenCalledTimes(1)
    expect($("import-dialog")).toBeNull()
  })

  it("aborts when the safety backup fails", async () => {
    saveExportFile.mockRejectedValueOnce(new Error("no space"))
    const onImported = await openDialog("all")
    await click("import-confirm-btn")
    await waitFor(() => expect(document.body.textContent).toMatch(/Safety backup failed/))
    expect(importData).not.toHaveBeenCalled()
    expect(onImported).not.toHaveBeenCalled()
    expect($("import-dialog")).not.toBeNull()
  })

  it("disables replace for a non-All backup", async () => {
    await openDialog("weekly")
    expect((must("import-mode-replace") as HTMLInputElement).disabled).toBe(true)
    expect((must("import-mode-merge") as HTMLInputElement).checked).toBe(true)
  })

  it("requires the confirm checkbox for replace", async () => {
    await openDialog("all")
    await click("import-mode-replace")
    const btn = must("import-confirm-btn") as HTMLButtonElement
    expect(btn.disabled).toBe(true)
    await click("import-replace-confirm")
    expect(btn.disabled).toBe(false)
    await click("import-confirm-btn")
    await waitFor(() => expect(importData).toHaveBeenCalledWith(expect.objectContaining({ mode: "replace" })))
  })

  it("closes on Escape", async () => {
    await openDialog("all")
    await act(async () => void must("import-dialog").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })))
    expect($("import-dialog")).toBeNull()
  })
})
