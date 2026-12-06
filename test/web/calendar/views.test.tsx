import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { MemoryRouter } from "react-router-dom"
import MonthView from "../../../src/views/MonthView"
import WeekView from "../../../src/views/WeekView"
import type { AppData, Task } from "../../../src/App"
import { I18nProvider } from "../../../src/i18n"
import { SettingsProvider } from "../../../src/settings/SettingsContext"
import { DEFAULT_SETTINGS } from "../../../src/settings/types"
import { toDateStr } from "../../../src/dateUtils"

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
Element.prototype.scrollIntoView ??= function () {}

const mk = (id: string, date: string, over: Partial<Task> = {}): Task => ({
  id, timeSlot: "9:00 AM", description: id, priority: "Low", status: "Not Started",
  duration: "", notes: "", completed: false, date, ...over,
})
const mkData = (tasks: Task[]): AppData => ({ tasks, importantDates: [], top3: ["", "", ""] })

let root: Root
let host: HTMLDivElement
beforeEach(() => { host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove() })

const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid=${id}]`)!
const click = (el: Element) => act(async () => { (el as HTMLElement).click() })

function render(ui: React.ReactNode, url: string, opts: { lang?: "en" | "vi"; fmt?: "12h" | "24h" } = {}) {
  const props = { updateTask: () => {}, deleteTask: () => {}, updateTop3: () => {}, updateImportantDates: () => {} }
  return act(async () => root.render(
    <SettingsProvider initial={{ ...DEFAULT_SETTINGS, timeFormat: opts.fmt ?? "12h" }}>
      <I18nProvider lang={opts.lang ?? "en"}>
        <MemoryRouter initialEntries={[url]}>{typeof ui === "function" ? (ui as any)(props) : ui}</MemoryRouter>
      </I18nProvider>
    </SettingsProvider>,
  ))
}
const noop = () => {}
const baseProps = { updateTask: noop, deleteTask: noop, updateTop3: noop, updateImportantDates: noop }

describe("MonthView navigation", () => {
  const data = mkData([mk("jan1", "2027-01-10"), mk("jan2", "2027-01-11"), mk("feb1", "2027-02-03")])

  it("shows ?ym month, navigates, and returns to today", async () => {
    await render(<MonthView data={data} addTask={noop} {...baseProps} />, "/month?ym=2027-01")
    expect(q("month-label").textContent).toBe("January 2027")
    expect(document.querySelector(".stat-value")!.textContent).toBe("2")
    await click(q("month-next"))
    expect(q("month-label").textContent).toBe("February 2027")
    expect(document.querySelector(".stat-value")!.textContent).toBe("1")
    await click(q("month-today"))
    const now = new Date()
    expect(q("month-label").textContent).toBe(new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(now))
  })

  it("falls back to the current month for an invalid ym", async () => {
    await render(<MonthView data={data} addTask={noop} {...baseProps} />, "/month?ym=abc")
    expect(q("month-label").textContent).toBe(new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(new Date()))
  })

  it("month/year selects change the month", async () => {
    await render(<MonthView data={data} addTask={noop} {...baseProps} />, "/month?ym=2027-01")
    const sel = q("month-select") as HTMLSelectElement
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!
      setter.call(sel, "2")
      sel.dispatchEvent(new Event("change", { bubbles: true }))
    })
    expect(q("month-label").textContent).toBe("March 2027")
  })

  it("copy month Jan -> Feb reports skipped days and adds copies", async () => {
    const addTask = vi.fn()
    const d = mkData([mk("a", "2027-01-28"), mk("b", "2027-01-31", { completed: true, status: "Completed" })])
    await render(<MonthView data={d} addTask={addTask} {...baseProps} />, "/month?ym=2027-01")
    await click(q("copy-month-btn"))
    expect(q("copy-dialog")).toBeTruthy()
    expect(q("copy-target-range").textContent).toBe("01/02/27 - 28/02/27")
    expect(q("copy-skipped").textContent).toContain("1")
    await click(q("copy-confirm"))
    expect(addTask).toHaveBeenCalledTimes(1)
    expect(addTask.mock.calls[0][0]).toMatchObject({ date: "2027-02-28", completed: false })
    expect(document.querySelector("[data-testid=copy-dialog]")).toBeNull()
  })

  it("renders Vietnamese labels", async () => {
    await render(<MonthView data={data} addTask={noop} {...baseProps} />, "/month?ym=2027-01", { lang: "vi" })
    expect(host.textContent).toContain("Tháng này")
    expect(host.textContent).toContain("Tổng quan lịch tháng")
  })

  it("shows 24h time in the task table", async () => {
    const d = mkData([mk("pm", "2027-01-10", { timeSlot: "1:00 PM" })])
    await render(<MonthView data={d} addTask={noop} {...baseProps} />, "/month?ym=2027-01", { fmt: "24h" })
    expect(host.textContent).toContain("13:00")
    expect(host.textContent).not.toContain("1:00 PM")
  })
})

describe("WeekView navigation and copy", () => {
  const d = mkData([mk("mon", "2026-12-07", { timeSlot: "1:00 PM" }), mk("sun", "2026-12-13"), mk("other", "2026-12-20")])

  it("shows the Monday-Sunday range and moves back a week", async () => {
    await render(<WeekView data={d} addTask={noop} {...baseProps} />, "/week?d=2026-12-09")
    expect(q("week-range").textContent).toBe("07/12/26 - 13/12/26")
    await click(q("week-prev"))
    expect(q("week-range").textContent).toBe("30/11/26 - 06/12/26")
    await click(q("week-next"))
    await click(q("week-next"))
    expect(q("week-range").textContent).toBe("14/12/26 - 20/12/26")
    await click(q("week-today"))
    expect(q("week-range").textContent).not.toBe("14/12/26 - 20/12/26")
  })

  it("copy week defaults to next week and calls addTask per task", async () => {
    const addTask = vi.fn()
    await render(<WeekView data={d} addTask={addTask} {...baseProps} />, "/week?d=2026-12-09")
    await click(q("copy-week-btn"))
    expect(q("copy-target-range").textContent).toBe("14/12/26 - 20/12/26")
    await click(q("copy-confirm"))
    expect(addTask).toHaveBeenCalledTimes(2)
    expect(addTask.mock.calls.map(c => c[0].date)).toEqual(["2026-12-14", "2026-12-20"])
    await click(q("week-next"))
  })

  it("copy dialog picks the target week from one select; same week disables confirm", async () => {
    await render(<WeekView data={d} addTask={noop} {...baseProps} />, "/week?d=2026-12-09")
    await click(q("copy-week-btn"))
    const select = q("copy-week-select") as HTMLSelectElement
    // 12 weeks back + source + 26 ahead, labelled with ISO week numbers and existing task counts.
    expect(select.options.length).toBe(39)
    expect(select.value).toBe("2026-12-14")
    const opt = (v: string) => [...select.options].find(o => o.value === v)!.textContent
    expect(opt("2026-12-07")).toBe("Week 50 · 07/12/26 - 13/12/26 · source")
    expect(opt("2026-12-14")).toBe("Week 51 · 14/12/26 - 20/12/26 · 1 task")
    await act(async () => {
      select.value = "2027-03-01"
      select.dispatchEvent(new Event("change", { bubbles: true }))
    })
    expect(q("copy-target-range").textContent).toBe("01/03/27 - 07/03/27")
    await act(async () => {
      select.value = "2026-12-07"
      select.dispatchEvent(new Event("change", { bubbles: true }))
    })
    expect(q("copy-target-range").textContent).toBe("07/12/26 - 13/12/26")
    expect((q("copy-confirm") as HTMLButtonElement).disabled).toBe(true)
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
    await act(async () => {})
    expect(document.querySelector("[data-testid=copy-dialog]")).toBeNull()
  })

  it("shows 24h and Vietnamese", async () => {
    await render(<WeekView data={d} addTask={noop} {...baseProps} />, "/week?d=2026-12-09", { lang: "vi", fmt: "24h" })
    expect(host.textContent).toContain("13:00")
    expect(host.textContent).toContain("Tổng quan tuần")
  })

  it("keeps the toDateStr contract for today in default route", async () => {
    await render(<WeekView data={d} addTask={noop} {...baseProps} />, "/week")
    expect(q("week-range").textContent).toMatch(/^\d{2}\/\d{2}\/\d{2} - \d{2}\/\d{2}\/\d{2}$/)
    expect(toDateStr(new Date())).toBeTruthy()
  })
})
