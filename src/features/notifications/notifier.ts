import { isDesktop } from "../../data/repository"

// One notification API for every target:
// - Desktop app (Windows toast / macOS Notification Center / Linux): tauri-plugin-notification.
//   WebView2 always denies the Web Notification API, so the app cannot use it.
// - Browser (web build and Live web): the Web Notification API.

export type Perm = NotificationPermission | "unsupported"

const plugin = () => import("@tauri-apps/plugin-notification")

export function webPermission(): Perm {
  return typeof Notification === "undefined" ? "unsupported" : Notification.permission
}

export async function getPermission(): Promise<Perm> {
  if (!isDesktop()) return webPermission()
  try {
    return (await (await plugin()).isPermissionGranted()) ? "granted" : "default"
  } catch {
    return "unsupported"
  }
}

export async function requestPermission(): Promise<Perm> {
  if (!isDesktop()) {
    if (typeof Notification === "undefined") return "unsupported"
    try {
      await Notification.requestPermission()
    } catch {
      /* ignore */
    }
    return webPermission()
  }
  try {
    const p = await plugin()
    if (await p.isPermissionGranted()) return "granted"
    return await p.requestPermission()
  } catch {
    return "unsupported"
  }
}

/** Shows one notification; never throws. `tag` de-duplicates on the web. */
export async function notify(title: string, body: string, tag?: string): Promise<void> {
  try {
    if (isDesktop()) {
      ;(await plugin()).sendNotification({ title, body })
      return
    }
    if (webPermission() === "granted") new Notification(title, { body, silent: true, tag })
  } catch {
    /* ignore */
  }
}
