import type { Workbook, Worksheet } from "exceljs"
import type { AppData } from "../../App"
import { formatRange, formatTimeSlot } from "../../dateUtils"
import { DATE_COLUMNS, importantDatesInScope, metaRows, TASK_COLUMNS, taskToRow, type ExportModel, type ExportScope } from "./model"

/** Already-translated strings for the human-readable sheets. */
export interface ExportLabels {
  timeFormat: "12h" | "24h"
  title: string
  date: string
  time: string
  task: string
  priority: string
  status: string
  duration: string
  notes: string
  done: string
  yes: string
  no: string
  total: string
  completed: string
  inProgress: string
  highPriority: string
  completion: string
  priorityName: (p: string) => string
  statusName: (s: string) => string
}

export const SCOPE_SHEET: Record<ExportScope, string> = { daily: "Daily", weekly: "Weekly", monthly: "Monthly", all: "All tasks" }

function style(ws: Worksheet, headerRow: number, widths: number[], wrapCols: number[] = []) {
  widths.forEach((w, i) => (ws.getColumn(i + 1).width = w))
  ws.eachRow(row =>
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      cell.alignment = { horizontal: "left", vertical: "top", wrapText: wrapCols.includes(col) }
    }),
  )
  ws.getRow(headerRow).font = { bold: true }
  ws.views = [{ state: "frozen", ySplit: headerRow }]
}

function addTable(ws: Worksheet, header: readonly string[], rows: (string | number)[][]) {
  ws.addRow([...header])
  for (const r of rows) ws.addRow(r)
}

function buildWorkbook(ExcelJS: typeof import("exceljs"), model: ExportModel, data: AppData, labels: ExportLabels, exportedAt: Date): Workbook {
  const wb = new ExcelJS.Workbook()
  const range = formatRange(model.start, model.end)

  // Readable: tasks
  const ws = wb.addWorksheet(SCOPE_SHEET[model.scope])
  ws.addRow([`${labels.title}  ${range}`])
  addTable(
    ws,
    [labels.date, labels.time, labels.task, labels.priority, labels.status, labels.duration, labels.notes, labels.done],
    model.tasks.map(t => [
      t.date,
      formatTimeSlot(t.timeSlot, labels.timeFormat),
      t.description,
      labels.priorityName(t.priority),
      labels.statusName(t.status),
      t.duration,
      t.notes,
      t.completed ? labels.yes : labels.no,
    ]),
  )
  style(ws, 2, [12, 10, 44, 12, 14, 12, 36, 8], [3, 7])
  ws.getRow(1).font = { bold: true, size: 13 }

  // Readable: analytics
  const a = model.analytics
  const an = wb.addWorksheet("Analytics")
  an.addRow([`${labels.title}  ${range}`])
  an.addRow([])
  an.addRow([labels.total, String(a.total)])
  an.addRow([labels.completed, String(a.completed)])
  an.addRow([labels.inProgress, String(a.inProgress)])
  an.addRow([labels.highPriority, String(a.highPriority)])
  an.addRow([labels.completion, `${a.completionPct}%`])
  an.addRow([])
  addTable(an, [labels.date, labels.total, labels.completed], a.perDay.map(d => [d.date, String(d.total), String(d.completed)]))
  style(an, 9, [28, 14, 14])
  an.getRow(1).font = { bold: true, size: 13 }
  an.views = [{ state: "frozen", ySplit: 1 }]
  for (let r = 3; r <= 7; r++) an.getRow(r).getCell(1).font = { bold: true }

  // Machine sheets (fixed English headers)
  const meta = wb.addWorksheet("Meta")
  addTable(meta, ["key", "value"], metaRows(model, exportedAt))
  style(meta, 1, [16, 32])

  const dataWs = wb.addWorksheet("Data")
  addTable(dataWs, TASK_COLUMNS, model.tasks.map(taskToRow))
  style(dataWs, 1, [30, 12, 11, 44, 10, 12, 12, 36, 11], [4, 8])

  const dates = wb.addWorksheet("ImportantDates")
  addTable(dates, DATE_COLUMNS, importantDatesInScope(model, data).map(d => [d.id, d.date, d.description]))
  style(dates, 1, [30, 12, 44], [3])

  const top = wb.addWorksheet("Top3")
  addTable(top, ["position", "text"], (model.scope === "all" ? data.top3 : []).map((s, i) => [String(i + 1), s]))
  style(top, 1, [10, 60], [2])
  return wb
}

export async function exportXlsx(model: ExportModel, data: AppData, labels: ExportLabels, exportedAt: Date = new Date()): Promise<Uint8Array> {
  const ExcelJS = (await import("exceljs")).default ?? (await import("exceljs"))
  const wb = buildWorkbook(ExcelJS as typeof import("exceljs"), model, data, labels, exportedAt)
  const buf = await wb.xlsx.writeBuffer()
  return new Uint8Array(buf as ArrayBuffer)
}
