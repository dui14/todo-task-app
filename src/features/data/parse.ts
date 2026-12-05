import type { AppData, ImportantDate, Priority, Status, Task } from "../../App"
import { DATE_COLUMNS, SIGNATURE, TASK_COLUMNS, VERSION, type ExportScope, type Top3, cleanTop } from "./model"
import { TXT_FIRST_LINE, unescapeField } from "./txt"

export const MAX_FILE_BYTES = 10 * 1024 * 1024
export const MAX_TASK_ROWS = 20_000

export interface InvalidRow {
  /** 1-based: spreadsheet row (xlsx, header = 1) or line number (txt). */
  row: number
  reason: string
}

export interface ParsedBackup {
  scope: ExportScope
  rangeStart: string
  rangeEnd: string
  exportedAt: string
  tasks: Task[]
  importantDates: ImportantDate[]
  top3: Top3 | null
  invalid: InvalidRow[]
}

export type ParseResult = { ok: true; backup: ParsedBackup } | { ok: false; error: string }

const PRIORITIES: Priority[] = ["High", "Medium", "Low"]
const STATUSES: Status[] = ["Not Started", "In Progress", "Completed", "Deferred"]
const SCOPES: ExportScope[] = ["daily", "weekly", "monthly", "all"]

class Reject extends Error {}
const reject = (m: string): never => {
  throw new Reject(m)
}

interface RawRow {
  row: number
  cells: string[]
}
interface RawBackup {
  meta: Record<string, string>
  taskHeader: string[]
  tasks: RawRow[]
  dateHeader: string[]
  dates: RawRow[]
  top3: string[]
}

function validDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return false
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3])
}

function colIndex(header: string[], cols: readonly string[], what: string): number[] {
  const idx = cols.map(c => header.indexOf(c))
  const missing = cols.filter((_c, i) => idx[i] < 0)
  if (missing.length) reject(`${what}: missing required column(s) ${missing.join(", ")}`)
  return idx
}

function toTask(cells: string[], idx: number[]): Task | string {
  const [id, date, timeSlot, description, priority, status, duration, notes, completed] = idx.map(i => cells[i] ?? "")
  if (!id.trim()) return "id is empty"
  if (!validDate(date.trim())) return `invalid date "${date}"`
  if (!/^\d{1,2}:\d{2} (AM|PM)$/.test(timeSlot.trim())) return `invalid timeSlot "${timeSlot}"`
  if (!PRIORITIES.includes(priority.trim() as Priority)) return `invalid priority "${priority}"`
  if (!STATUSES.includes(status.trim() as Status)) return `invalid status "${status}"`
  const c = completed.trim().toUpperCase()
  if (c !== "TRUE" && c !== "FALSE") return `invalid completed "${completed}"`
  return {
    id: id.trim(),
    date: date.trim(),
    timeSlot: timeSlot.trim(),
    description,
    priority: priority.trim() as Priority,
    status: status.trim() as Status,
    duration,
    notes,
    completed: c === "TRUE",
  }
}

function toImportantDate(cells: string[], idx: number[]): ImportantDate | string {
  const [id, date, description] = idx.map(i => cells[i] ?? "")
  if (!id.trim()) return "id is empty"
  if (!validDate(date.trim())) return `invalid date "${date}"`
  return { id: id.trim(), date: date.trim(), description }
}

function build(raw: RawBackup): ParsedBackup {
  if (raw.meta.format !== SIGNATURE || raw.meta.version !== VERSION) reject(`Not a TDoTask backup (expected "${SIGNATURE}" version ${VERSION})`)
  const scope = raw.meta.scope as ExportScope
  if (!SCOPES.includes(scope)) reject("Backup scope is missing or unknown")
  if (raw.tasks.length > MAX_TASK_ROWS) reject(`Too many task rows (limit ${MAX_TASK_ROWS})`)

  const invalid: InvalidRow[] = []
  const tIdx = colIndex(raw.taskHeader, TASK_COLUMNS, "Tasks")
  const tasks = new Map<string, Task>()
  const taskRow = new Map<string, number>()
  for (const r of raw.tasks) {
    const res = toTask(r.cells, tIdx)
    if (typeof res === "string") {
      invalid.push({ row: r.row, reason: res })
      continue
    }
    if (tasks.has(res.id)) invalid.push({ row: taskRow.get(res.id)!, reason: `duplicate id "${res.id}" (later row ${r.row} kept)` })
    tasks.set(res.id, res)
    taskRow.set(res.id, r.row)
  }

  const dIdx = colIndex(raw.dateHeader, DATE_COLUMNS, "ImportantDates")
  const dates = new Map<string, ImportantDate>()
  for (const r of raw.dates) {
    const res = toImportantDate(r.cells, dIdx)
    if (typeof res === "string") invalid.push({ row: r.row, reason: `important date: ${res}` })
    else dates.set(res.id, res)
  }
  invalid.sort((a, b) => a.row - b.row)

  const t = raw.top3
  return {
    scope,
    rangeStart: raw.meta.rangeStart ?? "",
    rangeEnd: raw.meta.rangeEnd ?? "",
    exportedAt: raw.meta.exportedAt ?? "",
    tasks: [...tasks.values()],
    importantDates: [...dates.values()],
    top3: scope === "all" ? cleanTop(t) : null,
    invalid,
  }
}

// --- txt ---

function readTxt(text: string): RawBackup {
  const lines = text.replace(/^﻿/, "").split("\n")
  if ((lines[0] ?? "").replace(/\r$/, "").trim() !== TXT_FIRST_LINE) reject(`Missing "${TXT_FIRST_LINE}" signature on the first line`)
  const sections = new Map<string, RawRow[]>()
  let current: RawRow[] | null = null
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].replace(/\r$/, "")
    const sec = /^\[(\w+)\]$/.exec(line)
    if (sec) {
      current = []
      sections.set(sec[1], current)
    } else if (current) {
      current.push({ row: i + 1, cells: line.split("\t").map(unescapeField) })
    }
  }
  for (const s of ["meta", "tasks", "important_dates", "top3"]) if (!sections.has(s)) reject(`Missing [${s}] section`)
  const nonEmpty = (rows: RawRow[]) => rows.filter(r => !(r.cells.length === 1 && r.cells[0] === ""))
  const meta: Record<string, string> = {}
  for (const r of nonEmpty(sections.get("meta")!)) meta[r.cells[0]] = r.cells[1] ?? ""
  const tasks = nonEmpty(sections.get("tasks")!)
  const dates = nonEmpty(sections.get("important_dates")!)
  if (!tasks.length) reject("[tasks] section has no header line")
  if (!dates.length) reject("[important_dates] section has no header line")
  return {
    meta,
    taskHeader: tasks[0].cells,
    tasks: tasks.slice(1),
    dateHeader: dates[0].cells,
    dates: dates.slice(1),
    top3: sections.get("top3")!.map(r => r.cells[0] ?? ""),
  }
}

// --- xlsx ---

function cellText(v: unknown): string {
  if (v === null || v === undefined) return ""
  if (typeof v === "string") return v
  if (typeof v === "number" || typeof v === "boolean") return typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : String(v)
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  if (typeof v === "object") {
    const o = v as { richText?: { text: string }[]; text?: unknown; result?: unknown }
    if (o.richText) return o.richText.map(r => r.text).join("")
    if (o.text !== undefined) return cellText(o.text)
    if (o.result !== undefined) return cellText(o.result)
  }
  return String(v)
}

async function readXlsx(bytes: Uint8Array): Promise<RawBackup> {
  const mod = await import("exceljs")
  const ExcelJS = mod.default ?? mod
  const wb = new ExcelJS.Workbook()
  try {
    await wb.xlsx.load(bytes as unknown as ArrayBuffer)
  } catch {
    return reject("The file could not be read as an .xlsx workbook")
  }
  const grid = (name: string): RawRow[] => {
    const ws = wb.getWorksheet(name)
    if (!ws) return reject(`Missing sheet "${name}"`)
    const rows: RawRow[] = []
    const cols = ws.columnCount
    ws.eachRow({ includeEmpty: false }, (row, n) => {
      const cells: string[] = []
      for (let c = 1; c <= cols; c++) cells.push(cellText(row.getCell(c).value))
      if (cells.some(x => x !== "")) rows.push({ row: n, cells })
    })
    return rows
  }
  const meta: Record<string, string> = {}
  for (const r of grid("Meta").slice(1)) meta[r.cells[0]] = r.cells[1] ?? ""
  const tasks = grid("Data")
  const dates = grid("ImportantDates")
  const top = grid("Top3")
  if (!tasks.length) reject('Sheet "Data" has no header row')
  if (!dates.length) reject('Sheet "ImportantDates" has no header row')
  return {
    meta,
    taskHeader: tasks[0].cells,
    tasks: tasks.slice(1),
    dateHeader: dates[0].cells,
    dates: dates.slice(1),
    top3: top.slice(1).map(r => r.cells[1] ?? ""),
  }
}

async function readBytes(file: File): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === "function") return new Uint8Array(await file.arrayBuffer())
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => resolve(new Uint8Array(fr.result as ArrayBuffer))
    fr.onerror = () => reject(fr.error)
    fr.readAsArrayBuffer(file)
  })
}

export async function parseBackup(file: File): Promise<ParseResult> {
  try {
    const name = file.name.toLowerCase()
    const isXlsx = name.endsWith(".xlsx")
    if (!isXlsx && !name.endsWith(".txt")) reject("Only .xlsx and .txt backups can be imported")
    if (file.size > MAX_FILE_BYTES) reject("File is larger than 10 MB")
    const bytes = await readBytes(file)
    const raw = isXlsx ? await readXlsx(bytes) : readTxt(new TextDecoder("utf-8").decode(bytes))
    return { ok: true, backup: build(raw) }
  } catch (e) {
    if (e instanceof Reject) return { ok: false, error: e.message }
    return { ok: false, error: "The file could not be read" }
  }
}

export function previewImport(current: AppData, backup: Pick<ParsedBackup, "tasks" | "invalid">): { added: number; updated: number; invalid: number } {
  const ids = new Set(current.tasks.map(t => t.id))
  let updated = 0
  for (const t of backup.tasks) if (ids.has(t.id)) updated++
  return { added: backup.tasks.length - updated, updated, invalid: backup.invalid.length }
}
