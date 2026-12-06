import { describe, expect, it } from "vitest"
import { doneToggle, hasStarted } from "../../../src/features/tasks/status"
import { durationMinutes, formatMinutes, gapAfter, overlapsNext } from "../../../src/features/tasks/schedule"
import { unitMax } from "../../../src/timePicker"
import { shiftAnchor } from "../../../src/features/data/DataSettings"

const now = new Date(2026, 11, 6, 16, 30) // 6 Dec 2026, 4:30 PM

describe("hasStarted", () => {
  it("is false before the time slot today and true after it", () => {
    expect(hasStarted({ date: "2026-12-06", timeSlot: "5:00 PM" }, now)).toBe(false)
    expect(hasStarted({ date: "2026-12-06", timeSlot: "4:30 PM" }, now)).toBe(true)
    expect(hasStarted({ date: "2026-12-06", timeSlot: "9:00 AM" }, now)).toBe(true)
  })
  it("uses the date for other days and for tasks without a time", () => {
    expect(hasStarted({ date: "2026-12-05", timeSlot: "11:00 PM" }, now)).toBe(true)
    expect(hasStarted({ date: "2026-12-07", timeSlot: "1:00 AM" }, now)).toBe(false)
    expect(hasStarted({ date: "2026-12-06", timeSlot: "" }, now)).toBe(false)
  })
})

describe("doneToggle", () => {
  it("ticking always completes", () => {
    expect(doneToggle({ date: "2026-12-07", timeSlot: "9:00 AM", status: "Not Started" }, true, now)).toEqual({ completed: true, status: "Completed" })
  })
  it("unticking a started task goes to In Progress, a future one to Not Started", () => {
    expect(doneToggle({ date: "2026-12-06", timeSlot: "9:00 AM", status: "Completed" }, false, now).status).toBe("In Progress")
    expect(doneToggle({ date: "2026-12-06", timeSlot: "6:00 PM", status: "Completed" }, false, now).status).toBe("Not Started")
  })
})

describe("gapAfter / overlapsNext", () => {
  const tasks = [
    { id: "a", date: "2026-12-06", timeSlot: "4:00 PM", duration: "55m" },
    { id: "b", date: "2026-12-06", timeSlot: "4:45 PM", duration: "" },
    { id: "c", date: "2026-12-07", timeSlot: "4:10 PM", duration: "" },
    { id: "d", date: "2026-12-06", timeSlot: "4:00 PM", duration: "" },
  ]
  it("measures up to the next later task on the same day", () => {
    expect(gapAfter(tasks[0], tasks)).toEqual({ minutes: 45, nextSlot: "4:45 PM" })
  })
  it("runs to midnight for the last task", () => {
    expect(gapAfter(tasks[1], tasks)).toEqual({ minutes: 24 * 60 - (16 * 60 + 45), nextSlot: null })
  })
  it("flags a 55m task before a task 45m later", () => {
    expect(overlapsNext(tasks[0], tasks)).toBe(true)
    expect(overlapsNext({ ...tasks[0], duration: "45m" }, tasks)).toBe(false)
  })
  it("parses and formats durations", () => {
    expect(durationMinutes("2h")).toBe(120)
    expect(durationMinutes("30s")).toBe(0.5)
    expect(durationMinutes("")).toBe(0)
    expect(formatMinutes(45)).toBe("45m")
    expect(formatMinutes(135)).toBe("2h 15m")
  })
})

describe("duration picker limits", () => {
  it("caps each unit by the minutes available", () => {
    expect(unitMax("minutes", 45)).toBe(45)
    expect(unitMax("hours", 45)).toBe(0)
    expect(unitMax("hours", 135)).toBe(2)
    expect(unitMax("minutes", undefined)).toBe(59)
  })
})

describe("export period stepper", () => {
  it("moves by a week or a month", () => {
    expect(shiftAnchor("2026-12-06", "weekly", 1)).toBe("2026-12-13")
    expect(shiftAnchor("2026-12-06", "weekly", -1)).toBe("2026-11-29")
    expect(shiftAnchor("2026-01-31", "monthly", 1)).toBe("2026-02-01")
    expect(shiftAnchor("2026-01-15", "monthly", -1)).toBe("2025-12-01")
  })
})
