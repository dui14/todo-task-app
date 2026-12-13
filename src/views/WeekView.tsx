import { Fragment, useState } from "react"
import { useSearchParams } from "react-router-dom"
import type { Task, AppData } from "../App"
import { TimePickerDialog, DurationPickerDialog } from "../timePicker"
import { toDateStr, parseDateStr, timeSlotMinutes, formatRange, formatTimeSlot, formatDMY } from "../dateUtils"
import { useT } from "../i18n"
import { useSettings } from "../settings/SettingsContext"
import { addDays, copyWeek, isoWeek, makeIdFactory, parseDateParam, weekChoices, weekStart, weekTasks } from "../features/calendar/calendarMath"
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


export default function WeekView({ data, updateTask, addTask, addTasks, deleteTask }: Props) {
  const addMany = addTasks ?? ((tasks: Task[]) => tasks.forEach(addTask))
  const { t, locale } = useT()
  const { settings } = useSettings()
  const [params, setParams] = useSearchParams()
  const today = new Date()
  const todayStr = toDateStr(today)
  const monday = weekStart(parseDateParam(params.get("d")) ?? today)
  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const [copyDay, setCopyDay] = useState<string | null>(null)
  const [timePicker, setTimePicker] = useState<{ id: string; value: string } | null>(null)
  const [durationPicker, setDurationPicker] = useState<{ id: string; value: string } | null>(null)
  const durationLimit = useDurationLimit()
  const [openDay, setOpenDay] = useState<string | null>(null)
  const [copyTarget, setCopyTarget] = useState<Date | null>(null)
  const [tableExpanded, setTableExpanded] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<{ kind: "week" } | { kind: "day"; date: string } | null>(null)

  const dowFmt = new Intl.DateTimeFormat(locale, { weekday: "short" })
  const countLabel = (n: number) => (n === 1 ? t("calendar.taskOne", { count: 1 }) : t("common.tasksCount", { count: n }))
  const groupFmt = new Intl.DateTimeFormat(locale, { weekday: "long", day: "2-digit", month: "2-digit" })
  const dow = weekDates.map(d => dowFmt.format(d))
  const ft = (slot: string) => formatTimeSlot(slot, settings.timeFormat)

  function goTo(d: Date | null) {
    if (d) setParams({ d: toDateStr(d) }, { replace: true })
    else setParams({}, { replace: true })
  }

  const rangeLabel = formatRange(monday, weekDates[6])

  const weekTasksByDay = weekDates.map(d => {
    const ds = toDateStr(d)
    return data.tasks
      .filter(t => t.date === ds)
      .sort((a, b) => timeSlotMinutes(a.timeSlot) - timeSlotMinutes(b.timeSlot))
  })

  const allWeekTasks = weekTasksByDay.flat()
  const totalTasks = allWeekTasks.length
  const doneTasks = allWeekTasks.filter(t => t.completed).length
  const highTasks = allWeekTasks.filter(t => t.priority === "High" && !t.completed).length
  const inProgTasks = allWeekTasks.filter(t => t.status === "In Progress").length

  function addTaskForDay(dateStr: string) {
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

  function copyTasksToDay(fromDs: string, toDs: string) {
    if (!fromDs) return
    const fromTasks = data.tasks.filter(t => t.date === fromDs)
    addMany(fromTasks.map(t => ({ ...t, id: newId(), date: toDs, completed: false, status: "Not Started" as const })))
  }

  return (
    <div>
      {/* Stats */}
      <div className="stats-row">
        <div className="stat-card">
          <div className="stat-value">{totalTasks}</div>
          <div className="stat-label">{t("calendar.thisWeek")}</div>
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
          <div className="view-title">{t("calendar.weeklyOverview")}</div>
          <div className="view-subtitle" data-testid="week-range">{rangeLabel}</div>
        </div>
        <div className="cal-nav">
          <div className="cal-nav-group">
            <button className="cal-btn" data-testid="week-prev" aria-label={t("calendar.prevWeek")} onClick={() => goTo(addDays(monday, -7))}>‹</button>
            <button className="cal-btn" data-testid="week-today" onClick={() => goTo(null)}>{t("calendar.thisWeekBtn")}</button>
            <button className="cal-btn" data-testid="week-next" aria-label={t("calendar.nextWeek")} onClick={() => goTo(addDays(monday, 7))}>›</button>
            <PeriodMenu
              copyTestId="copy-week-btn"
              deleteTestId="delete-week-btn"
              onCopy={() => setCopyTarget(addDays(monday, 7))}
              onDelete={() => setPendingDelete({ kind: "week" })}
              onCompleteAll={() => allWeekTasks.filter(x => !x.completed).forEach(task => updateTask(task.id, doneToggle(task, true)))}
              deleteDisabled={totalTasks === 0}
              completeDisabled={allWeekTasks.every(x => x.completed)}
            />
          </div>
        </div>
      </div>

      <div className="week-grid">
        {weekDates.map((date, i) => {
          const ds = toDateStr(date)
          const isToday = ds === todayStr
          const tasks = weekTasksByDay[i]
          const { shown, hidden } = capList(tasks, CALENDAR_VISIBLE)
          return (
            <div key={ds} className="week-day-col">
              <div className={`week-day-header ${isToday ? "today" : ""}`}>
                <div>{dow[i]}</div>
                <div style={{ fontSize: 16, fontWeight: 700, lineHeight: 1, marginTop: 2 }}>{date.getDate()}</div>
              </div>
              <div className="week-day-tasks">
                {shown.map(task => (
                  <div
                    key={task.id}
                    className={`week-task-item ${task.completed ? "completed-item" : ""}`}
                    style={{ borderLeft: `3px solid var(--priority-${task.priority === "High" ? "high" : task.priority === "Medium" ? "med" : "low"}-text)` }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        <input
                          type="checkbox"
                          className="task-checkbox"
                          checked={task.completed}
                          onChange={e => updateTask(task.id, doneToggle(task, e.target.checked))}
                          style={{ width: 13, height: 13 }}
                        />
                        <button
                          className="week-task-time week-time-clickable"
                          onClick={() => setTimePicker({ id: task.id, value: task.timeSlot })}
                          title={t("calendar.clickChangeTime")}
                        >
                          {ft(task.timeSlot)}
                        </button>
                      </div>
                      <button className="delete-btn" onClick={() => deleteTask(task.id)} style={{ padding: "1px 4px", fontSize: 11 }}>✕</button>
                    </div>
                    <div className="week-task-desc">{task.description || <span style={{ color: "var(--text-faint)" }}>{t("common.untitled")}</span>}</div>
                  </div>
                ))}
                {tasks.length === 0 && (
                  <div style={{ padding: "12px 10px", color: "var(--text-faint)", fontSize: 11, textAlign: "center" }}>{t("calendar.empty")}</div>
                )}
                {hidden > 0 && (
                  <button className="more-btn" data-testid="more-btn" onClick={() => setOpenDay(ds)}>
                    {t("common.more")} <span className="more-count">+{hidden}</span>
                  </button>
                )}
              </div>
              <div className="week-day-foot">
                <button
                  className="add-row-btn"
                  style={{ fontSize: 11, padding: "4px 6px", marginTop: 0, flex: 1, minWidth: 0 }}
                  onClick={() => addTaskForDay(ds)}
                >
                  {t("calendar.addShort")}
                </button>
                <button
                  className="add-row-btn week-day-icon-btn"
                  data-testid={`week-delete-day-${ds}`}
                  disabled={tasks.length === 0}
                  title={t("calendar.deleteDay")}
                  aria-label={t("calendar.deleteDay")}
                  onClick={() => { if (tasks.length > 0) setPendingDelete({ kind: "day", date: ds }) }}
                >
                  <TrashIcon size={12} />
                </button>
                <button
                  className="add-row-btn week-day-icon-btn"
                  title={t("calendar.copyFromDay")}
                  aria-label={t("calendar.copyFromDay")}
                  onClick={() => setCopyDay(copyDay === ds ? null : ds)}
                >
                  ⧉
                </button>
                {copyDay === ds && (
                  <select
                    autoFocus
                    defaultValue=""
                    style={{ fontSize: 11, padding: "3px 4px", border: "1px solid var(--border)", borderRadius: 4, background: "var(--surface)", color: "var(--text)", width: "100%", marginTop: 2 }}
                    onChange={e => { copyTasksToDay(e.target.value, ds); setCopyDay(null) }}
                    onBlur={() => setCopyDay(null)}
                  >
                    <option value="">{t("calendar.copyFromPlaceholder")}</option>
                    {weekDates.map((d, idx) => {
                      const dds = toDateStr(d)
                      if (dds === ds) return null
                      return <option key={dds} value={dds}>{dow[idx]} {d.getDate()}</option>
                    })}
                  </select>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* Full task list for the week */}
      <div className="card" style={{ marginTop: 20 }}>
        <div className="card-header">
          <span className="card-title">{t("calendar.allTasksWeek")}</span>
        </div>
        <div className="task-table-wrap">
          <table className="task-table">
            <thead>
              <tr>
                <th style={{ width: 110 }}>{t("table.time")}</th>
                <th>{t("table.task")}</th>
                <th style={{ width: 112 }}>{t("table.priority")}</th>
                <th style={{ width: 120 }}>{t("table.status")}</th>
                <th style={{ width: 80 }}>{t("table.duration")}</th>
                <th style={{ width: 60, textAlign: "center" }}>{t("table.done")}</th>
                <th style={{ width: 32 }}></th>
              </tr>
            </thead>
            <tbody>
              {allWeekTasks.length === 0 && (
                <tr><td colSpan={7} style={{ textAlign: "center", padding: "24px", color: "var(--text-faint)", fontSize: 13 }}>{t("calendar.noTasksWeek")}</td></tr>
              )}
              {(() => { let budget = tableExpanded ? Infinity : TASKS_VISIBLE; return weekDates.map((date, i) => {
                const dayTasks = weekTasksByDay[i]
                const shownTasks = dayTasks.slice(0, budget)
                budget -= shownTasks.length
                if (shownTasks.length === 0) return null
                const ds = toDateStr(date)
                const doneCount = dayTasks.filter(x => x.completed).length
                return (
                <Fragment key={ds}>
                <tr className={`week-group-row${ds === todayStr ? " is-today" : ""}`} data-testid="week-group-row">
                  <th colSpan={7} scope="rowgroup">
                    <span className="week-group-day">{groupFmt.format(date)}</span>
                    <span className="week-group-meta">{countLabel(dayTasks.length)} · {t("common.doneCount", { count: doneCount })}</span>
                  </th>
                </tr>
                {shownTasks.map(task => (
                <tr key={task.id} className={`${task.priority === "High" ? "row-high" : task.priority === "Medium" ? "row-medium" : "row-low"} ${task.completed ? "row-completed" : ""}`}>
                  <td data-cell="time">
                    <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                      <span style={{ fontVariantNumeric: "tabular-nums", fontSize: 12 }}>{ft(task.timeSlot)}</span>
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
                </Fragment>
                )
              }) })()}
              <TableMore colSpan={7} total={allWeekTasks.length} expanded={tableExpanded} onToggle={() => setTableExpanded(x => !x)} testId="week-table-more" />
            </tbody>
          </table>
        </div>
      </div>

      {openDay && (
        <DayTasksDialog
          date={parseDateStr(openDay)}
          tasks={data.tasks.filter(t => t.date === openDay)}
          onClose={() => setOpenDay(null)}
          updateTask={updateTask}
          deleteTask={deleteTask}
          onAdd={() => addTaskForDay(openDay)}
        />
      )}

      {pendingDelete && (() => {
        const tasks = pendingDelete.kind === "week"
          ? allWeekTasks
          : data.tasks.filter(x => x.date === pendingDelete.date)
        const ids = tasks.map(x => x.id)
        const title = pendingDelete.kind === "week" ? t("calendar.deleteWeek") : t("calendar.deleteDay")
        const untitled = t("common.untitled")
        const range = pendingDelete.kind === "week"
          ? `${formatDMY(monday)} → ${formatDMY(weekDates[6])}`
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
        const toMonday = weekStart(copyTarget)
        const toCopy = copyWeek(data.tasks, monday, toMonday, makeIdFactory())
        const same = toDateStr(toMonday) === toDateStr(monday)
        return (
          <CopyDialog
            title={t("calendar.copyWeekTitle")}
            sourceRange={rangeLabel}
            picker={
              <select
                className="cal-select cal-week-select"
                data-testid="copy-week-select"
                aria-label={t("calendar.targetWeek")}
                value={toDateStr(toMonday)}
                onChange={e => setCopyTarget(parseDateStr(e.target.value))}
              >
                {weekChoices(monday).map(m => {
                  const existing = weekTasks(data.tasks, m).length
                  return (
                    <option key={toDateStr(m)} value={toDateStr(m)}>
                      {t("calendar.weekOption", { n: isoWeek(m), range: formatRange(m, addDays(m, 6)) })}
                      {toDateStr(m) === toDateStr(monday) ? ` · ${t("calendar.thisSource")}` : existing > 0 ? ` · ${countLabel(existing)}` : ""}
                    </option>
                  )
                })}
              </select>
            }
            targetRange={formatRange(toMonday, addDays(toMonday, 6))}
            summary={t("calendar.copySummary", { count: toCopy.length })}
            same={same}
            canConfirm={!same && toCopy.length > 0}
            onConfirm={() => { addMany(toCopy); setCopyTarget(null) }}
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
