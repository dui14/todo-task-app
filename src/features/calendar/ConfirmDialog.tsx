import { useEffect, useId, useRef } from "react"
import { useT } from "../../i18n"
import "./calendar.css"

interface Props {
  title: string
  body: string
  range?: string
  items?: string[]
  canConfirm: boolean
  onConfirm: () => void
  onClose: () => void
}

export default function ConfirmDialog({ title, body, range, items, canConfirm, onConfirm, onClose }: Props) {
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
      const f = [...panelRef.current.querySelectorAll<HTMLElement>("button:not(:disabled)")]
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
      <div ref={panelRef} className="dtd-panel cal-copy-panel" role="dialog" aria-modal="true" aria-labelledby={titleId} data-testid="confirm-dialog">
        <header className="dtd-head">
          <h2 id={titleId} className="dtd-title">{title}</h2>
          <button ref={closeRef} className="dtd-icon-btn" onClick={onClose} aria-label={t("common.close")}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>
        <div className="cal-copy-body" data-testid="confirm-body">
          {range && <p className="cal-copy-range confirm-range">{range}</p>}
          <p className="cal-copy-summary">{body}</p>
          {items && items.length > 0 && (
            <ul className="confirm-task-list">
              {items.map((line, i) => <li key={i}>{line}</li>)}
            </ul>
          )}
        </div>
        <footer className="cal-copy-foot">
          <button className="cal-btn" data-testid="confirm-cancel" onClick={onClose}>{t("common.cancel")}</button>
          <button className="cal-btn cal-btn-danger" data-testid="confirm-delete" disabled={!canConfirm} onClick={onConfirm}>
            {t("common.confirm")}
          </button>
        </footer>
      </div>
    </div>
  )
}

export function confirmTaskLine(
  task: { timeSlot: string; description: string },
  untitled: string,
  formatTime: (slot: string) => string,
): string {
  const name = task.description || untitled
  return task.timeSlot ? `${formatTime(task.timeSlot)} · ${name}` : name
}

export function TrashIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  )
}
