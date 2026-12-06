import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import NotificationSettings from "../../../src/features/notifications/NotificationSettings"
import { I18nProvider } from "../../../src/i18n"
import { SettingsProvider } from "../../../src/settings/SettingsContext"
import type { Lang } from "../../../src/settings/types"

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

class FakeNotification {
  static permission: string = "granted"
  static requestPermission = vi.fn(async () => { FakeNotification.permission = "granted"; return "granted" })
  static calls: string[] = []
  constructor(title: string) { FakeNotification.calls.push(title) }
}

let root: Root, host: HTMLDivElement
const q = (id: string) => host.querySelector<HTMLInputElement | HTMLButtonElement>(`[data-testid="${id}"]`)!
const saved = () => JSON.parse(localStorage.getItem("tdotask_settings") ?? "{}")
const flush = () => act(async () => { await new Promise(r => setTimeout(r, 0)) })
async function mount(lang: Lang = "en") {
  await act(async () => { root.render(<I18nProvider lang={lang}><SettingsProvider><NotificationSettings /></SettingsProvider></I18nProvider>) })
  await flush()
}
const type = (el: HTMLInputElement, value: string) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!
  act(() => { setter.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })) })
}

beforeEach(() => {
  localStorage.clear()
  FakeNotification.permission = "granted"
  FakeNotification.calls = []
  vi.stubGlobal("Notification", FakeNotification)
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals() })

describe("NotificationSettings", () => {
  it("persists a preset", async () => {
    await mount()
    expect(q("notif-preset-15").getAttribute("aria-pressed")).toBe("true")
    act(() => q("notif-preset-10").click())
    await flush()
    expect(saved().notifications.beforeMinutes).toBe(10)
    expect(q("notif-preset-10").getAttribute("aria-pressed")).toBe("true")
  })
  it("clamps custom minutes", async () => {
    await mount()
    const input = q("notif-custom-minutes") as HTMLInputElement
    type(input, "999")
    act(() => { input.dispatchEvent(new FocusEvent("focusout", { bubbles: true })) })
    await flush()
    expect(saved().notifications.beforeMinutes).toBe(240)
    expect(input.value).toBe("240")
  })
  it("master off disables the sub controls", async () => {
    await mount()
    act(() => q("notif-enabled").click())
    await flush()
    expect(saved().notifications.enabled).toBe(false)
    for (const id of ["notif-before-enabled", "notif-at-start", "notif-preset-5", "notif-custom-minutes"]) expect((q(id) as any).disabled).toBe(true)
  })
  it("permission status, allow button and test button", async () => {
    FakeNotification.permission = "default"
    await mount()
    expect(q("notif-permission").textContent).toBe("Not asked")
    expect((q("notif-test") as HTMLButtonElement).disabled).toBe(true)
    await act(async () => { q("notif-allow").click() })
    expect(q("notif-permission").textContent).toBe("Granted")
    act(() => q("notif-test").click())
    expect(FakeNotification.calls).toEqual(["TDoTask"])
  })
  it("shows Vietnamese labels", async () => {
    await mount("vi")
    expect(host.textContent).toContain("Nhắc trước khi việc bắt đầu")
    expect(q("notif-permission").textContent).toBe("Đã cho phép")
  })
})
