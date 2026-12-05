import type { AppData } from "../../App"
import { DATE_COLUMNS, importantDatesInScope, metaRows, SIGNATURE, TASK_COLUMNS, taskToRow, VERSION, type ExportModel } from "./model"

export const TXT_FIRST_LINE = `${SIGNATURE} v${VERSION}`

export function escapeField(v: string): string {
  return v.replace(/\\/g, "\\\\").replace(/\t/g, "\\t").replace(/\n/g, "\\n").replace(/\r/g, "\\r")
}

export function unescapeField(v: string): string {
  return v.replace(/\\(.)/g, (_m, c: string) => (c === "t" ? "\t" : c === "n" ? "\n" : c === "r" ? "\r" : c))
}

export function exportTxt(model: ExportModel, data: AppData, exportedAt: Date = new Date()): string {
  const line = (cells: readonly string[]) => cells.map(escapeField).join("\t")
  const out: string[] = [TXT_FIRST_LINE, "[meta]"]
  for (const [k, v] of metaRows(model, exportedAt)) out.push(line([k, v]))
  out.push("[tasks]", line(TASK_COLUMNS))
  for (const t of model.tasks) out.push(line(taskToRow(t)))
  out.push("[important_dates]", line(DATE_COLUMNS))
  for (const d of importantDatesInScope(model, data)) out.push(line([d.id, d.date, d.description]))
  out.push("[top3]")
  for (const s of model.scope === "all" ? data.top3 : []) out.push(line([s]))
  return out.join("\n") + "\n"
}
