import { describe, expect, it } from "vitest"
import type { Task } from "../../../src/App"
import { addMonths, copyMonth, copyWeek, monthKey, parseMonthKey, weekStart } from "../../../src/features/calendar/calendarMath"
import { toDateStr } from "../../../src/dateUtils"

const mk = (date: string, over: Partial<Task> = {}): Task => ({
  id: date, timeSlot: "9:00 AM", description: "x", priority: "High", status: "Completed",
  duration: "1h", notes: "n", completed: true, date, ...over,
})
const ids = () => { let i = 0; return () => `new${i++}` }

describe("calendarMath", () => {
  it("weekStart returns Monday for Sunday and Monday", () => {
    expect(toDateStr(weekStart(new Date(2026, 11, 13)))).toBe("2026-12-07")
    expect(toDateStr(weekStart(new Date(2026, 11, 7)))).toBe("2026-12-07")
    expect(toDateStr(weekStart(new Date(2026, 11, 9)))).toBe("2026-12-07")
  })
  it("addMonths crosses years and clamps", () => {
    expect(toDateStr(addMonths(new Date(2026, 11, 15), 1))).toBe("2027-01-15")
    expect(toDateStr(addMonths(new Date(2027, 0, 31), 1))).toBe("2027-02-28")
    expect(toDateStr(addMonths(new Date(2028, 0, 31), 1))).toBe("2028-02-29")
    expect(toDateStr(addMonths(new Date(2027, 0, 15), -1))).toBe("2026-12-15")
  })
  it("monthKey / parseMonthKey", () => {
    expect(monthKey(new Date(2027, 0, 9))).toBe("2027-01")
    expect(parseMonthKey("2027-13")).toBeNull()
    expect(parseMonthKey("abc")).toBeNull()
    expect(parseMonthKey("2027-02")!.getMonth()).toBe(1)
  })
  it("copyWeek aligns weekdays, resets state, new ids", () => {
    const src = [mk("2026-12-07"), mk("2026-12-13"), mk("2026-12-14")]
    const out = copyWeek(src, new Date(2026, 11, 7), new Date(2026, 11, 14), ids())
    expect(out.map(t => t.date)).toEqual(["2026-12-14", "2026-12-20"])
    expect(out.every(t => !t.completed && t.status === "Not Started")).toBe(true)
    expect(out.map(t => t.id)).toEqual(["new0", "new1"])
    expect(out[0].notes).toBe("n")
  })
  it("copyMonth Jan -> Feb 2027 skips 29-31, never reaches March", () => {
    const src = [mk("2027-01-28"), mk("2027-01-29"), mk("2027-01-30"), mk("2027-01-31"), mk("2027-02-03")]
    const r = copyMonth(src, "2027-01", "2027-02", ids())
    expect(r.tasks.map(t => t.date)).toEqual(["2027-02-28"])
    expect(r.skipped).toBe(3)
    expect(r.tasks.every(t => t.date.startsWith("2027-02"))).toBe(true)
  })
})
