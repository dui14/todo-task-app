// toISOString() converts to UTC, which shifts the day for any non-UTC timezone.
// Task dates are calendar days in the user's local zone, so format from local parts.
export function timeSlotMinutes(slot: string): number {
  const match = slot.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i)
  if (!match) return Number.MAX_SAFE_INTEGER
  let hour = Number(match[1]) % 12
  if (match[3].toUpperCase() === "PM") hour += 12
  return hour * 60 + Number(match[2])
}

export function toDateStr(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

export function parseDateStr(s: string): Date {
  const [y, m, d] = s.split("-").map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

const pad2 = (n: number) => String(n).padStart(2, "0")

export function formatDMY(d: Date): string {
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${pad2(d.getFullYear() % 100)}`
}

export function formatRange(start: Date, end: Date): string {
  return `${formatDMY(start)} - ${formatDMY(end)}`
}

export function formatTimeSlot(slot: string, format: "12h" | "24h"): string {
  if (format === "12h") return slot
  const minutes = timeSlotMinutes(slot)
  if (minutes === Number.MAX_SAFE_INTEGER) return slot
  return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`
}
