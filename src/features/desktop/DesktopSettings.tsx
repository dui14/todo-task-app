import { useEffect, useState } from "react"
import { useT } from "../../i18n"
import { useSettings } from "../../settings/SettingsContext"
import { desktopStatus, liveBrowserName, setAutostart, type DesktopStatus } from "./api"

/** Desktop-only preferences: launch at sign-in, tray background mode, browser used by Live. */
export default function DesktopSettings() {
  const { t } = useT()
  const { settings, update } = useSettings()
  const [status, setStatus] = useState<DesktopStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    desktopStatus().then(setStatus).catch(e => setError(String(e)))
  }, [])

  const toggleAutostart = async (enabled: boolean) => {
    setBusy(true)
    setError(null)
    try {
      const now = await setAutostart(enabled)
      setStatus(s => (s ? { ...s, autostart: now } : s))
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }

  const defaultName = status ? liveBrowserName(status, "") : null
  const installed = status?.browsers.installed ?? []
  const chosenKnown = !settings.liveBrowser || installed.some(b => b.id === settings.liveBrowser)

  return (
    <div>
      <div className="settings-row">
        <div className="settings-row-text">
          <label className="settings-row-label" htmlFor="desktop-autostart">{t("desktop.autostart.label")}</label>
          <span className="settings-row-hint">{t("desktop.autostart.hint")}</span>
        </div>
        <div className="settings-row-control">
          <label className="settings-switch">
            <input
              id="desktop-autostart"
              data-testid="desktop-autostart"
              type="checkbox"
              role="switch"
              checked={status?.autostart ?? false}
              disabled={!status || busy}
              onChange={e => toggleAutostart(e.target.checked)}
            />
            <span aria-hidden="true" />
          </label>
        </div>
      </div>

      <div className="settings-row">
        <div className="settings-row-text">
          <label className="settings-row-label" htmlFor="desktop-background">{t("desktop.background.label")}</label>
          <span className="settings-row-hint">{t("desktop.background.hint")}</span>
        </div>
        <div className="settings-row-control">
          <label className="settings-switch">
            <input
              id="desktop-background"
              data-testid="desktop-background"
              type="checkbox"
              role="switch"
              checked={settings.runInBackground}
              onChange={e => update({ runInBackground: e.target.checked })}
            />
            <span aria-hidden="true" />
          </label>
        </div>
      </div>

      <div className="settings-row">
        <div className="settings-row-text">
          <label className="settings-row-label" htmlFor="desktop-browser">{t("desktop.browser.label")}</label>
          <span className="settings-row-hint">{t("desktop.browser.hint")}</span>
        </div>
        <div className="settings-row-control">
          <select
            id="desktop-browser"
            data-testid="desktop-browser"
            className="settings-select"
            value={chosenKnown ? settings.liveBrowser : ""}
            disabled={!status}
            onChange={e => update({ liveBrowser: e.target.value })}
          >
            <option value="">{defaultName ? t("desktop.browser.system", { name: defaultName }) : t("desktop.browser.systemUnset")}</option>
            {installed.map(b => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </div>
      </div>
      {error && <p className="settings-note settings-status-error" role="alert">{t("desktop.error", { error })}</p>}
    </div>
  )
}
