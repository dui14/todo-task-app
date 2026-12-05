import { useEffect, useRef } from "react"
import type { Task } from "../../App"
import { formatTimeSlot } from "../../dateUtils"
import { useT, type TFunction } from "../../i18n"
import { useSettings } from "../../settings/SettingsContext"
import type { TimeFormat } from "../../settings/types"
import { dueAlerts, type DueAlert } from "./dueAlerts"
import { notify, requestPermission, webPermission, type Perm } from "./notifier"
import { isDesktop } from "../../data/repository"

export function notificationBody(a: Pick<DueAlert, "kind" | "task" | "minutesLeft">, t: TFunction, timeFormat: TimeFormat): string {
  const { task } = a
  const name = task.description || t("common.untitled")
  const head = a.kind === "before" ? t("notif.body.before", { minutes: Math.max(a.minutesLeft, 1), task: name }) : t("notif.body.start", { task: name })
  const parts = [formatTimeSlot(task.timeSlot, timeFormat), t(`priority.${task.priority}`)]
  if (task.duration) parts.push(task.duration)
  if (task.notes) parts.push(task.notes)
  return `${head}\n${parts.join(" · ")}`
}

export function useTaskNotifications(tasks: Task[]) {
  const { settings } = useSettings()
  const { t } = useT()
  const prefs = settings.notifications
  const { timeFormat } = settings
  const sentRef = useRef(new Set<string>())
  const askedRef = useRef(false)
  const { enabled, beforeEnabled, beforeMinutes, atStart } = prefs

  const permRef = useRef<Perm>(isDesktop() ? "default" : webPermission())

  useEffect(() => {
    if (!enabled || askedRef.current) return
    askedRef.current = true
    if (isDesktop()) {
      // Windows/macOS/Linux: the native plugin owns permission; ask once if not granted yet.
      void requestPermission().then(p => { permRef.current = p })
      return
    }
    if (typeof Notification === "undefined") return
    if (Notification.permission === "default") {
      try { void Promise.resolve(Notification.requestPermission()).catch(() => {}) } catch { /* ignore */ }
    }
  }, [enabled])

  useEffect(() => {
    const check = () => {
      const granted = isDesktop() ? permRef.current === "granted" : webPermission() === "granted"
      if (!enabled || !granted) return
      const p = { enabled, beforeEnabled, beforeMinutes, atStart }
      for (const a of dueAlerts(tasks, new Date(), p, sentRef.current)) {
        sentRef.current.add(a.key)
        void notify("TDoTask", notificationBody(a, t, timeFormat), a.key)
      }
    }
    check()
    const id = setInterval(check, 30_000)
    return () => clearInterval(id)
  }, [tasks, enabled, beforeEnabled, beforeMinutes, atStart, t, timeFormat])
}
