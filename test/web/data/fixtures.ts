import type { AppData, Task } from "../../../src/App"

export const task = (over: Partial<Task> & { id: string }): Task => ({
  timeSlot: "9:00 AM",
  description: "d",
  priority: "Medium",
  status: "Not Started",
  duration: "30m",
  notes: "",
  completed: false,
  date: "2026-12-02",
  ...over,
})

export const sample: AppData = {
  tasks: [
    task({ id: "a", date: "2026-11-30", timeSlot: "10:00 AM", description: "Mon task", priority: "High" }),
    task({ id: "b", date: "2026-12-02", timeSlot: "2:30 PM", description: "Wed pm", completed: true, status: "Completed" }),
    task({ id: "c", date: "2026-12-02", timeSlot: "9:00 AM", description: "Wed am", status: "In Progress", priority: "High" }),
    task({ id: "d", date: "2026-12-06", timeSlot: "12:00 AM", description: "Sun", notes: "n" }),
    task({ id: "e", date: "2026-12-07", description: "Next week" }),
    task({ id: "f", date: "2026-11-15", description: "Nov" }),
  ],
  importantDates: [
    { id: "i1", date: "2026-12-02", description: "Birthday" },
    { id: "i2", date: "2027-01-01", description: "New year" },
  ],
  top3: ["one", "two", "three"],
}

export const labels = {
  timeFormat: "12h" as const,
  title: "TDoTask", date: "Date", time: "Time", task: "Task", priority: "Priority", status: "Status", duration: "Duration", notes: "Notes", done: "Done",
  yes: "Yes", no: "No", total: "Total", completed: "Completed", inProgress: "In progress", highPriority: "High", completion: "Completion",
  priorityName: (p: string) => p, statusName: (s: string) => s,
}
