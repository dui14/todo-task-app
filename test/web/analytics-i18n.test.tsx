import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { MemoryRouter } from "react-router-dom"
import AnalyseView from "../../src/views/AnalyseView"
import { SettingsProvider } from "../../src/settings/SettingsContext"
import { I18nProvider } from "../../src/i18n"
import type { AppData, Task } from "../../src/App"
import { toDateStr } from "../../src/dateUtils"

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
// recharts' ResponsiveContainer needs ResizeObserver
;(globalThis as any).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} }

const today = toDateStr(new Date())
const statuses = ["Not Started", "In Progress", "Completed", "Deferred"] as const
const task = (i: number): Task => ({
  id: `t${i}`, timeSlot: "9:00 AM", description: `Task ${i}`, priority: (["High", "Medium", "Low"] as const)[i % 3],
  status: statuses[i % 4], duration: "", notes: "", completed: statuses[i % 4] === "Completed", date: today,
})
const data: AppData = { tasks: Array.from({ length: 8 }, (_, i) => task(i)), importantDates: [], top3: [] }

let root: Root
let host: HTMLDivElement
beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  document.body.replaceChildren()
})

describe("Analytics follows the app language", () => {
  it("Vietnamese: no English status, priority, weekday or heatmap text", async () => {
    await act(async () =>
      root.render(
        <SettingsProvider>
          <I18nProvider lang="vi">
            <MemoryRouter>
              <AnalyseView data={data} />
            </MemoryRouter>
          </I18nProvider>
        </SettingsProvider>,
      ),
    )
    const text = host.textContent ?? ""
    expect(text).not.toMatch(/Not Started|In Progress|Deferred|\bMon\b|\bWed\b|\bFri\b|completed in|active days/)
    expect([...host.querySelectorAll(".an-pie-name")].map(n => n.textContent)).toEqual(["Chưa bắt đầu", "Đang làm", "Hoàn thành", "Hoãn lại"])
    expect(text).toMatch(/ngày có hoạt động/)
  })
})
