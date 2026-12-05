import { useEffect, useId, useRef, type ReactNode } from "react"
import { useT } from "../i18n"

interface Props {
  title: string
  meta?: string
  children: ReactNode
  addLabel?: string
  onAdd?: () => void
  onClose: () => void
  testId?: string
}

/** Modal shell for the full version of a capped list (same look as the day "More" dialog). */
export default function ListDialog({ title, meta, children, addLabel, onAdd, onClose, testId }: Props) {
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
      const f = [...panelRef.current.querySelectorAll<HTMLElement>("button:not(:disabled), input, select")]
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
      <div ref={panelRef} className="dtd-panel" role="dialog" aria-modal="true" aria-labelledby={titleId} data-testid={testId}>
        <header className="dtd-head">
          <div>
            <h2 id={titleId} className="dtd-title">{title}</h2>
            {meta && <p className="dtd-meta">{meta}</p>}
          </div>
          <button ref={closeRef} className="dtd-icon-btn" onClick={onClose} aria-label={t("common.close")}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>
        <ul className="dtd-list" data-testid="list-dialog-items">{children}</ul>
        {onAdd && (
          <footer className="dtd-foot">
            <button className="dtd-add" onClick={onAdd}>+ {addLabel ?? t("common.add")}</button>
          </footer>
        )}
      </div>
    </div>
  )
}
