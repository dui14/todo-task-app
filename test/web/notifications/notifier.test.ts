import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const plugin = {
  isPermissionGranted: vi.fn(),
  requestPermission: vi.fn(),
  sendNotification: vi.fn(),
}
vi.mock("@tauri-apps/plugin-notification", () => plugin)

import { getPermission, notify, requestPermission } from "../../../src/features/notifications/notifier"
import { itDesktop, read } from "../helpers"

const WebNotification = vi.fn()

beforeEach(() => {
  Object.values(plugin).forEach(f => f.mockReset())
  WebNotification.mockReset()
  vi.stubGlobal("Notification", Object.assign(WebNotification, { permission: "denied", requestPermission: vi.fn() }))
})
afterEach(() => {
  delete (window as any).__TAURI_INTERNALS__
  vi.unstubAllGlobals()
})

describe("notifier in the desktop app (WebView2 denies the Web API)", () => {
  beforeEach(() => {
    ;(window as any).__TAURI_INTERNALS__ = {}
  })

  it("uses the native plugin even though the Web API says denied", async () => {
    plugin.isPermissionGranted.mockResolvedValue(true)
    expect(await getPermission()).toBe("granted")
    await notify("TDoTask", "hello", "k")
    expect(plugin.sendNotification).toHaveBeenCalledWith({ title: "TDoTask", body: "hello" })
    expect(WebNotification).not.toHaveBeenCalled()
  })

  it("asks the OS when not granted yet (macOS)", async () => {
    plugin.isPermissionGranted.mockResolvedValue(false)
    plugin.requestPermission.mockResolvedValue("granted")
    expect(await getPermission()).toBe("default")
    expect(await requestPermission()).toBe("granted")
  })

  it("never throws when the plugin fails", async () => {
    plugin.isPermissionGranted.mockRejectedValue(new Error("no plugin"))
    plugin.sendNotification.mockImplementation(() => {
      throw new Error("boom")
    })
    expect(await getPermission()).toBe("unsupported")
    await expect(notify("a", "b")).resolves.toBeUndefined()
  })
})

describe("notifier in a browser", () => {
  it("uses the Web Notification API only when granted", async () => {
    await notify("TDoTask", "x")
    expect(WebNotification).not.toHaveBeenCalled()
    ;(Notification as any).permission = "granted"
    await notify("TDoTask", "x", "tag1")
    expect(WebNotification).toHaveBeenCalledWith("TDoTask", { body: "x", silent: true, tag: "tag1" })
    expect(plugin.sendNotification).not.toHaveBeenCalled()
  })
})

describe("native notification wiring", () => {
  itDesktop("plugin registered in Rust, permitted in capabilities, Rust/JS versions aligned", () => {
    expect(read("src-tauri/src/main.rs")).toContain("tauri_plugin_notification::init()")
    expect(JSON.parse(read("src-tauri/capabilities/default.json")).permissions).toContain("notification:default")
    const pkg = JSON.parse(read("package.json"))
    const lock = read("src-tauri/Cargo.lock")
    const crate = (name: string) => new RegExp(String.raw`name = "${name}"\r?\nversion = "(\d+\.\d+)`).exec(lock)![1]
    const npmMinor = (spec: string) => /(\d+\.\d+)/.exec(spec)![1]
    // `tauri build` refuses mismatched major.minor between the Rust crates and the npm packages.
    expect(npmMinor(pkg.dependencies["@tauri-apps/api"])).toBe(crate("tauri"))
    expect(npmMinor(pkg.dependencies["@tauri-apps/plugin-notification"])).toBe(crate("tauri-plugin-notification"))
  })
})
