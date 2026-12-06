import { describe, expect, it } from "vitest"
import { DEFAULT_SETTINGS, normalizeSettings } from "../../src/settings/types"

describe("normalizeSettings", () => {
  it("returns defaults for empty or garbage input", () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(normalizeSettings("x")).toEqual(DEFAULT_SETTINGS)
    expect(DEFAULT_SETTINGS.language).toBe("en")
    expect(DEFAULT_SETTINGS.notifications).toEqual({ enabled: true, beforeEnabled: true, beforeMinutes: 15, atStart: true })
  })

  it("replaces invalid values field by field and keeps valid ones", () => {
    const s = normalizeSettings({ language: "fr", colorMode: "dark", season: "monsoon", timeFormat: "24h", notifications: { enabled: "yes", atStart: false } })
    expect(s.language).toBe("en")
    expect(s.colorMode).toBe("dark")
    expect(s.season).toBe("off")
    expect(s.timeFormat).toBe("24h")
    expect(s.notifications).toEqual({ enabled: true, beforeEnabled: true, beforeMinutes: 15, atStart: false })
  })

  it("clamps the lead time to 1–240 minutes", () => {
    expect(normalizeSettings({ notifications: { beforeMinutes: 0 } }).notifications.beforeMinutes).toBe(1)
    expect(normalizeSettings({ notifications: { beforeMinutes: 999 } }).notifications.beforeMinutes).toBe(240)
    expect(normalizeSettings({ notifications: { beforeMinutes: "10" } }).notifications.beforeMinutes).toBe(10)
    expect(normalizeSettings({ notifications: { beforeMinutes: "abc" } }).notifications.beforeMinutes).toBe(15)
  })
})
