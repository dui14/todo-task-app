import { seasonForDate } from "../features/themes/seasons"

export const LANGS = ["en", "vi", "zh", "ja"] as const
export type Lang = (typeof LANGS)[number]

export const SEASONS = ["off", "spring", "summer", "autumn", "winter"] as const
export type Season = (typeof SEASONS)[number]

export type ColorMode = "light" | "dark"
export type TimeFormat = "12h" | "24h"

export interface NotificationPrefs {
  enabled: boolean
  beforeEnabled: boolean
  beforeMinutes: number
  atStart: boolean
}

export interface AppSettings {
  language: Lang
  colorMode: ColorMode
  season: Season
  timeFormat: TimeFormat
  notifications: NotificationPrefs
  /** Desktop: closing the window hides it to the tray instead of quitting. Read by Rust on close. */
  runInBackground: boolean
  /** Desktop Live: StartMenuInternet id of the browser to open, "" = the OS default browser. */
  liveBrowser: string
}

export const BEFORE_MINUTES_MIN = 1
export const BEFORE_MINUTES_MAX = 240

export const DEFAULT_SETTINGS: AppSettings = {
  language: "en",
  colorMode: "light",
  season: "off",
  timeFormat: "12h",
  notifications: { enabled: true, beforeEnabled: true, beforeMinutes: 15, atStart: true },
  runInBackground: false,
  liveBrowser: "",
}

const oneOf = <T extends string>(allowed: readonly T[], value: unknown, fallback: T): T =>
  typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback

const bool = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback)

export function clampBeforeMinutes(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(n)) return DEFAULT_SETTINGS.notifications.beforeMinutes
  return Math.min(BEFORE_MINUTES_MAX, Math.max(BEFORE_MINUTES_MIN, Math.round(n)))
}

export function normalizeSettings(raw: unknown): AppSettings {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}
  const n = r.notifications && typeof r.notifications === "object" ? (r.notifications as Record<string, unknown>) : {}
  const d = DEFAULT_SETTINGS
  return {
    language: oneOf(LANGS, r.language, d.language),
    colorMode: oneOf(["light", "dark"] as const, r.colorMode, d.colorMode),
    // "auto" was removed: keep the season it showed at the time instead of switching the theme off.
    season: r.season === "auto" ? seasonForDate(new Date()) : oneOf(SEASONS, r.season, d.season),
    timeFormat: oneOf(["12h", "24h"] as const, r.timeFormat, d.timeFormat),
    notifications: {
      enabled: bool(n.enabled, d.notifications.enabled),
      beforeEnabled: bool(n.beforeEnabled, d.notifications.beforeEnabled),
      beforeMinutes: n.beforeMinutes === undefined ? d.notifications.beforeMinutes : clampBeforeMinutes(n.beforeMinutes),
      atStart: bool(n.atStart, d.notifications.atStart),
    },
    runInBackground: bool(r.runInBackground, d.runInBackground),
    liveBrowser: typeof r.liveBrowser === "string" && r.liveBrowser.length <= 200 ? r.liveBrowser : d.liveBrowser,
  }
}
