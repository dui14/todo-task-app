import { afterEach, describe, expect, it, vi } from "vitest"
import { LIVE_API_HEADER, isLiveOrigin, liveCall } from "../../src/data/repository"
import { liveBrowserName, needsBrowserChoice, type DesktopStatus } from "../../src/features/desktop/api"
import { DEFAULT_SETTINGS, normalizeSettings } from "../../src/settings/types"
import { itDesktop, read } from "./helpers"

afterEach(() => vi.unstubAllGlobals())

describe("Live web origin", () => {
  it.each([
    [{ hostname: "localhost", port: "8444" }, true],
    [{ hostname: "127.0.0.1", port: "8444" }, true],
    [{ hostname: "localhost", port: "8443" }, false],
    [{ hostname: "tdotask.vercel.app", port: "" }, false],
    [{ hostname: "evil.example", port: "8444" }, false],
  ])("%o -> %s", (loc, expected) => expect(isLiveOrigin(loc)).toBe(expected))

  itDesktop("Rust and TS agree on the port and API header", () => {
    const web = read("src-tauri/src/web.rs")
    expect(web).toContain("pub const LIVE_PORT: u16 = 8444;")
    expect(web).toContain(`pub const API_HEADER: &str = "${LIVE_API_HEADER}";`)
  })
})

describe("liveCall", () => {
  it("POSTs JSON args with the API header and unwraps ok", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: { tasks: [] } }), { status: 200 }))
    vi.stubGlobal("fetch", fetch)
    expect(await liveCall("get_all_data")).toEqual({ tasks: [] })
    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe("/api/get_all_data")
    expect(init.method).toBe("POST")
    expect(init.headers[LIVE_API_HEADER]).toBe("1")
    expect(JSON.parse(init.body)).toEqual({})
  })

  it("throws the server error message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "bad arguments" }), { status: 400 })))
    await expect(liveCall("add_task", { task: {} })).rejects.toThrow("bad arguments")
  })

  it("explains when the app is gone", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("nope", { status: 502 })))
    await expect(liveCall("get_all_data")).rejects.toThrow(/not reachable/)
  })
})

const status = (defaultId: string | null, ids: string[]): DesktopStatus => ({
  autostart: false,
  live: false,
  liveUrl: "http://localhost:8444/daily",
  browsers: { defaultId, installed: ids.map(id => ({ id, name: id + " Browser", exe: `C:\${id}.exe` })) },
})

describe("browser choice for Live", () => {
  it("uses the OS default without asking", () => {
    expect(needsBrowserChoice(status("Google Chrome", ["Google Chrome", "Microsoft Edge"]), "")).toBe(false)
    expect(liveBrowserName(status("Google Chrome", ["Google Chrome"]), "")).toBe("Google Chrome Browser")
  })
  it("asks when the OS has no default and nothing was chosen", () => {
    expect(needsBrowserChoice(status(null, ["Brave", "Microsoft Edge"]), "")).toBe(true)
  })
  it("does not ask again once a still-installed browser was chosen", () => {
    expect(needsBrowserChoice(status(null, ["Brave"]), "Brave")).toBe(false)
    expect(needsBrowserChoice(status(null, ["Brave"]), "Uninstalled")).toBe(true)
  })
  it("lets the OS decide when no browser is registered", () => {
    expect(needsBrowserChoice(status(null, []), "")).toBe(false)
  })
})

describe("desktop settings", () => {
  it("background mode and startup are off by default", () => {
    expect(DEFAULT_SETTINGS.runInBackground).toBe(false)
    expect(DEFAULT_SETTINGS.liveBrowser).toBe("")
    expect(normalizeSettings({ runInBackground: "yes", liveBrowser: 3 })).toMatchObject({ runInBackground: false, liveBrowser: "" })
    expect(normalizeSettings({ runInBackground: true, liveBrowser: "Brave" })).toMatchObject({ runInBackground: true, liveBrowser: "Brave" })
  })
  itDesktop("the window starts hidden so an autostart can stay in the tray", () => {
    const conf = JSON.parse(read("src-tauri/tauri.conf.json"))
    expect(conf.app.windows[0].visible).toBe(false)
    expect(read("src-tauri/src/main.rs")).toContain("show_main_window(app.handle())")
  })
})
