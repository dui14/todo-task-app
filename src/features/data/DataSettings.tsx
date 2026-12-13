import { useRef, useState } from "react"
import type { AppData } from "../../App"
import { importData, revealInExplorer, saveExportFile } from "../../data/repository"
import { toDateStr, parseDateStr, formatDMY } from "../../dateUtils"
import { useT, type MessageKey } from "../../i18n"
import { useSettings } from "../../settings/SettingsContext"
import { buildExportFile, type ExportFormat } from "./buildFile"
import ImportDialog from "./ImportDialog"
import { weekRange, type ExportScope } from "./model"
import { parseBackup, previewImport, type ParsedBackup } from "./parse"
import "./data.css"

export interface DataSettingsProps {
  data: AppData
  /** Reload app data after a successful import. */
  onImported: () => Promise<void> | void
}

const SCOPES: ExportScope[] = ["daily", "weekly", "monthly", "all"]
const FORMATS: ExportFormat[] = ["xlsx", "txt"]
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e))

type Status = { kind: "ok"; text: string; path?: string } | { kind: "error"; text: string } | null

/** Moves the export anchor by whole weeks or months; the anchor's own week/month is what gets exported. */
export function shiftAnchor(anchor: string, scope: "weekly" | "monthly", step: number): string {
  const d = parseDateStr(anchor)
  if (scope === "weekly") return toDateStr(new Date(d.getFullYear(), d.getMonth(), d.getDate() + step * 7))
  return toDateStr(new Date(d.getFullYear(), d.getMonth() + step, 1))
}

function SavedPathLabel({ path }: { path: string }) {
  const { t } = useT()
  const marker = "\u0001"
  const [before, after] = t("data.export.savedTo", { path: marker }).split(marker)
  return (
    <>
      {before}
      <button
        type="button"
        className="data-export-path"
        data-testid="export-path"
        title={path}
        onClick={() => { void revealInExplorer(path) }}
      >
        {path}
      </button>
      {after}
    </>
  )
}

function PeriodStepper({ scope, anchor, onChange }: { scope: "weekly" | "monthly"; anchor: string; onChange: (a: string) => void }) {
  const { t, locale } = useT()
  const d = parseDateStr(anchor)
  const weekly = scope === "weekly"
  let label: string
  if (weekly) {
    const [start, end] = weekRange(d)
    label = `${formatDMY(start).slice(0, 5)} – ${formatDMY(end)}`
  } else {
    label = d.toLocaleDateString(locale, { month: "long", year: "numeric" })
  }
  return (
    <div className="data-period" role="group" aria-label={weekly ? t("data.export.week") : t("data.export.month")} data-testid="export-period">
      <button type="button" className="data-period-btn" data-testid="export-prev"
        aria-label={weekly ? t("data.export.prevWeek") : t("data.export.prevMonth")}
        onClick={() => onChange(shiftAnchor(anchor, scope, -1))}>‹</button>
      <span className="data-period-label" data-testid="export-period-label">{label}</span>
      <button type="button" className="data-period-btn" data-testid="export-next"
        aria-label={weekly ? t("data.export.nextWeek") : t("data.export.nextMonth")}
        onClick={() => onChange(shiftAnchor(anchor, scope, 1))}>›</button>
    </div>
  )
}

export default function DataSettings({ data, onImported }: DataSettingsProps) {
  const { t } = useT()
  const { settings } = useSettings()
  const [scope, setScope] = useState<ExportScope>("daily")
  const [format, setFormat] = useState<ExportFormat>("xlsx")
  const [anchor, setAnchor] = useState(() => toDateStr(new Date()))
  const [exporting, setExporting] = useState(false)
  const [status, setStatus] = useState<Status>(null)
  const [pending, setPending] = useState<{ fileName: string; backup: ParsedBackup } | null>(null)
  const [busy, setBusy] = useState(false)
  const [dialogError, setDialogError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const doExport = async () => {
    setExporting(true)
    setStatus(null)
    try {
      const file = await buildExportFile(data, scope, parseDateStr(anchor || toDateStr(new Date())), format, t, settings.timeFormat)
      const { path } = await saveExportFile(file.name, file.bytes, file.mime)
      setStatus(
        path
          ? { kind: "ok", text: t("data.export.savedTo", { path }), path }
          : { kind: "ok", text: t("data.export.downloaded", { name: file.name }) },
      )
    } catch (e) {
      setStatus({ kind: "error", text: t("data.export.error", { message: errMsg(e) }) })
    } finally {
      setExporting(false)
    }
  }

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    setStatus(null)
    const res = await parseBackup(file)
    if (!res.ok) {
      setStatus({ kind: "error", text: t("data.import.rejected", { message: res.error }) })
      return
    }
    setDialogError(null)
    setPending({ fileName: file.name, backup: res.backup })
  }

  const doImport = async (mode: "merge" | "replace") => {
    if (!pending) return
    const { backup } = pending
    setBusy(true)
    setDialogError(null)
    try {
      try {
        const safety = await buildExportFile(data, "all", new Date(), "xlsx", t, settings.timeFormat)
        await saveExportFile(safety.name, safety.bytes, safety.mime)
      } catch (e) {
        setDialogError(t("data.import.safetyFailed", { message: errMsg(e) }))
        return
      }
      const counts = previewImport(data, backup)
      await importData({ mode, tasks: backup.tasks, importantDates: backup.importantDates, top3: backup.scope === "all" ? backup.top3 : null })
      await onImported()
      setPending(null)
      setStatus({ kind: "ok", text: t("data.import.success", counts) })
    } catch (e) {
      setDialogError(t("data.import.failed", { message: errMsg(e) }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="data-settings">
      <div className="settings-row">
        <div className="settings-row-text">
          <span className="settings-row-label">{t("data.export.label")}</span>
          <span className="settings-row-hint">{t("data.export.hint")}</span>
        </div>
        <div className="settings-row-control data-export-controls">
          <div className="settings-seg" role="group" aria-label={t("data.export.scope")}>
            {SCOPES.map(s => (
              <button key={s} type="button" data-testid={`export-scope-${s}`} aria-pressed={scope === s} onClick={() => setScope(s)}>
                {t(`data.scope.${s}` as MessageKey)}
              </button>
            ))}
          </div>
          {(scope === "weekly" || scope === "monthly") && (
            <PeriodStepper scope={scope} anchor={anchor || toDateStr(new Date())} onChange={setAnchor} />
          )}
          {scope === "daily" && (
            <input
              type="date"
              className="settings-select data-date"
              aria-label={t("data.export.date")}
              data-testid="export-date"
              value={anchor}
              onChange={e => setAnchor(e.target.value)}
            />
          )}
          <div className="settings-seg" role="group" aria-label={t("data.export.format")}>
            {FORMATS.map(f => (
              <button key={f} type="button" data-testid={`export-format-${f}`} aria-pressed={format === f} onClick={() => setFormat(f)}>
                .{f}
              </button>
            ))}
          </div>
          <button type="button" className="settings-btn settings-btn-primary" data-testid="export-btn" disabled={exporting} onClick={doExport}>
            {exporting ? t("data.export.working") : t("data.export.btn")}
          </button>
        </div>
      </div>

      <div className="settings-row">
        <div className="settings-row-text">
          <span className="settings-row-label">{t("data.import.label")}</span>
          <span className="settings-row-hint">{t("data.import.hint")}</span>
        </div>
        <div className="settings-row-control">
          <button type="button" className="settings-btn" data-testid="import-btn" onClick={() => fileInput.current?.click()}>
            {t("data.import.btn")}
          </button>
          <input ref={fileInput} type="file" accept=".xlsx,.txt" hidden data-testid="import-file-input" onChange={onFile} />
        </div>
      </div>

      <div className="data-status-row" aria-live="polite">
        {status && (
          <span data-testid="data-status" className={status.kind === "ok" ? "settings-status-ok" : "settings-status-error"}>
            {status.kind === "ok" && status.path ? <SavedPathLabel path={status.path} /> : status.text}
          </span>
        )}
      </div>

      {pending && (
        <ImportDialog
          fileName={pending.fileName}
          backup={pending.backup}
          counts={previewImport(data, pending.backup)}
          busy={busy}
          error={dialogError}
          onCancel={() => setPending(null)}
          onImport={doImport}
        />
      )}
    </div>
  )
}
