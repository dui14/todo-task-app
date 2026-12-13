import type { AppData, Task, ImportantDate } from "../App"
import type { AppSettings } from "../settings/types"
import { toDateStr } from "../dateUtils"
import { WriteQueue } from "./writeQueue"

// Lớp data-access duy nhất của app.
// - Desktop (Tauri): đọc/ghi SQLite qua IPC invoke commands.
// - Web dev (localhost): fallback localStorage để vẫn chạy standalone.

const STORAGE_KEY = "taskmanager_v1"

export function isDesktop(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window
}

function defaultData(): AppData {
  const today = toDateStr(new Date())
  return {
    tasks: [
      { id: "1", timeSlot: "7:00 AM", description: "Morning standup", priority: "High", status: "Not Started", duration: "30m", notes: "", completed: false, date: today },
      { id: "2", timeSlot: "9:00 AM", description: "Review quarterly report", priority: "High", status: "In Progress", duration: "1h", notes: "Check Q2 metrics", completed: false, date: today },
      { id: "3", timeSlot: "11:00 AM", description: "Team sync meeting", priority: "Medium", status: "Not Started", duration: "45m", notes: "", completed: false, date: today },
      { id: "4", timeSlot: "1:00 PM", description: "Have lunch + Rest", priority: "Low", status: "Not Started", duration: "1h", notes: "", completed: false, date: today },
      { id: "5", timeSlot: "2:00 PM", description: "Code review PRs", priority: "Medium", status: "Not Started", duration: "1h 30m", notes: "Priority: auth module", completed: false, date: today },
      { id: "6", timeSlot: "4:00 PM", description: "Write weekly summary", priority: "Low", status: "Not Started", duration: "30m", notes: "", completed: false, date: today },
    ],
    importantDates: [
      { id: "1", date: "2026-07-20", description: "Sprint planning" },
      { id: "2", date: "2026-07-25", description: "Product demo" },
      { id: "3", date: "2026-07-31", description: "Month end review" },
    ],
    top3: ["Review quarterly report", "Code review PRs", "Team sync meeting"],
  }
}

// --- Web (localStorage) helpers ---

function webLoad(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw)
  } catch {}
  const seed = defaultData()
  webSave(seed)
  return seed
}

function webSave(data: AppData) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
}

function webMutate(fn: (d: AppData) => AppData) {
  webSave(fn(webLoad()))
}

// --- Desktop (Tauri invoke) helpers ---

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core")
  return invoke<T>(cmd, args)
}

// --- Live web (served by the desktop app on localhost:8444) ---
// The page talks to the app's SQLite through /api/<command>, so it shows the same data as the
// app and loses nothing when the browser cache is cleared.

export const LIVE_PORT = "8444"
export const LIVE_API_HEADER = "X-TDoTask"

export function isLiveOrigin({ hostname, port }: { hostname: string; port: string }): boolean {
  return port === LIVE_PORT && (hostname === "localhost" || hostname === "127.0.0.1")
}

export function isLiveWeb(): boolean {
  if (typeof window === "undefined" || isDesktop()) return false
  return isLiveOrigin(window.location)
}

export async function liveCall<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const res = await fetch(`/api/${cmd}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", [LIVE_API_HEADER]: "1" },
    body: JSON.stringify(args ?? {}),
  })
  let body: { ok?: T; error?: string; prev?: number; rev?: number } = {}
  try {
    body = await res.json()
  } catch {}
  if (!res.ok) throw new Error(body.error || `TDoTask app is not reachable (HTTP ${res.status})`)
  if (typeof body.prev === "number" && typeof body.rev === "number") noteOwnWrite(body.prev, body.rev)
  return body.ok as T
}

// --- Data revision (Live sync) ---
// The backend bumps a revision on every data write. The page remembers the last one it has
// seen; when its own write moves it by exactly one step nothing else changed, so there is no
// need to download the data again.

let knownRevision: number | null = null

export function getKnownRevision(): number | null {
  return knownRevision
}

export function setKnownRevision(rev: number | null) {
  knownRevision = rev
}

function noteOwnWrite(prev: number, rev: number) {
  if (knownRevision === prev && rev === prev + 1) knownRevision = rev
}

export async function getRevision(): Promise<number> {
  return call<number>("get_revision")
}

/** Desktop window or Live web: both read and write the app's SQLite. */
function hasBackend(): boolean {
  return isDesktop() || isLiveWeb()
}

function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  return isDesktop() ? invoke<T>(cmd, args) : liveCall<T>(cmd, args)
}

// --- Public API ---

export async function getAllData(): Promise<AppData> {
  if (hasBackend()) return call<AppData>("get_all_data")
  return webLoad()
}

// Writes go through one queue: ordered, same-task edits merged, back-to-back adds batched.
const writes = new WriteQueue({
  addTasks: tasks => sendAddTasks(tasks),
  updateTask: (id, patch) => sendUpdateTask(id, patch),
})

/** Pending writes and the time of the last local edit (sync waits while the user is typing). */
export function writeState(): { pending: number; lastEditAt: number } {
  return { pending: writes.pending, lastEditAt: writes.lastEditAt }
}

/** Sends queued writes now; call when the page is hidden or about to close. */
export function flushWrites(): Promise<void> {
  return writes.flush()
}

async function sendAddTasks(tasks: Task[]): Promise<void> {
  if (hasBackend()) {
    if (tasks.length === 1) return call("add_task", { task: tasks[0] })
    return call("add_tasks", { tasks })
  }
  webMutate(d => ({ ...d, tasks: [...d.tasks, ...tasks] }))
}

async function sendUpdateTask(id: string, patch: Partial<Task>): Promise<void> {
  if (hasBackend()) return call("update_task", { id, patch })
  webMutate(d => ({ ...d, tasks: d.tasks.map(t => (t.id === id ? { ...t, ...patch } : t)) }))
}

export function addTask(task: Task): Promise<void> {
  return writes.addTasks([task])
}

/** Many tasks at once (copy week/month): one call, one transaction. */
export function addTasks(tasks: Task[]): Promise<void> {
  return writes.addTasks(tasks)
}

export function updateTask(id: string, patch: Partial<Task>): Promise<void> {
  return writes.updateTask(id, patch)
}

export function deleteTask(id: string): Promise<void> {
  return writes.run(async () => {
    if (hasBackend()) return call("delete_task", { id })
    webMutate(d => ({ ...d, tasks: d.tasks.filter(t => t.id !== id) }))
  })
}

export function setTop3(top3: string[]): Promise<void> {
  return writes.run(async () => {
    if (hasBackend()) return call("set_top3", { top3 })
    webMutate(d => ({ ...d, top3 }))
  })
}

export function setImportantDates(dates: ImportantDate[]): Promise<void> {
  return writes.run(async () => {
    if (hasBackend()) return call("set_important_dates", { dates })
    webMutate(d => ({ ...d, importantDates: dates }))
  })
}

// --- Settings ---

const SETTINGS_KEY = "tdotask_settings"
const LEGACY_THEME_KEY = "theme"

export async function getSettings(): Promise<unknown | null> {
  if (hasBackend()) {
    const raw = await call<string | null>("get_settings")
    return raw ? JSON.parse(raw) : null
  }
  const raw = localStorage.getItem(SETTINGS_KEY)
  if (raw) {
    try {
      return JSON.parse(raw)
    } catch {
      return null
    }
  }
  const legacy = localStorage.getItem(LEGACY_THEME_KEY)
  return legacy === "dark" || legacy === "light" ? { colorMode: legacy } : null
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  if (hasBackend()) return call("set_settings", { json: JSON.stringify(settings) })
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
}

// --- Export / Import ---

/** Open Explorer with `path` selected. Desktop only; web rejects so the UI never shows a link. */
export async function revealInExplorer(path: string): Promise<void> {
  if (!isDesktop()) return Promise.reject(new Error("Reveal in Explorer is only available in the desktop app"))
  return invoke("reveal_in_explorer", { path })
}

export async function saveExportFile(name: string, bytes: Uint8Array, mime: string): Promise<{ path: string | null }> {
  if (isDesktop()) {
    const path = await invoke<string>("save_to_downloads", { fileName: name, bytes: Array.from(bytes) })
    return { path }
  }
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }))
  const a = document.createElement("a")
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return { path: null }
}

export interface ImportPayload {
  mode: "merge" | "replace"
  tasks: Task[]
  importantDates: ImportantDate[]
  top3: string[] | null
}

export function applyImport(current: AppData, p: ImportPayload): AppData {
  if (p.mode === "replace") {
    return { tasks: [...p.tasks], importantDates: [...p.importantDates], top3: p.top3 ?? current.top3 }
  }
  const upsert = <T extends { id: string }>(base: T[], incoming: T[]) => {
    const byId = new Map(base.map(x => [x.id, x]))
    for (const x of incoming) byId.set(x.id, x)
    return [...byId.values()]
  }
  return {
    tasks: upsert(current.tasks, p.tasks),
    importantDates: upsert(current.importantDates, p.importantDates),
    top3: p.top3 ?? current.top3,
  }
}

export function importData(p: ImportPayload): Promise<void> {
  return writes.run(async () => {
    if (hasBackend()) return call("import_data", { payload: p })
    webMutate(d => applyImport(d, p))
  })
}
