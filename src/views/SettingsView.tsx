import type { AppData } from "../App"
import { useT, LANGUAGE_NAMES } from "../i18n"
import { useSettings } from "../settings/SettingsContext"
import { LANGS, type Lang } from "../settings/types"
import ThemeSettings from "../features/themes/ThemeSettings"
import NotificationSettings from "../features/notifications/NotificationSettings"
import DataSettings from "../features/data/DataSettings"
import DesktopSettings from "../features/desktop/DesktopSettings"
import { isDesktop } from "../data/repository"
import SeasonScene from "../features/themes/SeasonScene"
import "./settings.css"

interface Props {
  data: AppData
  onImported: () => Promise<void> | void
}

export default function SettingsView({ data, onImported }: Props) {
  const { t } = useT()
  const { settings, update } = useSettings()

  return (
    <div className="settings-layout">
    <div className="settings-page">
      <div className="view-header">
        <div>
          <h1 className="view-title">{t("settings.title")}</h1>
          <p className="view-subtitle">{t("settings.subtitle")}</p>
        </div>
      </div>

      <section className="card settings-section" aria-labelledby="settings-language">
        <h2 id="settings-language" className="card-title settings-section-title">{t("settings.language")}</h2>
        <div className="settings-row">
          <div className="settings-row-text">
            <span className="settings-row-hint">{t("settings.languageHint")}</span>
          </div>
          <select
            className="settings-select"
            data-testid="language-select"
            aria-label={t("settings.language")}
            value={settings.language}
            onChange={e => update({ language: e.target.value as Lang })}
          >
            {LANGS.map(l => (
              <option key={l} value={l}>{LANGUAGE_NAMES[l]}</option>
            ))}
          </select>
        </div>
      </section>

      <section className="card settings-section" aria-labelledby="settings-appearance">
        <h2 id="settings-appearance" className="card-title settings-section-title">{t("settings.appearance")}</h2>
        <ThemeSettings />
      </section>

      <section className="card settings-section" aria-labelledby="settings-notifications">
        <h2 id="settings-notifications" className="card-title settings-section-title">{t("settings.notifications")}</h2>
        <NotificationSettings />
      </section>

      {isDesktop() && (
        <section className="card settings-section" aria-labelledby="settings-desktop">
          <h2 id="settings-desktop" className="card-title settings-section-title">{t("settings.desktop")}</h2>
          <DesktopSettings />
        </section>
      )}

      <section className="card settings-section" aria-labelledby="settings-data">
        <h2 id="settings-data" className="card-title settings-section-title">{t("settings.data")}</h2>
        <DataSettings data={data} onImported={onImported} />
      </section>
    </div>
    <aside className="settings-scene">
      <SeasonScene variant="panel" />
    </aside>
    </div>
  )
}
