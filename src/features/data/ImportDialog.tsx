import { useEffect, useRef, useState } from "react"
import { formatRange, parseDateStr } from "../../dateUtils"
import { useT, type MessageKey } from "../../i18n"
import type { ParsedBackup } from "./parse"

interface Props {
  fileName: string
  backup: ParsedBackup
  counts: { added: number; updated: number; invalid: number }
  busy: boolean
  error: string | null
  onCancel: () => void
  onImport: (mode: "merge" | "replace") => void
}

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'

export default function ImportDialog({ fileName, backup, counts, busy, error, onCancel, onImport }: Props) {
  const { t } = useT()
  const [mode, setMode] = useState<"merge" | "replace">("merge")
  const [confirmed, setConfirmed] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const canReplace = backup.scope === "all"

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    panel.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus()
    return () => previous?.focus?.()
  }, [])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation()
      if (!busy) onCancel()
      return
    }
    if (e.key !== "Tab" || !panel.current) return
    const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)]
    if (!items.length) return
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  const range = backup.rangeStart && backup.rangeEnd ? formatRange(parseDateStr(backup.rangeStart), parseDateStr(backup.rangeEnd)) : "-"
  const shown = backup.invalid.slice(0, 20)
  const disabled = busy || (mode === "replace" && !confirmed)

  return (
    <div className="data-scrim" onMouseDown={e => e.target === e.currentTarget && !busy && onCancel()}>
      <div
        ref={panel}
        className="data-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="data-import-title"
        data-testid="import-dialog"
        onKeyDown={onKeyDown}
      >
        <h3 id="data-import-title" className="data-panel-title">
          {t("data.import.dialogTitle")}
        </h3>
        <div className="data-panel-body">
          <p className="data-meta">{t("data.import.file", { name: fileName })}</p>
          <p className="data-meta">{t("data.import.scope", { scope: t(`data.scope.${backup.scope}` as MessageKey) })}</p>
          <p className="data-meta">{t("data.import.range", { range })}</p>
          <p className="data-counts" data-testid="import-counts">
            {t("data.import.counts", counts)}
          </p>
          {backup.importantDates.length > 0 && <p className="data-meta">{t("data.import.dates", { count: backup.importantDates.length })}</p>}

          {shown.length > 0 && (
            <div>
              <div className="settings-row-label">{t("data.import.invalidTitle")}</div>
              <ul className="data-invalid" data-testid="import-invalid">
                {shown.map((r, i) => (
                  <li key={i}>{t("data.import.invalidRow", { row: r.row, reason: r.reason })}</li>
                ))}
                {backup.invalid.length > shown.length && <li>{t("data.import.invalidMore", { count: backup.invalid.length - shown.length })}</li>}
              </ul>
            </div>
          )}

          <fieldset className="data-modes">
            <legend className="settings-row-label">{t("data.import.mode")}</legend>
            <label className="data-mode">
              <input type="radio" name="import-mode" data-testid="import-mode-merge" checked={mode === "merge"} onChange={() => setMode("merge")} />
              <span>
                <strong>{t("data.import.merge")}</strong>
                <span className="settings-row-hint">{t("data.import.mergeHint")}</span>
              </span>
            </label>
            <label className="data-mode">
              <input
                type="radio"
                name="import-mode"
                data-testid="import-mode-replace"
                disabled={!canReplace}
                checked={mode === "replace"}
                onChange={() => setMode("replace")}
              />
              <span>
                <strong>{t("data.import.replace")}</strong>
                <span className="settings-row-hint">{canReplace ? t("data.import.replaceHint") : t("data.import.replaceOnlyAll")}</span>
              </span>
            </label>
          </fieldset>

          {mode === "replace" && (
            <div className="data-warning" role="alert">
              <p>{t("data.import.replaceWarning")}</p>
              <label className="data-check">
                <input type="checkbox" data-testid="import-replace-confirm" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
                <span>{t("data.import.replaceConfirm")}</span>
              </label>
            </div>
          )}

          <p className="data-meta">{t("data.import.safety")}</p>
          {error && (
            <p className="settings-status-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="data-panel-foot">
          <button type="button" className="settings-btn" onClick={onCancel} disabled={busy}>
            {t("common.cancel")}
          </button>
          <button
            type="button"
            className={`settings-btn ${mode === "replace" ? "settings-btn-danger" : "settings-btn-primary"}`}
            data-testid="import-confirm-btn"
            disabled={disabled}
            onClick={() => onImport(mode)}
          >
            {busy ? t("data.import.working") : t("data.import.confirm")}
          </button>
        </div>
      </div>
    </div>
  )
}
