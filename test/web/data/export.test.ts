import { describe, expect, it } from "vitest"
import { applyImport } from "../../../src/data/repository"
import { buildExportModel, exportFileName } from "../../../src/features/data/model"
import { exportTxt } from "../../../src/features/data/txt"
import { exportXlsx } from "../../../src/features/data/xlsx"
import { parseBackup, previewImport } from "../../../src/features/data/parse"
import { labels, sample, task } from "./fixtures"

const ids = (m: { tasks: { id: string }[] }) => m.tasks.map(t => t.id)
const ymd = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
const file = (content: BlobPart, name: string) => new File([content], name)

describe("buildExportModel", () => {
  it("daily", () => {
    const m = buildExportModel(sample, "daily", new Date(2026, 11, 2))
    expect(ids(m)).toEqual(["c", "b"]) // 9:00 AM before 2:30 PM
    expect(m.analytics).toMatchObject({ total: 2, completed: 1, inProgress: 1, highPriority: 1, completionPct: 50 })
    expect(m.analytics.perDay).toEqual([{ date: "2026-12-02", total: 2, completed: 1 }])
  })
  it("weekly is Monday-Sunday across a month boundary", () => {
    const m = buildExportModel(sample, "weekly", new Date(2026, 11, 2))
    expect(ymd(m.start)).toBe("2026-11-30")
    expect(ymd(m.end)).toBe("2026-12-6")
    expect(ids(m)).toEqual(["a", "c", "b", "d"])
    expect(m.analytics.total).toBe(4)
    expect(buildExportModel(sample, "weekly", new Date(2026, 11, 6)).start.getDate()).toBe(30) // Sunday stays in its week
  })
  it("monthly", () => {
    const m = buildExportModel(sample, "monthly", new Date(2026, 11, 20))
    expect(ymd(m.start)).toBe("2026-12-1")
    expect(ymd(m.end)).toBe("2026-12-31")
    expect(ids(m)).toEqual(["c", "b", "d", "e"])
    expect(m.analytics.completionPct).toBe(25)
  })
  it("all uses min..max task date, anchor when empty", () => {
    const m = buildExportModel(sample, "all", new Date(2026, 0, 1))
    expect(ymd(m.start)).toBe("2026-11-15")
    expect(ymd(m.end)).toBe("2026-12-7")
    expect(m.tasks).toHaveLength(6)
    const e = buildExportModel({ ...sample, tasks: [] }, "all", new Date(2026, 5, 9))
    expect(ymd(e.start)).toBe("2026-6-9")
    expect(e.analytics.completionPct).toBe(0)
  })
})

describe("exportFileName", () => {
  it("uses local time", () => {
    expect(exportFileName(new Date(2026, 11, 4, 15, 30, 5), "xlsx")).toBe("TDoTask-26-12-04-15-30-05.xlsx")
    expect(exportFileName(new Date(2026, 0, 2, 3, 4, 5), "txt")).toBe("TDoTask-26-01-02-03-04-05.txt")
  })
})

describe("xlsx round trip", () => {
  it("styles every cell left, bold header, frozen, and re-imports identically", async () => {
    const model = buildExportModel(sample, "all", new Date(2026, 11, 4))
    const bytes = await exportXlsx(model, sample, labels, new Date(2026, 11, 4, 10))
    const ExcelJS = (await import("exceljs")).default
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(bytes as unknown as ArrayBuffer)
    expect(wb.worksheets.map(w => w.name)).toEqual(["All tasks", "Analytics", "Meta", "Data", "ImportantDates", "Top3"])
    for (const ws of wb.worksheets) {
      ws.eachRow(row => row.eachCell(cell => expect(cell.alignment?.horizontal, `${ws.name}!${cell.address}`).toBe("left")))
      const header = ws.name === "All tasks" || ws.name === "Analytics" ? undefined : ws.getRow(1)
      if (header) header.eachCell(c => expect(c.font?.bold).toBe(true))
    }
    const readable = wb.getWorksheet("All tasks")!
    expect(readable.getRow(1).getCell(1).value).toBe("TDoTask  15/11/26 - 07/12/26")
    readable.getRow(2).eachCell(c => expect(c.font?.bold).toBe(true))
    expect(readable.views[0]).toMatchObject({ state: "frozen", ySplit: 2 })
    expect(wb.getWorksheet("Data")!.views[0]).toMatchObject({ state: "frozen", ySplit: 1 })

    const res = await parseBackup(file(bytes as BlobPart, "x.xlsx"))
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.backup.tasks).toEqual(model.tasks)
    expect(res.backup.importantDates).toEqual(sample.importantDates)
    expect(res.backup.top3).toEqual(sample.top3)
    expect(res.backup.scope).toBe("all")
    expect(res.backup.invalid).toEqual([])
  }, 20000)

  it("scoped export keeps only in-range important dates and no top3", async () => {
    const model = buildExportModel(sample, "weekly", new Date(2026, 11, 2))
    const res = await parseBackup(file((await exportXlsx(model, sample, labels)) as BlobPart, "w.xlsx"))
    if (!res.ok) throw new Error(res.error)
    expect(res.backup.importantDates.map(d => d.id)).toEqual(["i1"])
    expect(res.backup.top3).toBeNull()
    expect(res.backup.rangeStart).toBe("2026-11-30")
  }, 20000)
})

describe("txt round trip", () => {
  it("escapes tab/newline/backslash and keeps CJK + Vietnamese", async () => {
    const tricky = task({ id: "x1", description: "a\tb\nc\\n d\r\ne", notes: "Việt Nam 日本語 中文 \\t", date: "2026-12-03" })
    const data = { ...sample, tasks: [tricky, ...sample.tasks], top3: ["một\t2", "二", "三\n"] as [string, string, string] }
    const model = buildExportModel(data, "all", new Date(2026, 11, 4))
    const text = exportTxt(model, data)
    expect(text.startsWith("TDoTask backup v1\n[meta]\n")).toBe(true)
    const res = await parseBackup(file(new TextEncoder().encode(text), "b.txt"))
    if (!res.ok) throw new Error(res.error)
    expect(res.backup.tasks).toEqual(model.tasks)
    expect(res.backup.tasks.find(t => t.id === "x1")).toEqual(tricky)
    expect(res.backup.top3).toEqual(data.top3)
    expect(res.backup.importantDates).toEqual(data.importantDates)
  })
})

describe("parse rejections", () => {
  const goodTxt = () => exportTxt(buildExportModel(sample, "all", new Date(2026, 11, 4)), sample)
  const rejected = async (f: File) => {
    const r = await parseBackup(f)
    expect(r.ok).toBe(false)
    return r.ok ? "" : r.error
  }
  it("missing signature", async () => {
    expect(await rejected(file(goodTxt().replace("TDoTask backup v1", "Something"), "a.txt"))).toMatch(/signature/)
  })
  it("wrong version in meta", async () => {
    expect(await rejected(file(goodTxt().replace("version\t1", "version\t2"), "a.txt"))).toMatch(/TDoTask backup/)
  })
  it("missing columns / sections", async () => {
    expect(await rejected(file(goodTxt().replace("\tpriority\t", "\tprio\t"), "a.txt"))).toMatch(/priority/)
    expect(await rejected(file(goodTxt().replace("[top3]", "[nope]"), "a.txt"))).toMatch(/top3/)
  })
  it("missing xlsx column and garbage xlsx", async () => {
    const ExcelJS = (await import("exceljs")).default
    const wb = new ExcelJS.Workbook()
    wb.addWorksheet("Meta").addRows([["key", "value"], ["format", "TDoTask backup"], ["version", "1"], ["scope", "all"]])
    wb.addWorksheet("Data").addRow(["id", "date"])
    wb.addWorksheet("ImportantDates").addRow(["id", "date", "description"])
    wb.addWorksheet("Top3").addRow(["position", "text"])
    const bytes = new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer)
    expect(await rejected(file(bytes as BlobPart, "a.xlsx"))).toMatch(/missing required column/)
    expect(await rejected(file("not a zip", "a.xlsx"))).toMatch(/could not be read/)
  })
  it("more than 20 000 task rows", async () => {
    const lines = ["TDoTask backup v1", "[meta]", "format\tTDoTask backup", "version\t1", "scope\tall", "[tasks]", "id\tdate\ttimeSlot\tdescription\tpriority\tstatus\tduration\tnotes\tcompleted"]
    const row = (i: number) => `id${i}\t2026-12-01\t9:00 AM\tx\tLow\tNot Started\t\t\tFALSE`
    for (let i = 0; i < 20000; i++) lines.push(row(i))
    const ok = await parseBackup(file([...lines, "[important_dates]", "id\tdate\tdescription", "[top3]", "", "", ""].join("\n"), "a.txt"))
    expect(ok.ok).toBe(true)
    lines.push(row(20000))
    const tooMany = await parseBackup(file([...lines, "[important_dates]", "id\tdate\tdescription", "[top3]"].join("\n"), "a.txt"))
    expect(tooMany).toEqual({ ok: false, error: expect.stringMatching(/Too many/) })
  })
  it("wrong extension and >10 MB", async () => {
    expect(await rejected(file(goodTxt(), "a.csv"))).toMatch(/\.xlsx and \.txt/)
    expect(await rejected(file(new Uint8Array(10 * 1024 * 1024 + 1), "a.txt"))).toMatch(/10 MB/)
  })
})

describe("per-row validation (Review Focus 2)", () => {
  it("reports invalid priority and impossible date, keeps the rest", async () => {
    const text = exportTxt(buildExportModel(sample, "all", new Date(2026, 11, 4)), sample)
      .replace("a\t2026-11-30\t10:00 AM\tMon task\tHigh", "a\t2026-11-30\t10:00 AM\tMon task\tUrgent")
      .replace("d\t2026-12-06", "d\t2026-02-30")
    const r = await parseBackup(file(text, "h.txt"))
    if (!r.ok) throw new Error(r.error)
    expect(r.backup.tasks.map(t => t.id).sort()).toEqual(["b", "c", "e", "f"])
    expect(r.backup.invalid).toHaveLength(2)
    expect(r.backup.invalid.map(i => i.reason).join("|")).toMatch(/priority.*Urgent.*|date.*2026-02-30/s)
    const lines = text.split("\n")
    for (const inv of r.backup.invalid) expect(lines[inv.row - 1]).toMatch(/Urgent|2026-02-30/)
  })
  it("duplicate ids keep the last row and are reported", async () => {
    const text = exportTxt(buildExportModel(sample, "all", new Date(2026, 11, 4)), sample).replace(
      "[important_dates]",
      "f\t2026-11-16\t9:00 AM\tdup\tLow\tNot Started\t\t\tFALSE\n[important_dates]",
    )
    const r = await parseBackup(file(text, "d.txt"))
    if (!r.ok) throw new Error(r.error)
    expect(r.backup.tasks.filter(t => t.id === "f")).toEqual([expect.objectContaining({ description: "dup" })])
    expect(r.backup.invalid).toHaveLength(1)
    expect(r.backup.invalid[0].reason).toMatch(/duplicate/)
  })
})

describe("import idempotence (Review Focus 1)", () => {
  it("merge twice leaves no duplicates; second preview adds nothing", () => {
    const backup = { tasks: sample.tasks, invalid: [] }
    const cur = { tasks: [task({ id: "zzz" })], importantDates: [], top3: ["", "", ""] as [string, string, string] }
    expect(previewImport(cur, backup)).toEqual({ added: 6, updated: 0, invalid: 0 })
    const p = { mode: "merge" as const, tasks: sample.tasks, importantDates: sample.importantDates, top3: null }
    const once = applyImport(cur, p)
    const twice = applyImport(once, p)
    expect(new Set(twice.tasks.map(t => t.id)).size).toBe(twice.tasks.length)
    expect(twice.tasks).toHaveLength(7)
    expect(twice.importantDates).toHaveLength(2)
    expect(previewImport(once, backup)).toEqual({ added: 0, updated: 6, invalid: 0 })
  })
})
