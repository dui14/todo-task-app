import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { act, useState } from "react"
import { createRoot, type Root } from "react-dom/client"
import { MemoryRouter } from "react-router-dom"
import DailyView from "../../src/views/DailyView"
import MonthView from "../../src/views/MonthView"
import SeasonScene from "../../src/features/themes/SeasonScene"
import { SettingsProvider } from "../../src/settings/SettingsContext"
import { DEFAULT_SETTINGS, type Season } from "../../src/settings/types"
import type { AppData, ImportantDate, Task } from "../../src/App"
import { toDateStr } from "../../src/dateUtils"
import { CALENDAR_VISIBLE, capList, SHORT_LIST_VISIBLE, TASKS_VISIBLE } from "../../src/features/lists/limits"
import { syncCompletion } from "../../src/features/tasks/status"
import { newId } from "../../src/features/lists/ids"

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
Element.prototype.scrollIntoView ??= function () {}

const today = toDateStr(new Date())
const task = (i: number): Task => ({
  id: `t${i}`, timeSlot: `${(i % 12) + 1}:00 ${i < 12 ? "AM" : "PM"}`, description: `Task ${i}`, priority: "Low",
  status: "Not Started", duration: "", notes: "", completed: false, date: today,
})
const date = (i: number): ImportantDate => ({ id: `d${i}`, date: "2026-12-24", description: `Date ${i}` })
const noop = () => {}

let root: Root
let host: HTMLDivElement
beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
  localStorage.clear()
})
afterEach(() => {
  act(() => root.unmount())
  document.body.replaceChildren()
})

/** DailyView with real state so adds/deletes re-render like the app. */
function Daily({ initial }: { initial: AppData }) {
  const [data, setData] = useState(initial)
  return (
    <MemoryRouter>
      <DailyView
        data={data}
        updateTask={noop}
        addTask={t => setData(d => ({ ...d, tasks: [...d.tasks, t] }))}
        deleteTask={noop}
        updateTop3={top3 => setData(d => ({ ...d, top3 }))}
        updateImportantDates={importantDates => setData(d => ({ ...d, importantDates }))}
      />
    </MemoryRouter>
  )
}

const mount = async (initial: AppData) => act(async () => root.render(<Daily initial={initial} />))
const $ = (sel: string) => document.querySelector(sel)
const $$ = (sel: string) => document.querySelectorAll(sel)

describe("display caps (data is never limited)", () => {
  it("capList shows the cap and counts the rest", () => {
    expect(TASKS_VISIBLE).toBe(14)
    expect(SHORT_LIST_VISIBLE).toBe(4)
    expect(CALENDAR_VISIBLE).toBe(3)
    expect(capList([1, 2, 3, 4], 4)).toEqual({ shown: [1, 2, 3, 4], hidden: 0 })
    expect(capList([1, 2, 3, 4, 5, 6], 4)).toEqual({ shown: [1, 2, 3, 4], hidden: 2 })
  })

  it("new ids never collide, even within one tick", () => {
    const ids = new Set(Array.from({ length: 5000 }, newId))
    expect(ids.size).toBe(5000)
  })
})

describe("Daily", () => {
  it("important dates: 4 rows, then More (+N) opens the full editable list", async () => {
    await mount({ tasks: [], importantDates: Array.from({ length: 7 }, (_, i) => date(i)), top3: [] })
    expect($$(".imp-dates-table tbody tr:not(.more-row)")).toHaveLength(4)
    expect($("[data-testid=dates-more] .more-count")!.textContent).toBe("+3")
    await act(async () => ($("[data-testid=dates-more]") as HTMLButtonElement).click())
    expect($$("[data-testid=dates-dialog] .dtd-item")).toHaveLength(7)
  })

  it("no More when 4 or fewer dates", async () => {
    await mount({ tasks: [], importantDates: Array.from({ length: 4 }, (_, i) => date(i)), top3: [] })
    expect($("[data-testid=dates-more]")).toBeNull()
  })

  it("priorities are unlimited: 4 shown + More; adding past 4 opens the full list", async () => {
    await mount({ tasks: [], importantDates: [], top3: ["a", "b", "c", "d"] })
    expect($$(".priority-input")).toHaveLength(4)
    expect($("[data-testid=priorities-more]")).toBeNull()
    const add = [...$$(".top-grid .card")][1].querySelector<HTMLButtonElement>(".add-row-btn")!
    await act(async () => add.click())
    expect($$("[data-testid=priorities-dialog] .dtd-item")).toHaveLength(5)
    await act(async () => ($("[data-testid=priorities-dialog] .dtd-icon-btn") as HTMLButtonElement).click())
    expect($("[data-testid=priorities-more] .more-count")!.textContent).toBe("+1")
    expect([...$$(".top-grid .card")][1].querySelector(".card-count")!.textContent).toBe("5")
  })

  it("twenty priorities stay twenty", async () => {
    const top = Array.from({ length: 20 }, (_, i) => `p${i}`)
    await mount({ tasks: [], importantDates: [], top3: top })
    expect($("[data-testid=priorities-more] .more-count")!.textContent).toBe("+16")
    await act(async () => ($("[data-testid=priorities-more]") as HTMLButtonElement).click())
    expect($$("[data-testid=priorities-dialog] .dtd-item")).toHaveLength(20)
  })

  it("tasks: 14 rows, the 15th slot is More", async () => {
    await mount({ tasks: Array.from({ length: 18 }, (_, i) => task(i)), importantDates: [], top3: [] })
    expect($$(".task-table tbody tr:not(.more-row)")).toHaveLength(14)
    expect($("[data-testid=tasks-more] .more-count")!.textContent).toBe("+4")
    await act(async () => ($("[data-testid=tasks-more]") as HTMLButtonElement).click())
    expect($$("[data-testid=more-item]")).toHaveLength(18)
  })
})

describe("Month", () => {
  it("caps a day cell at 3 tasks + More; the month table at 14 rows + More", async () => {
    const data: AppData = { tasks: Array.from({ length: 16 }, (_, i) => task(i)), importantDates: [], top3: [] }
    await act(async () =>
      root.render(
        <MemoryRouter>
          <MonthView data={data} updateTask={noop} addTask={noop} deleteTask={noop} updateTop3={noop} updateImportantDates={noop} />
        </MemoryRouter>,
      ),
    )
    const cell = [...$$(".month-cell")].find(c => c.querySelector(".more-btn"))!
    expect(cell.querySelectorAll(".month-task-dot")).toHaveLength(3)
    expect(cell.querySelector(".more-count")!.textContent).toBe("+13")
    expect($$(".task-table tbody tr:not(.more-row)")).toHaveLength(14)
    const more = $("[data-testid=month-table-more]") as HTMLButtonElement
    expect(more.querySelector(".more-count")!.textContent).toBe("+2")
    await act(async () => more.click())
    expect($$(".task-table tbody tr:not(.more-row)")).toHaveLength(16)
  })
})

describe("SeasonScene", () => {
  const show = async (season: Season) => {
    localStorage.setItem("tdotask_settings", JSON.stringify({ ...DEFAULT_SETTINGS, season }))
    await act(async () => root.render(<SettingsProvider key={season}><SeasonScene variant="panel" /></SettingsProvider>))
  }

  it.each(["spring", "summer", "autumn", "winter"] as const)("%s draws a decorative, non-interactive scene", async s => {
    await show(s)
    const el = $("[data-testid=season-scene-panel]")!
    expect(el.classList.contains(`scene-${s}`)).toBe(true)
    expect(el.getAttribute("aria-hidden")).toBe("true")
    expect(el.querySelector("svg")).not.toBeNull()
    expect(el.querySelectorAll("button, a, input")).toHaveLength(0)
  })

  it("with seasons off: a day scene in light mode, a night scene in dark mode", async () => {
    await show("off")
    expect($("[data-testid=season-scene-panel]")!.classList.contains("scene-day")).toBe(true)
    localStorage.setItem("tdotask_settings", JSON.stringify({ ...DEFAULT_SETTINGS, season: "off", colorMode: "dark" }))
    await act(async () => root.render(<SettingsProvider key="night"><SeasonScene variant="panel" /></SettingsProvider>))
    expect($("[data-testid=season-scene-panel]")!.classList.contains("scene-night")).toBe(true)
  })

  it("winter has a swaying snowman, spring falling petals", async () => {
    await show("winter")
    expect($(".scene-snowman")).not.toBeNull()
    await show("spring")
    expect($$(".scene-fall").length).toBeGreaterThanOrEqual(6)
  })
})

describe("status and Done stay in step", () => {
  it("choosing Completed ticks Done; any other status clears it", () => {
    expect(syncCompletion({ status: "Completed" })).toEqual({ status: "Completed", completed: true })
    expect(syncCompletion({ status: "In Progress" })).toEqual({ status: "In Progress", completed: false })
  })
  it("ticking Done sets Completed; unticking returns to Not Started", () => {
    expect(syncCompletion({ completed: true })).toEqual({ completed: true, status: "Completed" })
    expect(syncCompletion({ completed: false })).toEqual({ completed: false, status: "Not Started" })
  })
  it("leaves unrelated patches and explicit pairs alone", () => {
    expect(syncCompletion({ description: "x" })).toEqual({ description: "x" })
    expect(syncCompletion({ completed: false, status: "Deferred" })).toEqual({ completed: false, status: "Deferred" })
  })
})
