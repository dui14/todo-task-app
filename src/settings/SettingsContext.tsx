import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import * as repo from "../data/repository"
import { DEFAULT_SETTINGS, normalizeSettings, type AppSettings } from "./types"

interface SettingsValue {
  settings: AppSettings
  /** Shallow patch; pass a full `notifications` object when changing it. */
  update: (patch: Partial<AppSettings>) => void
  ready: boolean
}

const SettingsContext = createContext<SettingsValue>({ settings: DEFAULT_SETTINGS, update: () => {}, ready: false })

export function SettingsProvider({ children, initial }: { children: ReactNode; initial?: AppSettings }) {
  const [settings, setSettings] = useState<AppSettings>(initial ?? DEFAULT_SETTINGS)
  const [ready, setReady] = useState(!!initial)
  const touched = useRef(false)

  useEffect(() => {
    if (initial) return
    repo
      .getSettings()
      .then(raw => {
        if (!touched.current) setSettings(normalizeSettings(raw))
      })
      .catch(err => console.error("Failed to load settings:", err))
      .finally(() => setReady(true))
  }, [initial])

  const update = useCallback((patch: Partial<AppSettings>) => {
    touched.current = true
    setSettings(prev => {
      const next = normalizeSettings({ ...prev, ...patch })
      repo.saveSettings(next).catch(err => console.error("saveSettings failed:", err))
      return next
    })
  }, [])

  return <SettingsContext.Provider value={{ settings, update, ready }}>{children}</SettingsContext.Provider>
}

export function useSettings(): SettingsValue {
  return useContext(SettingsContext)
}
