import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, useState } from "react"
import { createRoot, type Root } from "react-dom/client"
import DayTasksDialog from "../../src/components/DayTasksDialog"
import { MemoryRouter } from "react-router-dom"
import WeekView from "../../src/views/WeekView"
import type { AppData, Task } from "../../src/App"
import { toDateStr } from "../../src/dateUtils"

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
Element.prototype.scrollIntoView ??= function () {}

const today = toDateStr(new Date())
const task = (i: number, over: Partial<Task> = {}): Task => ({
  id: `t${i}`,
  timeSlot: `${(i % 12) + 1}:00 ${i < 12 ? "AM" : "PM"}`,
  description: `Task ${i}`,
  priority: "Low",
  status: "Not Started",
  duration: "",
  notes: "",
  completed: false,
  date: today,
  ...over,
})

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe("DayTasksDialog", () => {
  it("lists every task sorted by time, as an accessible modal", async () => {
    const tasks = [task(3), task(1), task(2)]
    await act(async () => root.render(<DayTasksDialog date={new Date()} tasks={tasks} onClose={() => {}} updateTask={() => {}} deleteTask={() => {}} />))
    const dialog = document.querySelector("[role=dialog]")!
    expect(dialog.getAttribute("aria-modal")).toBe("true")
    const values = [...document.querySelectorAll<HTMLInputElement>(".dtd-desc")].map(i => i.value)
    expect(values).toEqual(["Task 1", "Task 2", "Task 3"])
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Close")
    expect(document.body.style.overflow).toBe("hidden")
  })

  it("closes on Escape and on backdrop, restores body scroll", async () => {
    const onClose = vi.fn()
    await act(async () => root.render(<DayTasksDialog date={new Date()} tasks={[task(1)]} onClose={onClose} updateTask={() => {}} deleteTask={() => {}} />))
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
    const scrim = document.querySelector(".dtd-scrim")!
    scrim.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))
    expect(onClose).toHaveBeenCalledTimes(2)
    act(() => root.render(<></>))
    expect(document.body.style.overflow).toBe("")
  })

  it("edits, toggles and deletes through callbacks", async () => {
    const updateTask = vi.fn()
    const deleteTask = vi.fn()
    await act(async () => root.render(<DayTasksDialog date={new Date()} tasks={[task(1)]} onClose={() => {}} updateTask={updateTask} deleteTask={deleteTask} />))
    await act(async () => document.querySelector<HTMLInputElement>(".task-checkbox")!.click())
    expect(updateTask).toHaveBeenCalledWith("t1", { completed: true, status: "Completed" })
    await act(async () => document.querySelector<HTMLButtonElement>(".dtd-delete")!.click())
    expect(deleteTask).toHaveBeenCalledWith("t1")
  })

  it("focuses the newly added task even when it sorts into the middle", async () => {
    function Harness() {
      const [tasks, setTasks] = useState([task(1), task(20)])
      return <DayTasksDialog date={new Date()} tasks={tasks} onClose={() => {}} updateTask={() => {}} deleteTask={() => {}}
        onAdd={() => setTasks(t => [...t, task(5, { id: "new", description: "" })])} />
    }
    await act(async () => root.render(<Harness />))
    await act(async () => document.querySelector<HTMLButtonElement>(".dtd-add")!.click())
    const focused = document.activeElement as HTMLInputElement
    expect(focused.dataset.taskId).toBe("new")
    const order = [...document.querySelectorAll<HTMLInputElement>(".dtd-desc")].map(i => i.dataset.taskId)
    expect(order.indexOf("new")).toBe(1)
  })
})

describe("WeekView overflow", () => {
  const data = (n: number): AppData => ({ tasks: Array.from({ length: n }, (_, i) => task(i)), importantDates: [], top3: [] })
  const props = { updateTask: () => {}, addTask: () => {}, deleteTask: () => {}, updateTop3: () => {}, updateImportantDates: () => {} }

  it("caps a week day column at 3 cards; the 4th slot is More with the hidden count", async () => {
    await act(async () => root.render(<MemoryRouter><WeekView data={data(20)} {...props} /></MemoryRouter>))
    const col = [...document.querySelectorAll(".week-day-col")].find(c => c.querySelector(".more-btn"))!
    expect(col.querySelectorAll(".week-task-item")).toHaveLength(3)
    expect(col.querySelector(".more-count")!.textContent).toBe("+17")
    await act(async () => col.querySelector<HTMLButtonElement>(".more-btn")!.click())
    expect(document.querySelectorAll("[data-testid=more-item]")).toHaveLength(20)
  })

  it("'All tasks this week' shows 14 rows in total, More expands in place and Show less collapses", async () => {
    await act(async () => root.render(<MemoryRouter><WeekView data={data(20)} {...props} /></MemoryRouter>))
    const rows = () => document.querySelectorAll(".task-table tbody tr:not(.week-group-row):not(.more-row)")
    expect(document.querySelector("[data-testid=week-group-row]")!.textContent).toMatch(/20 tasks/)
    expect(rows()).toHaveLength(14)
    const more = document.querySelector<HTMLButtonElement>("[data-testid=week-table-more]")!
    expect(more.querySelector(".more-count")!.textContent).toBe("+6")
    await act(async () => more.click())
    expect(rows()).toHaveLength(20)
    expect(more.getAttribute("aria-expanded")).toBe("true")
    await act(async () => more.click())
    expect(rows()).toHaveLength(14)
  })

  it("shows no More button when a day fits", async () => {
    await act(async () => root.render(<MemoryRouter><WeekView data={data(3)} {...props} /></MemoryRouter>))
    expect(document.querySelector(".more-btn")).toBeNull()
  })
})
