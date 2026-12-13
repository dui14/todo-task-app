import { afterEach, describe, expect, it, vi } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import App, { Countdown } from "../../src/App"
import { I18nProvider } from "../../src/i18n"
import { SettingsProvider } from "../../src/settings/SettingsContext"
import { DEFAULT_SETTINGS } from "../../src/settings/types"
import type { Task } from "../../src/App"
import { toDateStr } from "../../src/dateUtils"

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let host: HTMLDivElement | null = null

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  localStorage.clear()
  vi.useRealTimers()
})

async function mount() {
  host = document.createElement("div")
  document.body.appendChild(host)
  await act(async () => {
    root = createRoot(host!)
    root.render(<App />)
  })
  await act(async () => {})
  return host
}

describe("App (web mode)", () => {
  it("renders the header, nav and the daily view with seeded tasks", async () => {
    const el = await mount()
    expect(el.querySelector(".app-title")?.textContent).toBe("TDoTask")
    const nav = [...el.querySelectorAll(".nav-link")].map(a => a.textContent)
    expect(nav).toEqual(["Daily", "Weekly", "Monthly", "Analytics", "Settings"])
    expect(el.textContent).not.toContain("Loading…")
    const values = [...el.querySelectorAll("input")].map(i => i.value)
    expect(values).toContain("Morning standup")
  })

  it("toggles dark mode and remembers it", async () => {
    const el = await mount()
    const btn = el.querySelector<HTMLButtonElement>(".theme-toggle")!
    const wasDark = document.documentElement.classList.contains("dark")
    await act(async () => btn.click())
    expect(document.documentElement.classList.contains("dark")).toBe(!wasDark)
    expect(JSON.parse(localStorage.getItem("tdotask_settings")!).colorMode).toBe(wasDark ? "light" : "dark")
  })

  it("migrates the legacy theme key into settings", async () => {
    localStorage.setItem("theme", "dark")
    await mount()
    expect(document.documentElement.classList.contains("dark")).toBe(true)
  })

  it("switches the UI language from Settings and keeps it", async () => {
    window.history.pushState({}, "", "/settings")
    const el = await mount()
    const select = el.querySelector<HTMLSelectElement>('[data-testid="language-select"]')!
    await act(async () => {
      select.value = "vi"
      select.dispatchEvent(new Event("change", { bubbles: true }))
    })
    expect([...el.querySelectorAll(".nav-link")].map(a => a.textContent)).toEqual(["Ngày", "Tuần", "Tháng", "Thống kê", "Cài đặt"])
    expect(JSON.parse(localStorage.getItem("tdotask_settings")!).language).toBe("vi")
    expect(document.documentElement.lang).toBe("vi")
    window.history.pushState({}, "", "/")
  })

  it("shows the first 15 characters of a long countdown description and the full title", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 13, 8, 0, 0))
    const long = "Coding theory (kiến thức nền tảng, thuật toán, cấu trúc dữ liệu, OOP, database, networking, system design và backend)"
    const task: Task = {
      id: "c1", timeSlot: "9:00 AM", description: long, priority: "High", status: "Not Started",
      duration: "", notes: "", completed: false, date: toDateStr(new Date()),
    }
    host = document.createElement("div")
    document.body.appendChild(host)
    await act(async () => {
      root = createRoot(host!)
      root.render(
        <SettingsProvider initial={DEFAULT_SETTINGS}>
          <I18nProvider lang="en">
            <Countdown tasks={[task]} />
          </I18nProvider>
        </SettingsProvider>,
      )
    })
    const name = host.querySelector(".countdown-task-name")!
    expect(name.textContent).toBe(long.slice(0, 15) + "...")
    expect(name.textContent).not.toContain(long.slice(15))
    const label = name.closest(".countdown-label")!
    expect(label.getAttribute("title")).toBe(long)
    expect(label.classList.contains("countdown-ellipsis")).toBe(false)
    vi.useRealTimers()
  })

  it("redirects the old /analyse route to /analytics", async () => {
    window.history.pushState({}, "", "/analyse")
    await mount()
    expect(window.location.pathname).toBe("/analytics")
    window.history.pushState({}, "", "/")
  })
})
