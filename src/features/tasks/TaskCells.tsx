import type { Priority, Status, Task } from "../../App"
import { formatTimeSlot } from "../../dateUtils"
import { useT } from "../../i18n"
import { useSettings } from "../../settings/SettingsContext"
import { gapAfter, overlapsNext, formatMinutes } from "./schedule"
import { hasStarted } from "./status"

const PRIORITIES: Priority[] = ["High", "Medium", "Low"]
const STATUSES: Status[] = ["Not Started", "In Progress", "Completed", "Deferred"]

/** Priority select tinted by its own level. */
export function PrioritySelect({ task, onChange }: { task: Task; onChange: (p: Priority) => void }) {
  const { t } = useT()
  return (
    <select
      className={`cell-select prio-select prio-${task.priority.toLowerCase()}`}
      value={task.priority}
      onChange={e => onChange(e.target.value as Priority)}
      aria-label={t("table.priority")}
    >
      {PRIORITIES.map(p => <option key={p} value={p}>{t(`priority.${p}`)}</option>)}
    </select>
  )
}

/** Status select; "Not Started" can't be chosen once the task's start time has passed. */
export function StatusSelect({ task, onChange }: { task: Task; onChange: (s: Status) => void }) {
  const { t } = useT()
  const started = hasStarted(task)
  return (
    <select className="cell-select" value={task.status} onChange={e => onChange(e.target.value as Status)} aria-label={t("table.status")}>
      {STATUSES.map(s => (
        <option key={s} value={s} disabled={s === "Not Started" && started && task.status !== "Not Started"}>
          {t(`status.${s}`)}
        </option>
      ))}
    </select>
  )
}

/** Duration text, flagged when it runs into the next task of the same day. */
export function DurationText({ task, tasks, style }: { task: Task; tasks: Task[]; style?: React.CSSProperties }) {
  const { t } = useT()
  const { settings } = useSettings()
  if (!task.duration) return <span style={style}>—</span>
  if (!overlapsNext(task, tasks)) return <span style={style}>{task.duration}</span>
  const gap = gapAfter(task, tasks)
  const title = gap?.nextSlot
    ? t("tasks.durationOverlap", { time: formatTimeSlot(gap.nextSlot, settings.timeFormat) })
    : t("tasks.durationPastDay")
  return (
    <span style={style} className="dur-overlap" title={title} data-testid="duration-overlap">
      ⚠ {task.duration}
    </span>
  )
}

/** Props for DurationPickerDialog that keep a task from running into the next one. */
export function useDurationLimit() {
  const { t } = useT()
  const { settings } = useSettings()
  return (task: Task | undefined, tasks: Task[]): { maxMinutes?: number; limitText?: string } => {
    if (!task) return {}
    const gap = gapAfter(task, tasks)
    if (!gap) return {}
    const max = formatMinutes(gap.minutes)
    const limitText = gap.nextSlot
      ? t("tasks.durationLimitNext", { max, time: formatTimeSlot(gap.nextSlot, settings.timeFormat) })
      : t("tasks.durationLimitDay", { max })
    return { maxMinutes: gap.minutes, limitText }
  }
}
