import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import type { Task } from "../../../src/App"
import { toDateStr } from "../../../src/dateUtils"
import { useTaskNotifications } from "../../../src/features/notifications/useTaskNotifications"
import { SettingsProvider } from "../../../src/settings/SettingsContext"
import { DEFAULT_SETTINGS, type AppSettings } from "../../../src/settings/types"

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

const calls: { title: string; opts: any }[] = []
const requestPermission = vi.fn(async () => "granted")
class FakeNotification {
  static permission: string = "granted"
  static requestPermission = requestPermission
  constructor(title: string, opts?: any) { calls.push({ title, opts }) }
}

const task = (): Task => ({ id: "a", timeSlot: "10:00 AM", description: "Write report", priority: "High", status: "Not Started", duration: "1h", notes: "", completed: false, date: "2026-12-04" })
const settings = (n: Partial<AppSettings["notifications"]> = {}): AppSettings => ({ ...DEFAULT_SETTINGS, notifications: { ...DEFAULT_SETTINGS.notifications, beforeMinutes: 10, ...n } })

function Probe({ tasks }: { tasks: Task[] }) { useTaskNotifications(tasks); return null }

let root: Root, host: HTMLDivElement
const tasks = [task()]
const mount = (s: AppSettings) => act(() => { root.render(<SettingsProvider initial={s}><Probe tasks={tasks} /></SettingsProvider>) })

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 4, 9, 50, 0))
  calls.length = 0
  requestPermission.mockClear()
  FakeNotification.permission = "granted"
  vi.stubGlobal("Notification", FakeNotification)
  host = document.createElement("div")
  root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); vi.useRealTimers(); vi.unstubAllGlobals() })

describe("useTaskNotifications", () => {
  it("sends exactly one TDoTask notification, even after prefs change", () => {
    expect(toDateStr(new Date())).toBe("2026-12-04")
    mount(settings())
    expect(calls).toHaveLength(1)
    expect(calls[0].title).toBe("TDoTask")
    expect(calls[0].opts.body).toContain("Starts in 10 min: Write report")
    mount(settings({ beforeMinutes: 15 }))
    act(() => { vi.advanceTimersByTime(30_000) })
    expect(calls).toHaveLength(1)
  })
  it("sends nothing when disabled", () => {
    mount(settings({ enabled: false }))
    act(() => { vi.advanceTimersByTime(60_000) })
    expect(calls).toHaveLength(0)
  })
  it("sends nothing when permission is not granted", () => {
    FakeNotification.permission = "denied"
    mount(settings())
    expect(calls).toHaveLength(0)
  })
  it("requests permission once when enabled and default", () => {
    FakeNotification.permission = "default"
    mount(settings())
    mount(settings({ beforeMinutes: 20 }))
    expect(requestPermission).toHaveBeenCalledTimes(1)
  })
  it("never requests permission when disabled", () => {
    FakeNotification.permission = "default"
    mount(settings({ enabled: false }))
    expect(requestPermission).not.toHaveBeenCalled()
  })
})
