import { useEffect, useRef, useState } from "react"
import { useT } from "../../i18n"
import "./calendar.css"

interface Props {
  buttonClassName?: string
  copyTestId: string
  deleteTestId: string
  completeTestId?: string
  onCopy: () => void
  onDelete: () => void
  onCompleteAll: () => void
  deleteDisabled: boolean
  completeDisabled: boolean
}

export default function PeriodMenu({
  buttonClassName = "cal-btn",
  copyTestId,
  deleteTestId,
  completeTestId = "complete-all",
  onCopy,
  onDelete,
  onCompleteAll,
  deleteDisabled,
  completeDisabled,
}: Props) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    const onPointer = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener("keydown", onKey)
    window.addEventListener("mousedown", onPointer)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("mousedown", onPointer)
    }
  }, [open])

  function run(action: () => void) {
    setOpen(false)
    action()
  }

  return (
    <div className="period-menu" ref={rootRef}>
      <button
        type="button"
        className={buttonClassName}
        data-testid="period-menu-btn"
        aria-label={t("common.moreActions")}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(v => !v)}
      >
        ⋮
      </button>
      {open && (
        <div className="period-menu-list" role="menu">
          <button type="button" role="menuitem" className="period-menu-item" data-testid={copyTestId} onClick={() => run(onCopy)}>
            {t("calendar.copyConfirm")}
          </button>
          <button
            type="button"
            role="menuitem"
            className="period-menu-item"
            data-testid={deleteTestId}
            disabled={deleteDisabled}
            onClick={() => { if (!deleteDisabled) run(onDelete) }}
          >
            {t("common.delete")}
          </button>
          <button
            type="button"
            role="menuitem"
            className="period-menu-item"
            data-testid={completeTestId}
            disabled={completeDisabled}
            onClick={() => { if (!completeDisabled) run(onCompleteAll) }}
          >
            {t("daily.completeAll")}
          </button>
        </div>
      )}
    </div>
  )
}
