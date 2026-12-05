import { useEffect, useState } from "react"
import { useT, type MessageKey } from "../../i18n"
import { useSettings } from "../../settings/SettingsContext"
import { BEFORE_MINUTES_MAX, BEFORE_MINUTES_MIN, type NotificationPrefs } from "../../settings/types"
import "./notifications.css"
import { getPermission, notify, requestPermission, webPermission, type Perm } from "./notifier"
import { isDesktop } from "../../data/repository"

const PRESETS = [5, 10, 15, 30, 60] as const
const PERM_LABEL: Record<Perm, MessageKey> = {
  granted: "notif.perm.granted",
  denied: "notif.perm.denied",
  default: "notif.perm.default",
  unsupported: "notif.perm.unsupported",
}

export default function NotificationSettings() {
  const { settings, update } = useSettings()
  const { t } = useT()
  const prefs = settings.notifications
  const [perm, setPerm] = useState<Perm>(() => (isDesktop() ? "default" : webPermission()))
  const [custom, setCustom] = useState(String(prefs.beforeMinutes))

  useEffect(() => setCustom(String(prefs.beforeMinutes)), [prefs.beforeMinutes])
  useEffect(() => {
    if (isDesktop()) void getPermission().then(setPerm)
  }, [])

  const patch = (p: Partial<NotificationPrefs>) => update({ notifications: { ...prefs, ...p } })
  const off = !prefs.enabled
  const beforeOff = off || !prefs.beforeEnabled

  const commitCustom = () => {
    const n = Number(custom)
    if (custom.trim() === "" || !Number.isFinite(n)) { setCustom(String(prefs.beforeMinutes)); return }
    const clamped = Math.min(BEFORE_MINUTES_MAX, Math.max(BEFORE_MINUTES_MIN, Math.round(n)))
    setCustom(String(clamped))
    if (clamped !== prefs.beforeMinutes) patch({ beforeMinutes: clamped })
  }

  const allow = async () => setPerm(await requestPermission())

  const sendTest = () => void notify("TDoTask", t("notif.test.body"), "tdotask-test")

  const sw = (id: string, checked: boolean, onChange: (v: boolean) => void, disabled = false) => (
    <label className="settings-switch">
      <input id={id} data-testid={id} type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} />
      <span aria-hidden="true" />
    </label>
  )

  return (
    <div>
      <div className="settings-row">
        <div className="settings-row-text">
          <label className="settings-row-label" htmlFor="notif-enabled">{t("notif.enabled.label")}</label>
          <span className="settings-row-hint">{t("notif.enabled.hint")}</span>
        </div>
        <div className="settings-row-control">{sw("notif-enabled", prefs.enabled, v => patch({ enabled: v }))}</div>
      </div>

      <div className="settings-row notif-sub" aria-disabled={off}>
        <div className="settings-row-text">
          <label className="settings-row-label" htmlFor="notif-before-enabled">{t("notif.before.label")}</label>
          <span className="settings-row-hint">{t("notif.before.hint", { minutes: prefs.beforeMinutes })}</span>
        </div>
        <div className="settings-row-control">
          {sw("notif-before-enabled", prefs.beforeEnabled, v => patch({ beforeEnabled: v }), off)}
          <div className="settings-seg notif-presets" role="group" aria-label={t("notif.before.label")}>
            {PRESETS.map(n => (
              <button key={n} type="button" data-testid={`notif-preset-${n}`} aria-pressed={prefs.beforeMinutes === n} disabled={beforeOff} onClick={() => patch({ beforeMinutes: n })}>
                {t("notif.minutesShort", { minutes: n })}
              </button>
            ))}
          </div>
          <label className="notif-custom">
            {t("notif.custom")}
            <input
              className="settings-input"
              data-testid="notif-custom-minutes"
              type="number"
              inputMode="numeric"
              min={BEFORE_MINUTES_MIN}
              max={BEFORE_MINUTES_MAX}
              value={custom}
              disabled={beforeOff}
              onChange={e => setCustom(e.target.value)}
              onBlur={commitCustom}
              onKeyDown={e => { if (e.key === "Enter") commitCustom() }}
            />
          </label>
        </div>
      </div>

      <div className="settings-row notif-sub" aria-disabled={off}>
        <div className="settings-row-text">
          <label className="settings-row-label" htmlFor="notif-at-start">{t("notif.atStart.label")}</label>
          <span className="settings-row-hint">{t("notif.atStart.hint")}</span>
        </div>
        <div className="settings-row-control">{sw("notif-at-start", prefs.atStart, v => patch({ atStart: v }), off)}</div>
      </div>

      <div className="settings-row">
        <div className="settings-row-text">
          <span className="settings-row-label">{t("notif.perm.label")}</span>
          <span className="settings-row-hint">{perm === "denied" ? t("notif.perm.deniedHint") : t("notif.openOnly")}</span>
        </div>
        <div className="settings-row-control">
          <span data-testid="notif-permission" className={perm === "granted" ? "settings-status-ok" : perm === "denied" ? "settings-status-error" : ""}>{t(PERM_LABEL[perm])}</span>
          {perm === "default" && <button type="button" className="settings-btn settings-btn-primary" data-testid="notif-allow" onClick={allow}>{t("notif.allow")}</button>}
          <button type="button" className="settings-btn" data-testid="notif-test" disabled={perm !== "granted"} onClick={sendTest}>{t("notif.test")}</button>
        </div>
      </div>
    </div>
  )
}
