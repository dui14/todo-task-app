import { useEffect, useRef, useState } from "react"
import { useT } from "../../i18n"
import { useSettings } from "../../settings/SettingsContext"
import { isDesktop, isLiveWeb } from "../../data/repository"
import { desktopStatus, liveStart, liveStop, needsBrowserChoice, type Browser } from "./api"
import "./desktop.css"

const hostOf = (url: string) => url.replace(/^https?:\/\//, "").replace(/\/.*$/, "")

/**
 * Daily-view switch for the Live web server. Off: one click starts it and opens the browser.
 * On: click the pill to open it again, "Stop" shuts it down. In the browser it is a status badge.
 */
export default function LiveControl() {
  if (isLiveWeb()) return <LiveWebBadge />
  if (!isDesktop()) return null
  return <LiveSwitch />
}

function LiveWebBadge() {
  const { t } = useT()
  return (
    <span className="live-badge" data-testid="live-web-badge">
      <span className="live-dot is-on" aria-hidden="true" />
      {t("live.webBadge")}
    </span>
  )
}

function LiveSwitch() {
  const { t } = useT()
  const { settings, update } = useSettings()
  const [running, setRunning] = useState(false)
  const [url, setUrl] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [choices, setChoices] = useState<Browser[] | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    desktopStatus()
      .then(s => {
        setRunning(s.live)
        setUrl(s.liveUrl)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!choices) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setChoices(null)
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setChoices(null)
    }
    document.addEventListener("keydown", onKey)
    document.addEventListener("mousedown", onDown)
    wrapRef.current?.querySelector<HTMLButtonElement>(".live-pick-item")?.focus()
    return () => {
      document.removeEventListener("keydown", onKey)
      document.removeEventListener("mousedown", onDown)
    }
  }, [choices])

  const start = async (browser: string) => {
    setBusy(true)
    setError(null)
    try {
      setUrl(await liveStart(browser, true))
      setRunning(true)
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }

  const onLive = async () => {
    if (busy) return
    try {
      const status = await desktopStatus()
      if (needsBrowserChoice(status, settings.liveBrowser)) {
        setChoices(status.browsers.installed)
        return
      }
    } catch {
      /* fall through: the OS will pick */
    }
    await start(settings.liveBrowser)
  }

  const pick = (b: Browser) => {
    setChoices(null)
    update({ liveBrowser: b.id })
    start(b.id)
  }

  const onStop = async () => {
    setBusy(true)
    try {
      await liveStop()
      setRunning(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="live-control" ref={wrapRef}>
      <div className={`live-group${running ? " is-on" : ""}`}>
        <button
          type="button"
          className="live-btn"
          data-testid="live-toggle"
          aria-pressed={running}
          title={running ? t("live.open", { url }) : t("live.startHint")}
          disabled={busy}
          onClick={onLive}
        >
          <span className={`live-dot${running ? " is-on" : ""}`} aria-hidden="true" />
          <span>{busy && !running ? t("live.starting") : t("live.start")}</span>
          {running && url && <span className="live-host">{hostOf(url)}</span>}
        </button>
        {running && (
          <button type="button" className="live-stop" data-testid="live-stop" title={t("live.stopHint")} disabled={busy} onClick={onStop}>
            {t("live.stop")}
          </button>
        )}
      </div>
      {error && <span className="live-error" role="alert">{t("live.error", { error })}</span>}
      {choices && (
        <div className="live-pick" role="dialog" aria-label={t("live.pick.title")} data-testid="live-picker">
          <div className="live-pick-title">{t("live.pick.title")}</div>
          <p className="live-pick-hint">{t("live.pick.hint")}</p>
          <div className="live-pick-list">
            {choices.map(b => (
              <button key={b.id} type="button" className="live-pick-item" onClick={() => pick(b)}>
                {b.name}
              </button>
            ))}
          </div>
          <button type="button" className="live-pick-cancel" onClick={() => setChoices(null)}>
            {t("live.pick.cancel")}
          </button>
        </div>
      )}
    </div>
  )
}
