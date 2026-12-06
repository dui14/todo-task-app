import { describe, expect, it } from "vitest"
import type { Task } from "../../../src/App"
import { toDateStr } from "../../../src/dateUtils"
import { dueAlerts } from "../../../src/features/notifications/dueAlerts"
import type { NotificationPrefs } from "../../../src/settings/types"

const now = (h: number, m: number, s = 0) => new Date(2026, 11, 4, h, m, s)
const task = (over: Partial<Task> = {}): Task => ({
  id: "a", timeSlot: "10:00 AM", description: "Task", priority: "High", status: "Not Started",
  duration: "", notes: "", completed: false, date: toDateStr(now(9, 0)), ...over,
})
const prefs = (over: Partial<NotificationPrefs> = {}): NotificationPrefs => ({ enabled: true, beforeEnabled: true, beforeMinutes: 10, atStart: true, ...over })
const none = new Set<string>()
const kinds = (r: ReturnType<typeof dueAlerts>) => r.map(a => a.kind)

describe("dueAlerts", () => {
  it("fires before at the lead time, not one minute earlier", () => {
    expect(kinds(dueAlerts([task()], now(9, 50), prefs(), none))).toEqual(["before"])
    expect(dueAlerts([task()], now(9, 49), prefs(), none)).toEqual([])
  })
  it("does not fire again once the key is in sent", () => {
    const [a] = dueAlerts([task()], now(9, 50), prefs(), none)
    expect(a.key).toBe(`a@${task().date} 10:00 AM#before`)
    expect(dueAlerts([task()], now(9, 50), prefs(), new Set([a.key]))).toEqual([])
  })
  it("fires start at 0 and -4, not at -5 or +1 (before window excluded when lead window is past)", () => {
    expect(kinds(dueAlerts([task()], now(10, 0), prefs(), none))).toEqual(["start"])
    expect(kinds(dueAlerts([task()], now(10, 4), prefs(), none))).toEqual(["start"])
    expect(dueAlerts([task()], now(10, 5), prefs(), none)).toEqual([])
    expect(dueAlerts([task()], now(9, 59), prefs({ beforeEnabled: false }), none)).toEqual([])
  })
  it("skips completed, deferred, flagged completed and other days", () => {
    const t = now(9, 50)
    expect(dueAlerts([task({ status: "Completed" })], t, prefs(), none)).toEqual([])
    expect(dueAlerts([task({ status: "Deferred" })], t, prefs(), none)).toEqual([])
    expect(dueAlerts([task({ completed: true })], t, prefs(), none)).toEqual([])
    expect(dueAlerts([task({ date: "2026-12-05" })], t, prefs(), none)).toEqual([])
  })
  it("respects master, before and atStart flags", () => {
    expect(dueAlerts([task()], now(9, 50), prefs({ enabled: false }), none)).toEqual([])
    expect(dueAlerts([task()], now(9, 50), prefs({ beforeEnabled: false }), none)).toEqual([])
    expect(dueAlerts([task()], now(10, 0), prefs({ atStart: false }), none)).toEqual([])
  })
  it("supports a 1 minute lead", () => {
    expect(kinds(dueAlerts([task()], now(9, 59), prefs({ beforeMinutes: 1 }), none))).toEqual(["before"])
    expect(dueAlerts([task()], now(9, 58), prefs({ beforeMinutes: 1 }), none)).toEqual([])
  })
  it("changing the lead after a before was sent does not re-fire it, start still fires once", () => {
    const sent = new Set<string>()
    for (const a of dueAlerts([task()], now(9, 45), prefs({ beforeMinutes: 15 }), sent)) sent.add(a.key)
    expect(sent.size).toBe(1)
    expect(dueAlerts([task()], now(9, 50), prefs({ beforeMinutes: 10 }), sent)).toEqual([])
    const start = dueAlerts([task()], now(10, 0), prefs({ beforeMinutes: 10 }), sent)
    expect(kinds(start)).toEqual(["start"])
    start.forEach(a => sent.add(a.key))
    expect(dueAlerts([task()], now(10, 1), prefs({ beforeMinutes: 10 }), sent)).toEqual([])
  })
  it("rescheduling re-arms the alert", () => {
    const sent = new Set(dueAlerts([task()], now(9, 50), prefs(), none).map(a => a.key))
    expect(kinds(dueAlerts([task({ timeSlot: "10:05 AM" })], now(9, 55), prefs(), sent))).toEqual(["before"])
  })
})
