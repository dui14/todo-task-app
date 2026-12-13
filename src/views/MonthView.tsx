import { useState } from "react"
import { useSearchParams } from "react-router-dom"
import type { Task, AppData, Priority } from "../App"
import { TimePickerDialog, DurationPickerDialog } from "../timePicker"
import { toDateStr, parseDateStr, timeSlotMinutes, formatRange, formatTimeSlot, formatDMY } from "../dateUtils"
import { useT } from "../i18n"
import { useSettings } from "../settings/SettingsContext"
import { addMonths, copyMonth, makeIdFactory, monthKey, monthRange, parseMonthKey, yearOptions } from "../features/calendar/calendarMath"
import CopyDialog from "../features/calendar/CopyDialog"
import ConfirmDialog, { TrashIcon, confirmTaskLine } from "../features/calendar/ConfirmDialog"
import PeriodMenu from "../features/calendar/PeriodMenu"
import "../features/calendar/calendar.css"
import DayTasksDialog from "../components/DayTasksDialog"
import { newId } from "../features/lists/ids"
import { CALENDAR_VISIBLE, capList, TASKS_VISIBLE } from "../features/lists/limits"
import TableMore from "../components/TableMore"
import { DurationText, PrioritySelect, StatusSelect, useDurationLimit } from "../features/tasks/TaskCells"
import { doneToggle } from "../features/tasks/status"

interface Props {
  data: AppData
  updateTask: (id: string, patch: Partial<Task>) => void
  addTask: (task: Task) => void
  /** Bulk add (one transaction); falls back to one addTask per task. */
  addTasks?: (tasks: Task[]) => void
  deleteTask: (id: string) => void
  updateTop3: (top3: string[]) => void
  updateImportantDates: (dates: any[]) => void
}


function parseCopyDateInput(raw: string): string | null {
  const value = raw.trim()
  if (!value) return null

  const parts = value.split(/[\/-]/).map(part => part.trim())
  if (parts.length !== 3) return null

  let year = 0
  let month = 0
  let day = 0

  if (parts[0]?.length === 4) {
    year = Number(parts[0])
    month = Number(parts[1])
    day = Number(parts[2])
  } else {
    day = Number(parts[0])
    month = Number(parts[1])
    year = Number(parts[2])
  }

  if (![year, month, day].every(Number.isInteger) || year < 1000 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null
  }

  const parsed = new Date(year, month - 1, day)
  if (parsed.getFullYear() !== year || parsed.getMonth() !== month - 1 || parsed.getDate() !== day) {
    return null
  }

  return toDateStr(parsed)
}

function getMonthCalendarDays(year: number, month: number) {
  const first = new Date(year, month, 1)
  const last = new Date(year, month + 1, 0)
  const startDow = (first.getDay() + 6) % 7 // Mon=0
  const days: { date: Date; currentMonth: boolean }[] = []
  for (let i = startDow - 1; i >= 0; i--) {
    const d = new Date(year, month, -i)
    days.push({ date: d, currentMonth: false })
  }
  for (let d = 1; d <= last.getDate(); d++) {
    days.push({ date: new Date(year, month, d), currentMonth: true })
  }
  const remaining = 42 - days.length
  for (let d = 1; d <= remaining; d++) {
    days.push({ date: new Date(year, month + 1, d), currentMonth: false })
  }
  return days
}

export default function MonthView({ data, updateTask, addTask, addTasks, deleteTask }: Props) {
  const addMany = addTasks ?? ((tasks: Task[]) => tasks.forEach(addTask))
  const { t, locale } = useT()
  const { settings } = useSettings()
  const [params, setParams] = useSearchParams()
  const today = new Date()
  const todayStr = toDateStr(today)
  const shown = parseMonthKey(params.get("ym")) ?? new Date(today.getFullYear(), today.getMonth(), 1)
  const year = shown.getFullYear()
  const month = shown.getMonth()
  const ym = monthKey(shown)
  const [copyTarget, setCopyTarget] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<{ kind: "month" } | { kind: "day"; date: string } | null>(null)

  const monthFmt = new Intl.DateTimeFormat(locale, { month: "long" })
  const monthNames = Array.from({ length: 12 }, (_, i) => monthFmt.format(new Date(2024, i, 1)))
  const dowFmt = new Intl.DateTimeFormat(locale, { weekday: "short" })
  const dowLabels = Array.from({ length: 7 }, (_, i) => dowFmt.format(new Date(2024, 0, 1 + i))) // 2024-01-01 is Monday
  const monthLabel = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(shown)
  const ft = (slot: string) => formatTimeSlot(slot, settings.timeFormat)
  const taskYears = [...new Set(data.tasks.map(x => Number(x.date.slice(0, 4))).filter(Number.isFinite))]
  const years = yearOptions(today.getFullYear(), taskYears, year)

  function goTo(d: Date | null) {
    if (d) setParams({ ym: monthKey(d) }, { replace: true })
    else setParams({}, { replace: true })
  }
  const [copyDate, setCopyDate] = useState<string | null>(null)
  const [copyDateValue, setCopyDateValue] = useState("")
  const [timePicker, setTimePicker] = useState<{ id: string; value: string } | null>(null)
  const [tableExpanded, setTableExpanded] = useState(false)
  const [durationPicker, setDurationPicker] = useState<{ id: string; value: string } | null>(null)
  const durationLimit = useDurationLimit()
  const [openDay, setOpenDay] = useState<string | null>(null)

  const calDays = getMonthCalendarDays(year, month)

  const monthTasks = data.tasks.filter(x => x.date.startsWith(ym + "-"))
  const doneTasks = monthTasks.filter(t => t.completed).length
  const highTasks = monthTasks.filter(t => t.priority === "High" && !t.completed).length
  const inProgTasks = monthTasks.filter(t => t.status === "In Progress").length

  const tasksByDate: Record<string, Task[]> = {}
  for (const t of data.tasks) {
    if (!tasksByDate[t.date]) tasksByDate[t.date] = []
    tasksByDate[t.date].push(t)
  }
  for (const list of Object.values(tasksByDate)) {
    list.sort((a, b) => timeSlotMinutes(a.timeSlot) - timeSlotMinutes(b.timeSlot))
  }

  const priorityBg = (p: Priority) =>
    p === "High" ? "var(--priority-high)" : p === "Medium" ? "var(--priority-med)" : "var(--priority-low)"
  const priorityColor = (p: Priority) =>
    p === "High" ? "var(--priority-high-text)" : p === "Medium" ? "var(--priority-med-text)" : "var(--priority-low-text)"

  function addTaskForDate(dateStr: string) {
    addTask({
      id: newId(),
      timeSlot: "9:00 AM",
      description: "",
      priority: "Low",
      status: "Not Started",
      duration: "",
      notes: "",
      completed: false,
      date: dateStr,
    })
  }

  function copyTasksToDate(fromDs: string, toDs: string) {
    if (!fromDs || fromDs === toDs) return
    const fromTasks = data.tasks.filter(t => t.date === fromDs)
    addMany(fromTasks.map(t => ({ ...t, id: newId(), date: toDs, completed: false, status: "Not Started" as const })))
  }

  function commitCopyDate(toDs: string) {
    const parsed = parseCopyDateInput(copyDateValue)
    if (parsed) {
      copyTasksToDate(parsed, toDs)
    }
    setCopyDate(null)
    setCopyDateValue("")
  }

  return (
    <div>
      {/* Stats */}
      <div className="stats-row">
        <div className="stat-card">
          <div className="stat-value">{monthTasks.length}</div>
          <div className="stat-label">{t("calendar.thisMonth")}</div>
        </div>
        <div className="stat-card accent-green">
          <div className="stat-value">{doneTasks}</div>
          <div className="stat-label">{t("stats.completed")}</div>
        </div>
        <div className="stat-card accent-primary">
          <div className="stat-value">{inProgTasks}</div>
          <div className="stat-label">{t("stats.inProgress")}</div>
        </div>
        <div className="stat-card accent-red">
          <div className="stat-value">{highTasks}</div>
          <div className="stat-label">{t("stats.highPriority")}</div>
        </div>
      </div>

      <div className="view-header">
        <div>
          <div className="view-title" data-testid="month-label">{monthLabel}</div>
          <div className="view-subtitle">{t("calendar.monthlyOverview")}</div>
        </div>
        <div className="cal-nav">
          <div className="cal-nav-group">
            <button className="cal-btn" data-testid="month-prev" aria-label={t("calendar.prevMonth")} onClick={() => goTo(addMonths(shown, -1))}>‹</button>
            <button className="cal-btn" data-testid="month-today" onClick={() => goTo(null)}>{t("common.today")}</button>
            <button className="cal-btn" data-testid="month-next" aria-label={t("calendar.nextMonth")} onClick={() => goTo(addMonths(shown, 1))}>›</button>
          </div>
          <div className="cal-nav-group">
            <select className="cal-select" data-testid="month-select" aria-label={t("calendar.month")} value={month}
              onChange={e => goTo(new Date(year, Number(e.target.value), 1))}>
              {monthNames.map((n, i) => <option key={i} value={i}>{n}</option>)}
            </select>
            <select className="cal-select" data-testid="year-select" aria-label={t("calendar.year")} value={year}
              onChange={e => goTo(new Date(Number(e.target.value), month, 1))}>
              {years.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
            <PeriodMenu
              copyTestId="copy-month-btn"
              deleteTestId="delete-month-btn"
              onCopy={() => setCopyTarget(monthKey(addMonths(shown, 1)))}
              onDelete={() => setPendingDelete({ kind: "month" })}
              onCompleteAll={() => monthTasks.filter(x => !x.completed).forEach(task => updateTask(task.id, doneToggle(task, true)))}
              deleteDisabled={monthTasks.length === 0}
              completeDisabled={monthTasks.every(x => x.completed)}
            />
          </div>
        </div>
      </div>

      {/* Calendar */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="month-grid-header">
          {dowLabels.map(d => (
            <div key={d} className="month-grid-dow">{d}</div>
          ))}
        </div>
        <div className="month-grid">
          {calDays.map(({ date, currentMonth }, idx) => {
            const ds = toDateStr(date)
            const isToday = ds === todayStr && currentMonth
            const dayTasks = tasksByDate[ds] || []
            const { shown: visible, hidden: more } = capList(dayTasks, CALENDAR_VISIBLE)
            return (
              <div
                key={idx}
                className={`month-cell ${!currentMonth ? "other-month" : ""} ${isToday ? "today-cell" : ""}`}
              >
                <div className="month-day-num">{date.getDate()}</div>
                {dayTasks.length > 0 && (
                  <button
                    className="month-count-btn"
                    data-testid="day-count-btn"
                    onClick={() => setOpenDay(ds)}
                    aria-label={t("calendar.dayTasksAria", { count: dayTasks.length, date: date.toLocaleDateString(locale, { month: "long", day: "numeric" }) })}
                  >
                    {dayTasks.length}
                  </button>
                )}
                {visible.map(task => (
                  <div
                    key={task.id}
                    className="month-task-dot"
                    style={{
                      background: priorityBg(task.priority),
                      color: priorityColor(task.priority),
                      opacity: task.completed ? 0.5 : 1,
                      textDecoration: task.completed ? "line-through" : "none",
                    }}
                    title={`${ft(task.timeSlot)} – ${task.description}`}
                  >
                    {task.description || t("common.untitled")}
                  </div>
                ))}
                {more > 0 && (
                  <button className="more-btn month-more-btn" data-testid="more-btn" onClick={() => setOpenDay(ds)}>
                    {t("common.more")} <span className="more-count">+{more}</span>
                  </button>
                )}
                {currentMonth && (
                  <div className="month-cell-actions">
                    {copyDate === ds ? (
                      <input
                        type="date"
                        autoFocus
                        value={copyDateValue}
                        style={{ fontSize: 10, width: "100%", padding: "2px 3px", border: "1px solid var(--primary)", borderRadius: 3, background: "var(--surface)", color: "var(--text)", colorScheme: "auto" }}
                        onChange={e => setCopyDateValue(e.target.value)}
                        onBlur={() => commitCopyDate(ds)}
                        onKeyDown={e => {
                          if (e.key === "Enter") {
                            e.preventDefault()
                            commitCopyDate(ds)
                          }
                          if (e.key === "Escape") {
                            setCopyDate(null)
                            setCopyDateValue("")
                          }
                        }}
                      />
                    ) : (
                      <>
                        <button className="month-cell-btn" onClick={() => addTaskForDate(ds)} title={t("common.addTask")} aria-label={t("common.addTask")}>+</button>
                        <button
                          className="month-cell-btn"
                          data-testid={`month-delete-day-${ds}`}
                          disabled={dayTasks.length === 0}
                          title={t("calendar.deleteDay")}
                          aria-label={t("calendar.deleteDay")}
                          onClick={() => { if (dayTasks.length > 0) setPendingDelete({ kind: "day", date: ds }) }}
                        >
                          <TrashIcon size={12} />
                        </button>
                        <button className="month-cell-btn" onClick={() => { setCopyDate(ds); setCopyDateValue("") }} title={t("calendar.copyFromDate")} aria-label={t("calendar.copyFromDate")}>⧉</button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Full task table */}
      <div className="card">
        <div className="card-header">
          <span className="card-title">{t("calendar.allTasksMonth", { month: monthNames[month] })}</span>
        </div>
        <div className="task-table-wrap">
          <table className="task-table">
            <thead>
              <tr>
                <th style={{ width: 100 }}>{t("table.date")}</th>
                <th style={{ width: 120 }}>{t("table.time")}</th>
                <th>{t("table.task")}</th>
                <th style={{ width: 112 }}>{t("table.priority")}</th>
                <th style={{ width: 120 }}>{t("table.status")}</th>
                <th style={{ width: 80 }}>{t("table.duration")}</th>
                <th style={{ width: 60, textAlign: "center" }}>{t("table.done")}</th>
                <th style={{ width: 32 }}></th>
              </tr>
            </thead>
            <tbody>
              {monthTasks.length === 0 && (
                <tr><td colSpan={8} style={{ textAlign: "center", padding: "24px", color: "var(--text-faint)", fontSize: 13 }}>{t("calendar.noTasksMonth")}</td></tr>
              )}
              {[...monthTasks]
                .sort((a, b) => a.date.localeCompare(b.date) || timeSlotMinutes(a.timeSlot) - timeSlotMinutes(b.timeSlot))
                .slice(0, tableExpanded ? undefined : TASKS_VISIBLE)
                .map(task => (
                  <tr key={task.id} className={`${task.priority === "High" ? "row-high" : task.priority === "Medium" ? "row-medium" : "row-low"} ${task.completed ? "row-completed" : ""}`}>
                    <td data-cell="date" style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                      {new Date(task.date + "T00:00").toLocaleDateString(locale, { month: "short", day: "numeric" })}
                    </td>
                    <td data-cell="time">
                      <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                        <span style={{ fontSize: 12, fontVariantNumeric: "tabular-nums" }}>{ft(task.timeSlot)}</span>
                        <button
                          className="time-pick-btn"
                          title={t("calendar.changeTime")}
                          aria-label={t("calendar.changeTime")}
                          onClick={() => setTimePicker({ id: task.id, value: task.timeSlot })}
                        >◷</button>
                      </div>
                    </td>
                    <td data-cell="desc">
                      <input className="cell-input" value={task.description} onChange={e => updateTask(task.id, { description: e.target.value })} placeholder={t("calendar.taskPlaceholder")} />
                    </td>
                    <td data-cell="prio">
                      <PrioritySelect task={task} onChange={priority => updateTask(task.id, { priority })} />
                    </td>
                    <td data-cell="status">
                      <StatusSelect task={task} onChange={status => updateTask(task.id, { status })} />
                    </td>
                    <td data-cell="dur">
                      <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                        <DurationText task={task} tasks={data.tasks} style={{ fontSize: 12 }} />
                        <button
                          className="time-pick-btn"
                          title={t("calendar.changeDuration")}
                          aria-label={t("calendar.changeDuration")}
                          onClick={() => setDurationPicker({ id: task.id, value: task.duration })}
                        >◷</button>
                      </div>
                    </td>
                    <td data-cell="done" style={{ textAlign: "center" }}>
                      <input type="checkbox" className="task-checkbox" checked={task.completed}
                        onChange={e => updateTask(task.id, doneToggle(task, e.target.checked))} />
                    </td>
                    <td data-cell="del">
                      <button className="delete-btn" onClick={() => deleteTask(task.id)}>✕</button>
                    </td>
                  </tr>
                ))}
              <TableMore colSpan={8} total={monthTasks.length} expanded={tableExpanded} onToggle={() => setTableExpanded(x => !x)} testId="month-table-more" />
            </tbody>
          </table>
        </div>
      </div>

      {openDay && (
        <DayTasksDialog
          date={parseDateStr(openDay)}
          tasks={tasksByDate[openDay] ?? []}
          onClose={() => setOpenDay(null)}
          updateTask={updateTask}
          deleteTask={deleteTask}
          onAdd={() => addTaskForDate(openDay)}
        />
      )}

      {pendingDelete && (() => {
        const tasks = pendingDelete.kind === "month"
          ? monthTasks
          : (tasksByDate[pendingDelete.date] ?? [])
        const ids = tasks.map(x => x.id)
        const title = pendingDelete.kind === "month" ? t("calendar.deleteMonth") : t("calendar.deleteDay")
        const untitled = t("common.untitled")
        const src = monthRange(ym)
        const range = pendingDelete.kind === "month"
          ? `${formatDMY(src.first)} → ${formatDMY(src.last)}`
          : formatDMY(parseDateStr(pendingDelete.date))
        return (
          <ConfirmDialog
            title={title}
            body={t("calendar.deleteConfirmBody", { count: ids.length })}
            range={range}
            items={tasks.map(task => confirmTaskLine(task, untitled, ft))}
            canConfirm={ids.length > 0}
            onConfirm={() => { ids.forEach(deleteTask); setPendingDelete(null) }}
            onClose={() => setPendingDelete(null)}
          />
        )
      })()}

      {copyTarget && (() => {
        const src = monthRange(ym)
        const dst = monthRange(copyTarget)
        const res = copyMonth(data.tasks, ym, copyTarget, makeIdFactory())
        const same = copyTarget === ym
        const tY = dst.first.getFullYear()
        const tM = dst.first.getMonth()
        const setTarget = (y: number, m: number) => setCopyTarget(monthKey(new Date(y, m, 1)))
        return (
          <CopyDialog
            title={t("calendar.copyMonthTitle")}
            sourceRange={formatRange(src.first, src.last)}
            picker={
              <>
                <select className="cal-select" data-testid="copy-month-select" aria-label={t("calendar.month")} value={tM} onChange={e => setTarget(tY, Number(e.target.value))}>
                  {monthNames.map((n, i) => <option key={i} value={i}>{n}</option>)}
                </select>
                <select className="cal-select" data-testid="copy-year-select" aria-label={t("calendar.year")} value={tY} onChange={e => setTarget(Number(e.target.value), tM)}>
                  {yearOptions(today.getFullYear(), taskYears, tY).map(y => <option key={y} value={y}>{y}</option>)}
                </select>
              </>
            }
            targetRange={formatRange(dst.first, dst.last)}
            summary={t("calendar.copySummary", { count: res.tasks.length })}
            skipped={res.skipped > 0 ? t("calendar.copySkipped", { count: res.skipped }) : undefined}
            same={same}
            canConfirm={!same && res.tasks.length > 0}
            onConfirm={() => { addMany(res.tasks); setCopyTarget(null) }}
            onClose={() => setCopyTarget(null)}
          />
        )
      })()}

      {timePicker && (
        <TimePickerDialog
          value={timePicker.value}
          onConfirm={time => updateTask(timePicker.id, { timeSlot: time })}
          onClose={() => setTimePicker(null)}
        />
      )}

      {durationPicker && (
        <DurationPickerDialog
          value={durationPicker.value}
          {...durationLimit(data.tasks.find(x => x.id === durationPicker.id), data.tasks)}
          onConfirm={duration => updateTask(durationPicker.id, { duration })}
          onClose={() => setDurationPicker(null)}
        />
      )}
    </div>
  )
}
