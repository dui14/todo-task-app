import { describe, expect, it } from "vitest"
import { toDateStr } from "../../src/dateUtils"

describe("toDateStr", () => {
  it("formats local calendar date as YYYY-MM-DD", () => {
    expect(toDateStr(new Date(2026, 0, 5))).toBe("2026-01-05")
    expect(toDateStr(new Date(2024, 1, 29))).toBe("2024-02-29")
  })

  it("uses local time, not UTC, around midnight", () => {
    expect(toDateStr(new Date(2026, 11, 4, 0, 30))).toBe("2026-12-04")
    expect(toDateStr(new Date(2026, 11, 4, 23, 59))).toBe("2026-12-04")
  })
})

import { timeSlotMinutes } from "../../src/dateUtils"

describe("timeSlotMinutes", () => {
  it("orders 12-hour slots chronologically", () => {
    const slots = ["1:00 PM", "10:30 AM", "12:00 AM", "12:15 PM", "9:00 AM"]
    expect([...slots].sort((a, b) => timeSlotMinutes(a) - timeSlotMinutes(b))).toEqual(["12:00 AM", "9:00 AM", "10:30 AM", "12:15 PM", "1:00 PM"])
  })

  it("puts unparseable slots last", () => {
    expect(timeSlotMinutes("")).toBeGreaterThan(timeSlotMinutes("11:59 PM"))
  })
})

import { formatDMY, formatRange, formatTimeSlot, parseDateStr } from "../../src/dateUtils"

describe("range and time formatting", () => {
  it("formats dd/mm/yy ranges", () => {
    expect(formatDMY(new Date(2026, 11, 4))).toBe("04/12/26")
    expect(formatRange(new Date(2026, 10, 30), new Date(2026, 11, 6))).toBe("30/11/26 - 06/12/26")
  })

  it("parses YYYY-MM-DD as a local date", () => {
    const d = parseDateStr("2027-01-31")
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2027, 0, 31, 0])
  })

  it("shows 24h time without changing the stored 12h slot", () => {
    expect(formatTimeSlot("1:05 PM", "24h")).toBe("13:05")
    expect(formatTimeSlot("12:00 AM", "24h")).toBe("00:00")
    expect(formatTimeSlot("12:30 PM", "24h")).toBe("12:30")
    expect(formatTimeSlot("9:00 AM", "12h")).toBe("9:00 AM")
    expect(formatTimeSlot("soon", "24h")).toBe("soon")
  })
})
