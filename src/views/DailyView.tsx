import { useState } from "react"
import type { Task, ImportantDate, AppData, Priority } from "../App"
import { TimePickerDialog, DurationPickerDialog } from "../timePicker"
import { formatTimeSlot, timeSlotMinutes, toDateStr, formatDMY, parseDateStr } from "../dateUtils"
import { useT } from "../i18n"
import { useSettings } from "../settings/SettingsContext"
import LiveControl from "../features/desktop/LiveControl"
import { capList, SHORT_LIST_VISIBLE, TASKS_VISIBLE } from "../features/lists/limits"
import { newId } from "../features/lists/ids"
import ListDialog from "../components/ListDialog"
import DayTasksDialog from "../components/DayTasksDialog"
import { DurationText, PrioritySelect, StatusSelect, useDurationLimit } from "../features/tasks/TaskCells"
import { doneToggle } from "../features/tasks/status"
import ConfirmDialog, { confirmTaskLine } from "../features/calendar/ConfirmDialog"
import CopyDialog from "../features/calendar/CopyDialog"
import PeriodMenu from "../features/calendar/PeriodMenu"
import { addDays } from "../features/calendar/calendarMath"

/** Focus an input that appears on the next render (inline row or inside a dialog). */
function focusLater(selector: string) {
  requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector<HTMLInputElement>(selector)?.focus()))
}

interface Props {
  data: AppData
  updateTask: (id: string, patch: Partial<Task>) => void
  addTask: (task: Task) => void
  deleteTask: (id: string) => void
  updateTop3: (top3: string[]) => void
  updateImportantDates: (dates: ImportantDate[]) => void
}

function rowClass(p: Priority) {
  return p === "High" ? "row-high" : p === "Medium" ? "row-medium" : "row-low"
}

export default function DailyView({ data, updateTask, addTask, deleteTask, updateTop3, updateImportantDates }: Props) {
  const { t, locale } = useT()
  const { settings } = useSettings()
  const today = new Date()
  const todayStr = toDateStr(today)
  const todayTasks = data.tasks
    .filter(t => t.date === todayStr)
    .sort((a, b) => timeSlotMinutes(a.timeSlot) - timeSlotMinutes(b.timeSlot))

  const total = todayTasks.length
  const done = todayTasks.filter(t => t.completed).length
  const inProg = todayTasks.filter(t => t.status === "In Progress").length
  const highPri = todayTasks.filter(t => t.priority === "High" && !t.completed).length

  const dateLabel = today.toLocaleDateString(locale, { weekday: "long", year: "numeric", month: "long", day: "numeric" })

  const [timePicker, setTimePicker] = useState<{ id: string; value: string } | null>(null)
  const [durationPicker, setDurationPicker] = useState<{ id: string; value: string } | null>(null)
  const durationLimit = useDurationLimit()

  function newTask(): Task {
    return {
      id: newId(),
      timeSlot: "12:00 PM",
      description: "",
      priority: "Low",
      status: "Not Started",
      duration: "",
      notes: "",
      completed: false,
      date: todayStr,
    }
  }

  function addImpDate() {
    const id = newId()
    updateImportantDates([...data.importantDates, { id, date: todayStr, description: "" }])
    if (data.importantDates.length >= SHORT_LIST_VISIBLE) setDialog("dates")
    focusLater(`[data-date-id="${id}"]`)
  }

  function updateImpDate(id: string, patch: Partial<ImportantDate>) {
    updateImportantDates(data.importantDates.map(d => d.id === id ? { ...d, ...patch } : d))
  }

  function deleteImpDate(id: string) {
    updateImportantDates(data.importantDates.filter(d => d.id !== id))
  }

  const [dialog, setDialog] = useState<"dates" | "priorities" | "tasks" | null>(null)
  const [pendingDelete, setPendingDelete] = useState(false)
  const [copyTarget, setCopyTarget] = useState<string | null>(null)
  const ft = (slot: string) => formatTimeSlot(slot, settings.timeFormat)
  const dates = capList(data.importantDates, SHORT_LIST_VISIBLE)
  const priorities = capList(data.top3, SHORT_LIST_VISIBLE)
  const tasks = capList(todayTasks, TASKS_VISIBLE)

  function setPriority(i: number, text: string) {
    const next = [...data.top3]
    next[i] = text
    updateTop3(next)
  }

  function removePriority(i: number) {
    updateTop3(data.top3.filter((_, idx) => idx !== i))
  }

  function addPriority() {
    const index = data.top3.length
    updateTop3([...data.top3, ""])
    // A new item past the cap lives in the full list; open it there.
    if (index >= SHORT_LIST_VISIBLE) setDialog("priorities")
    focusLater(`[data-priority-index="${index}"]`)
  }

  return (
    <div>
      {/* Stats */}
      <div className="stats-row">
        <div className="stat-card">
          <div className="stat-value">{total}</div>
          <div className="stat-label">{t("daily.totalTasks")}</div>
        </div>
        <div className="stat-card accent-green">
          <div className="stat-value">{done}</div>
          <div className="stat-label">{t("stats.completed")}</div>
        </div>
        <div className="stat-card accent-primary">
          <div className="stat-value">{inProg}</div>
          <div className="stat-label">{t("stats.inProgress")}</div>
        </div>
        <div className="stat-card accent-red">
          <div className="stat-value">{highPri}</div>
          <div className="stat-label">{t("stats.highPriority")}</div>
        </div>
      </div>

      {/* Date Banner */}
      <div className="date-banner">
        <div>
          <div className="date-banner-label">{t("daily.todaysDate")}</div>
          <div className="date-banner-value">{dateLabel}</div>
        </div>
        <div className="date-banner-side">
        <LiveControl />
        <div style={{ fontSize: 13, opacity: 0.75, textAlign: "right" }}>
          <span>{t("daily.tasksDone", { done, total })}</span>
          {total > 0 && (
            <div style={{ marginTop: 4 }}>
              <div style={{ background: "rgba(255,255,255,0.2)", borderRadius: 4, height: 5, width: 120 }}>
                <div style={{ background: "#fff", borderRadius: 4, height: 5, width: `${total ? (done / total) * 100 : 0}%`, transition: "width 0.4s" }} />
              </div>
            </div>
          )}
        </div>
        </div>
      </div>

      {/* Top grid: Important Dates + Top 3 */}
      <div className="top-grid">
        <div className="card">
          <div className="card-header">
            <span className="card-title">
              {t("daily.importantDates")}
              {data.importantDates.length > 0 && <span className="card-count">{data.importantDates.length}</span>}
            </span>
            <button className="add-row-btn" style={{ width: "auto", marginTop: 0, padding: "3px 10px", fontSize: 11.5 }} onClick={addImpDate}>+ {t("common.add")}</button>
          </div>
          <table className="imp-dates-table">
            <thead>
              <tr>
                <th>{t("table.date")}</th>
                <th>{t("daily.descriptionCol")}</th>
                <th style={{ width: 32 }}></th>
              </tr>
            </thead>
            <tbody>
              {dates.shown.map(d => (
                <tr key={d.id}>
                  <td>
                    <input
                      type="date"
                      className="cell-input"
                      value={d.date}
                      onChange={e => updateImpDate(d.id, { date: e.target.value })}
                      style={{ colorScheme: "auto" }}
                    />
                  </td>
                  <td>
                    <input
                      className="cell-input"
                      value={d.description}
                      onChange={e => updateImpDate(d.id, { description: e.target.value })}
                      placeholder={t("daily.descPlaceholder")}
                    />
                  </td>
                  <td>
                    <button className="delete-btn" onClick={() => deleteImpDate(d.id)} aria-label={t("daily.deleteDate")}>✕</button>
                  </td>
                </tr>
              ))}
              {dates.hidden > 0 && (
                <tr className="more-row">
                  <td colSpan={3}>
                    <button className="more-btn" data-testid="dates-more" onClick={() => setDialog("dates")}>
                      {t("common.more")} <span className="more-count">+{dates.hidden}</span>
                    </button>
                  </td>
                </tr>
              )}
              {data.importantDates.length === 0 && (
                <tr><td colSpan={3} style={{ textAlign: "center", color: "var(--text-faint)", padding: "18px 12px", fontSize: 12 }}>{t("daily.noImportantDates")}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="card">
          <div className="card-header">
            <span className="card-title">
              <span style={{ color: "var(--primary)", marginRight: 6 }}>◆</span>
              {t("daily.topPriorities")}
              {data.top3.length > 0 && <span className="card-count">{data.top3.length}</span>}
            </span>
            <button
              className="add-row-btn"
              style={{ width: "auto", marginTop: 0, padding: "3px 10px", fontSize: 11.5 }}
              onClick={addPriority}
            >
              + {t("common.add")}
            </button>
          </div>
          <div className="priorities-list">
            {priorities.shown.map((text, i) => (
              <div key={i} className="priority-item">
                <div className="priority-num">{i + 1}</div>
                <input
                  className="priority-input"
                  data-priority-index={i}
                  value={text}
                  onChange={e => setPriority(i, e.target.value)}
                  placeholder={t("daily.priorityPlaceholder", { n: i + 1 })}
                />
                <button className="delete-btn priority-delete" onClick={() => removePriority(i)} aria-label={t("daily.deletePriority", { n: i + 1 })}>✕</button>
              </div>
            ))}
            {data.top3.length === 0 && <div className="priorities-empty">{t("daily.noPriorities")}</div>}
            {priorities.hidden > 0 && (
              <button className="more-btn" data-testid="priorities-more" onClick={() => setDialog("priorities")}>
                {t("common.more")} <span className="more-count">+{priorities.hidden}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Tasks Table */}
      <div className="card">
        <div className="card-header">
          <span className="card-title">{t("daily.tasks")}</span>
          <div className="card-header-actions">
            <button className="add-row-btn" style={{ width: "auto", marginTop: 0, padding: "3px 10px", fontSize: 11.5 }} onClick={() => addTask(newTask())}>+ {t("common.addTask")}</button>
            <PeriodMenu
              copyTestId="copy-day-btn"
              deleteTestId="delete-day-btn"
              onCopy={() => setCopyTarget(toDateStr(addDays(today, 1)))}
              onDelete={() => { if (total > 0) setPendingDelete(true) }}
              onCompleteAll={() => todayTasks.filter(task => !task.completed).forEach(task => updateTask(task.id, doneToggle(task, true)))}
              deleteDisabled={total === 0}
              completeDisabled={todayTasks.every(task => task.completed)}
            />
          </div>
        </div>
        <div className="task-table-wrap">
          <table className="task-table">
            <thead>
              <tr>
                <th style={{ width: 110 }}>{t("daily.timeSlot")}</th>
                <th>{t("daily.descriptionCol")}</th>
                <th style={{ width: 112 }}>{t("table.priority")}</th>
                <th style={{ width: 120 }}>{t("table.status")}</th>
                <th style={{ width: 80 }}>{t("table.duration")}</th>
                <th>{t("table.notes")}</th>
                <th style={{ width: 80, textAlign: "center" }}>{t("stats.completed")}</th>
                <th style={{ width: 32 }}></th>
              </tr>
            </thead>
            <tbody>
              {tasks.shown.map(task => (
                <tr
                  key={task.id}
                  className={`${rowClass(task.priority)} ${task.completed ? "row-completed" : ""} ${task.status === "Deferred" ? "row-deferred" : ""}`}
                >
                  <td data-cell="time">
                    <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                      <span style={{ fontSize: 13, fontVariantNumeric: "tabular-nums" }}>{task.timeSlot ? formatTimeSlot(task.timeSlot, settings.timeFormat) : "—"}</span>
                      <button
                        className="time-pick-btn"
                        title={t("daily.changeTime")}
                        onClick={() => setTimePicker({ id: task.id, value: task.timeSlot })}
                      >◷</button>
                    </div>
                  </td>
                  <td data-cell="desc">
                    <input
                      className="cell-input"
                      value={task.description}
                      onChange={e => updateTask(task.id, { description: e.target.value })}
                      placeholder={t("daily.taskPlaceholder")}
                    />
                  </td>
                  <td data-cell="prio">
                    <PrioritySelect task={task} onChange={priority => updateTask(task.id, { priority })} />
                  </td>
                  <td data-cell="status">
                    <StatusSelect task={task} onChange={status => updateTask(task.id, { status })} />
                  </td>
                  <td data-cell="dur">
                    <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                      <DurationText task={task} tasks={data.tasks} style={{ fontSize: 13 }} />
                      <button
                        className="time-pick-btn"
                        title={t("daily.changeDuration")}
                        onClick={() => setDurationPicker({ id: task.id, value: task.duration })}
                      >◷</button>
                    </div>
                  </td>
                  <td data-cell="notes">
                    <input
                      className="cell-input"
                      value={task.notes}
                      onChange={e => updateTask(task.id, { notes: e.target.value })}
                      placeholder={t("daily.notesPlaceholder")}
                    />
                  </td>
                  <td data-cell="done" style={{ textAlign: "center" }}>
                    <input
                      type="checkbox"
                      className="task-checkbox"
                      checked={task.completed}
                      onChange={e => updateTask(task.id, doneToggle(task, e.target.checked))}
                    />
                  </td>
                  <td data-cell="del">
                    <button className="delete-btn" onClick={() => deleteTask(task.id)} aria-label={t("daily.deleteTask")}>✕</button>
                  </td>
                </tr>
              ))}
              {tasks.hidden > 0 && (
                <tr className="more-row">
                  <td colSpan={8}>
                    <button className="more-btn" data-testid="tasks-more" onClick={() => setDialog("tasks")}>
                      {t("common.more")} <span className="more-count">+{tasks.hidden}</span>
                    </button>
                  </td>
                </tr>
              )}
              {todayTasks.length === 0 && (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: "28px 12px", color: "var(--text-faint)", fontSize: 13 }}>
                    {t("daily.empty", { add: t("common.addTask") })}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div style={{ padding: "8px 12px 12px" }}>
          <button className="add-row-btn" onClick={() => addTask(newTask())}>
            <span>+</span> {t("daily.addRow")}
          </button>
        </div>
      </div>

      {pendingDelete && (
        <ConfirmDialog
          title={t("calendar.deleteDay")}
          body={t("calendar.deleteConfirmBody", { count: todayTasks.length })}
          range={formatDMY(today)}
          items={todayTasks.map(task => confirmTaskLine(task, t("common.untitled"), ft))}
          canConfirm={todayTasks.length > 0}
          onConfirm={() => { todayTasks.forEach(task => deleteTask(task.id)); setPendingDelete(false) }}
          onClose={() => setPendingDelete(false)}
        />
      )}

      {copyTarget && (() => {
        const same = copyTarget === todayStr
        const copies = todayTasks.map(task => ({ ...task, id: newId(), date: copyTarget, completed: false, status: "Not Started" as const }))
        return (
          <CopyDialog
            title={t("calendar.copyDayTitle")}
            sourceRange={formatDMY(today)}
            picker={
              <input
                type="date"
                className="cal-select"
                data-testid="copy-day-select"
                aria-label={t("calendar.targetDay")}
                value={copyTarget}
                onChange={e => setCopyTarget(e.target.value || copyTarget)}
              />
            }
            targetRange={formatDMY(parseDateStr(copyTarget))}
            summary={t("calendar.copySummary", { count: copies.length })}
            same={same}
            canConfirm={!same && copies.length > 0}
            onConfirm={() => { copies.forEach(addTask); setCopyTarget(null) }}
            onClose={() => setCopyTarget(null)}
          />
        )
      })()}

      {dialog === "dates" && (
        <ListDialog
          title={t("daily.importantDates")}
          meta={t("daily.itemsCount", { count: data.importantDates.length })}
          onAdd={addImpDate}
          onClose={() => setDialog(null)}
          testId="dates-dialog"
        >
          {data.importantDates.map(d => (
            <li key={d.id} className="dtd-item list-item-date">
              <input
                type="date"
                className="dtd-desc list-date"
                value={d.date}
                aria-label={t("table.date")}
                onChange={e => updateImpDate(d.id, { date: e.target.value })}
              />
              <input
                className="dtd-desc"
                data-date-id={d.id}
                value={d.description}
                placeholder={t("daily.descPlaceholder")}
                aria-label={t("daily.descriptionCol")}
                onChange={e => updateImpDate(d.id, { description: e.target.value })}
              />
              <button className="dtd-icon-btn dtd-delete" onClick={() => deleteImpDate(d.id)} aria-label={t("daily.deleteDate")}>✕</button>
            </li>
          ))}
        </ListDialog>
      )}

      {dialog === "priorities" && (
        <ListDialog
          title={t("daily.topPriorities")}
          meta={t("daily.itemsCount", { count: data.top3.length })}
          onAdd={addPriority}
          onClose={() => setDialog(null)}
          testId="priorities-dialog"
        >
          {data.top3.map((text, i) => (
            <li key={i} className="dtd-item list-item-priority">
              <span className="priority-num">{i + 1}</span>
              <input
                className="dtd-desc"
                data-priority-index={i}
                value={text}
                placeholder={t("daily.priorityPlaceholder", { n: i + 1 })}
                onChange={e => setPriority(i, e.target.value)}
              />
              <button className="dtd-icon-btn dtd-delete" onClick={() => removePriority(i)} aria-label={t("daily.deletePriority", { n: i + 1 })}>✕</button>
            </li>
          ))}
        </ListDialog>
      )}

      {dialog === "tasks" && (
        <DayTasksDialog
          date={today}
          tasks={todayTasks}
          onClose={() => setDialog(null)}
          updateTask={updateTask}
          deleteTask={deleteTask}
          onAdd={() => addTask(newTask())}
        />
      )}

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
