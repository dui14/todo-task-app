// Display caps only: data is never limited. When a list is longer than its cap, the cap's
// items are shown and the next slot is a "More (+N)" button that opens the full list.

/** Rows in the task tables (Daily, "All tasks this week", "All tasks in <month>"): 14, the 15th slot is "More". */
export const TASKS_VISIBLE = 14
/** Important dates and top priorities on Daily: 4 rows, the 5th slot is "More". */
export const SHORT_LIST_VISIBLE = 4
/** Tasks per day column (Week) and day cell (Month) in the calendar grids. */
export const CALENDAR_VISIBLE = 3

export function capList<T>(items: T[], limit: number): { shown: T[]; hidden: number } {
  if (items.length <= limit) return { shown: items, hidden: 0 }
  return { shown: items.slice(0, limit), hidden: items.length - limit }
}
