import { useEffect, useId, useRef, type ReactNode } from "react"
import { useT } from "../../i18n"
import "./calendar.css"

interface Props {
  title: string
  sourceRange: string
  /** Target picker controls. */
  picker: ReactNode
  targetRange: string
  summary: string
  skipped?: string
  same: boolean
  canConfirm: boolean
  onConfirm: () => void
  onClose: () => void
}

export default function CopyDialog({ title, sourceRange, picker, targetRange, summary, skipped, same, canConfirm, onConfirm, onClose }: Props) {
  const { t } = useT()
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current()
      if (e.key !== "Tab" || !panelRef.current) return
      const f = [...panelRef.current.querySelectorAll<HTMLElement>("button:not(:disabled), select, input")]
      if (!f.length) return
      if (e.shiftKey && document.activeElement === f[0]) {
        e.preventDefault()
        f[f.length - 1].focus()
      } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
        e.preventDefault()
        f[0].focus()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("keydown", onKey)
      document.body.style.overflow = overflow
      previous?.focus?.()
    }
  }, [])

  return (
    <div className="dtd-scrim" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div ref={panelRef} className="dtd-panel cal-copy-panel" role="dialog" aria-modal="true" aria-labelledby={titleId} data-testid="copy-dialog">
        <header className="dtd-head">
          <h2 id={titleId} className="dtd-title">{title}</h2>
          <button ref={closeRef} className="dtd-icon-btn" onClick={onClose} aria-label={t("common.close")}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>
        <div className="cal-copy-body">
          <div className="cal-copy-row">
            <span className="cal-copy-label">{t("calendar.copyFromLabel")}</span>
            <span className="cal-copy-range" data-testid="copy-source-range">{sourceRange}</span>
          </div>
          <div className="cal-copy-row">
            <span className="cal-copy-label">{t("calendar.copyToLabel")}</span>
            <div className="cal-copy-picker">{picker}</div>
          </div>
          <div className="cal-copy-row">
            <span className="cal-copy-label" aria-hidden="true" />
            <span className="cal-copy-range" data-testid="copy-target-range">{targetRange}</span>
          </div>
          <p className="cal-copy-summary">{summary}</p>
          {skipped && <p className="cal-copy-skipped" data-testid="copy-skipped">{skipped}</p>}
          {same && <p className="cal-copy-skipped">{t("calendar.copySame")}</p>}
        </div>
        <footer className="cal-copy-foot">
          <button className="cal-btn" onClick={onClose}>{t("common.cancel")}</button>
          <button className="cal-btn cal-btn-primary" data-testid="copy-confirm" disabled={!canConfirm} onClick={onConfirm}>
            {t("calendar.copyConfirm")}
          </button>
        </footer>
      </div>
    </div>
  )
}
