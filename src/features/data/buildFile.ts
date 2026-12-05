import type { AppData } from "../../App"
import type { MessageKey } from "../../i18n"
import { buildExportModel, exportFileName, type ExportScope } from "./model"
import { exportTxt } from "./txt"
import { exportXlsx, type ExportLabels } from "./xlsx"

export type ExportFormat = "xlsx" | "txt"
type T = (key: MessageKey, vars?: Record<string, string | number>) => string

export const MIME: Record<ExportFormat, string> = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  txt: "text/plain;charset=utf-8",
}

export function makeLabels(t: T, timeFormat: "12h" | "24h"): ExportLabels {
  return {
    timeFormat,
    title: t("data.xlsx.title"),
    date: t("table.date"),
    time: t("table.time"),
    task: t("table.task"),
    priority: t("table.priority"),
    status: t("table.status"),
    duration: t("table.duration"),
    notes: t("table.notes"),
    done: t("table.done"),
    yes: t("data.xlsx.yes"),
    no: t("data.xlsx.no"),
    total: t("data.xlsx.total"),
    completed: t("data.xlsx.completed"),
    inProgress: t("data.xlsx.inProgress"),
    highPriority: t("data.xlsx.highPriority"),
    completion: t("data.xlsx.completion"),
    priorityName: p => t(`priority.${p}` as MessageKey),
    statusName: s => t(`status.${s}` as MessageKey),
  }
}

export async function buildExportFile(
  data: AppData,
  scope: ExportScope,
  anchor: Date,
  format: ExportFormat,
  t: T,
  timeFormat: "12h" | "24h",
  now: Date = new Date(),
): Promise<{ name: string; bytes: Uint8Array; mime: string }> {
  const model = buildExportModel(data, scope, anchor)
  const bytes = format === "xlsx" ? await exportXlsx(model, data, makeLabels(t, timeFormat), now) : new TextEncoder().encode(exportTxt(model, data, now))
  return { name: exportFileName(now, format), bytes, mime: MIME[format] }
}
