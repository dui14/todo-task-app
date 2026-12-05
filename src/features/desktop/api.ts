import { isDesktop } from "../../data/repository"

// Desktop-only IPC (never reachable from the Live web page).

export interface Browser {
  id: string
  name: string
  exe: string
}

export interface DesktopStatus {
  autostart: boolean
  live: boolean
  liveUrl: string
  browsers: { defaultId: string | null; installed: Browser[] }
}

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core")
  return invoke<T>(cmd, args)
}

export const desktopStatus = () => invoke<DesktopStatus>("desktop_status")
export const setAutostart = (enabled: boolean) => invoke<boolean>("set_autostart", { enabled })
export const liveStart = (browser: string, open = true) => invoke<string>("live_start", { browser, open })
export const liveStop = () => invoke<void>("live_stop")

export { isDesktop }

/** Display name for the browser Live opens: the chosen one, else the OS default, else null. */
export function liveBrowserName(status: DesktopStatus | null, chosen: string): string | null {
  if (!status) return null
  const { installed, defaultId } = status.browsers
  const id = chosen || defaultId
  return installed.find(b => b.id === id)?.name ?? null
}

/** Ask the user only when nothing is chosen, the OS has no default and there is something to pick. */
export function needsBrowserChoice(status: DesktopStatus, chosen: string): boolean {
  const { installed, defaultId } = status.browsers
  if (chosen && installed.some(b => b.id === chosen)) return false
  return !defaultId && installed.length > 0
}
