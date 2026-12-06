import { useEffect, useId, useRef } from "react"
import type { Priority, Task } from "../App"
import { formatTimeSlot, timeSlotMinutes } from "../dateUtils"
import { useT } from "../i18n"
import { useSettings } from "../settings/SettingsContext"
import { doneToggle } from "../features/tasks/status"

interface Props {
  date: Date
  tasks: Task[]
  onClose: () => void
  updateTask: (id: string, patch: Partial<Task>) => void
  deleteTask: (id: string) => void
  onAdd?: () => void
}

const PRIORITY_CLASS: Record<Priority, string> = { High: "is-high", Medium: "is-medium", Low: "is-low" }

export default function DayTasksDialog({ date, tasks, onClose, updateTask, deleteTask, onAdd }: Props) {
  const { t, locale } = useT()
  const { settings } = useSettings()
  const titleId = useId()
  const closeRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const knownIds = useRef(new Set(tasks.map(t => t.id)))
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
      const focusable = panelRef.current.querySelectorAll<HTMLElement>("button, input")
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("keydown", onKey)
      document.body.style.overflow = overflow
      previous?.focus?.()
    }
  }, [])

  useEffect(() => {
    const added = tasks.find(t => !knownIds.current.has(t.id))
    knownIds.current = new Set(tasks.map(t => t.id))
    if (!added) return
    const input = [...(listRef.current?.querySelectorAll<HTMLInputElement>(".dtd-desc") ?? [])].find(el => el.dataset.taskId === added.id)
    input?.scrollIntoView({ block: "nearest" })
    input?.focus()
  }, [tasks])

  const sorted = [...tasks].sort((a, b) => timeSlotMinutes(a.timeSlot) - timeSlotMinutes(b.timeSlot))
  const done = tasks.filter(t => t.completed).length
  const heading = date.toLocaleDateString(locale, { weekday: "long", month: "long", day: "numeric" })

  return (
    <div className="dtd-scrim" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div ref={panelRef} className="dtd-panel" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="dtd-head">
          <div>
            <h2 id={titleId} className="dtd-title">{heading}</h2>
            <p className="dtd-meta">
              {tasks.length === 1 ? t("calendar.taskOne", { count: 1 }) : t("common.tasksCount", { count: tasks.length })} · {t("common.doneCount", { count: done })}
            </p>
          </div>
          <button ref={closeRef} className="dtd-icon-btn" onClick={onClose} aria-label={t("common.close")}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>

        <ul ref={listRef} className="dtd-list" data-testid="more-list">
          {sorted.length === 0 && <li className="dtd-empty">{t("calendar.noTasksDay")}</li>}
          {sorted.map(task => (
            <li key={task.id} className={`dtd-item ${task.completed ? "is-done" : ""}`} data-testid="more-item">
              <input
                type="checkbox"
                className="task-checkbox"
                checked={task.completed}
                aria-label={t("calendar.markDone", { name: task.description || t("calendar.taskFallback") })}
                onChange={e => updateTask(task.id, doneToggle(task, e.target.checked))}
              />
              <span className="dtd-time">{formatTimeSlot(task.timeSlot, settings.timeFormat)}</span>
              <input
                className="dtd-desc"
                data-task-id={task.id}
                value={task.description}
                placeholder={t("calendar.untitledTask")}
                aria-label={t("calendar.taskDescription")}
                onChange={e => updateTask(task.id, { description: e.target.value })}
              />
              <span className={`dtd-priority ${PRIORITY_CLASS[task.priority]}`}>{t(`priority.${task.priority}`)}</span>
              <button className="dtd-icon-btn dtd-delete" onClick={() => deleteTask(task.id)} aria-label={t("calendar.deleteTask", { name: task.description || t("calendar.taskFallback") })}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
                </svg>
              </button>
            </li>
          ))}
        </ul>

        {onAdd && (
          <footer className="dtd-foot">
            <button className="dtd-add" onClick={onAdd}>+ {t("common.addTask")}</button>
          </footer>
        )}
      </div>
    </div>
  )
}
