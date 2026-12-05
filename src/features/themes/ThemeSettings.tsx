import { useRef, type KeyboardEvent } from "react"
import { useSettings } from "../../settings/SettingsContext"
import { SEASONS, type Season } from "../../settings/types"
import { useT, type MessageKey } from "../../i18n"
import { Shape } from "./shapes"
import { resolveSeason, type ActiveSeason, type ParticleKind } from "./seasons"
import "./themes.css"

const PREVIEW: Record<ActiveSeason, { kinds: [ParticleKind, number][] }> = {
  spring: { kinds: [["petal", 0], ["blossom", 0], ["petal", 1]] },
  summer: { kinds: [["glint", 0], ["sun", 0], ["mote", 0]] },
  autumn: { kinds: [["leaf", 0], ["leaf", 1], ["leaf", 2]] },
  winter: { kinds: [["flake", 0], ["dot", 0], ["flake", 0]] },
}

function Preview({ season }: { season: Season }) {
  const resolved = resolveSeason(season)
  return (
    <div className={`season-preview${resolved ? "" : " season-preview-off"} ${resolved ? `seasonal-${resolved}` : ""}`} aria-hidden="true">
      {resolved ? (
        PREVIEW[resolved].kinds.map(([kind, variant], i) => (
          <span key={i}>
            <Shape kind={kind} variant={variant} />
          </span>
        ))
      ) : (
        <span style={{ width: "auto", height: "auto" }}>⊘</span>
      )}
    </div>
  )
}

export default function ThemeSettings() {
  const { settings, update } = useSettings()
  const { t, locale } = useT()
  const groupRef = useRef<HTMLDivElement>(null)

  const timeExample = (hour12: boolean) =>
    new Date(2000, 0, 1, 14, 30).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", hour12 })

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"]
    if (!keys.includes(e.key)) return
    e.preventDefault()
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1
    const idx = SEASONS.indexOf(settings.season)
    const next = SEASONS[(idx + step + SEASONS.length) % SEASONS.length]
    update({ season: next })
    requestAnimationFrame(() => groupRef.current?.querySelector<HTMLButtonElement>(`[data-testid="season-option-${next}"]`)?.focus())
  }

  const seasonActive = resolveSeason(settings.season) !== null

  return (
    <>
      <div className="settings-row" aria-disabled={seasonActive}>
        <div className="settings-row-text">
          <span className="settings-row-label">{t("appearance.mode")}</span>
          <span className="settings-row-hint">{seasonActive ? t("appearance.mode.seasonHint") : t("appearance.mode.hint")}</span>
        </div>
        <div className="settings-row-control">
          <div className="settings-seg" role="group" aria-label={t("appearance.mode")}>
            <button type="button" data-testid="appearance-mode-light" disabled={seasonActive} aria-pressed={!seasonActive && settings.colorMode === "light"} onClick={() => update({ colorMode: "light" })}>
              {t("appearance.mode.light")}
            </button>
            <button type="button" data-testid="appearance-mode-dark" disabled={seasonActive} aria-pressed={!seasonActive && settings.colorMode === "dark"} onClick={() => update({ colorMode: "dark" })}>
              {t("appearance.mode.dark")}
            </button>
          </div>
        </div>
      </div>

      <div className="settings-row appearance-season-row">
        <div className="settings-row-text">
          <span className="settings-row-label" id="appearance-season-label">{t("appearance.season")}</span>
          <span className="settings-row-hint">{t("appearance.season.hint")}</span>
        </div>
        <div className="season-grid" role="radiogroup" aria-labelledby="appearance-season-label" ref={groupRef}>
          {SEASONS.map(value => {
            const checked = settings.season === value
            const label = t(`season.${value}` as MessageKey)
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={checked}
                tabIndex={checked ? 0 : -1}
                className="season-option"
                data-testid={`season-option-${value}`}
                onClick={() => update({ season: value })}
                onKeyDown={onKeyDown}
              >
                <Preview season={value} />
                <span className="season-option-label">{label}</span>
                {value !== "off" && <span className="season-option-desc">{t(`season.${value}.desc` as MessageKey)}</span>}
              </button>
            )
          })}
        </div>
      </div>

      <div className="settings-row">
        <div className="settings-row-text">
          <span className="settings-row-label">{t("appearance.timeFormat")}</span>
          <span className="settings-row-hint">
            {t("appearance.timeFormat.hint", { example: timeExample(settings.timeFormat === "12h") })}
          </span>
        </div>
        <div className="settings-row-control">
          <div className="settings-seg" role="group" aria-label={t("appearance.timeFormat")}>
            <button type="button" data-testid="appearance-time-12h" aria-pressed={settings.timeFormat === "12h"} onClick={() => update({ timeFormat: "12h" })}>
              {t("appearance.timeFormat.12h")}
            </button>
            <button type="button" data-testid="appearance-time-24h" aria-pressed={settings.timeFormat === "24h"} onClick={() => update({ timeFormat: "24h" })}>
              {t("appearance.timeFormat.24h")}
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
