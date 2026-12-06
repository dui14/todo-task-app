import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { readFileSync } from "node:fs"
import { SettingsProvider } from "../../../src/settings/SettingsContext"
import { DEFAULT_SETTINGS, SEASONS, normalizeSettings } from "../../../src/settings/types"
import { I18nProvider } from "../../../src/i18n"
import SeasonalLayer from "../../../src/features/themes/SeasonalLayer"
import ThemeSettings from "../../../src/features/themes/ThemeSettings"
import { buildParticles, resolveSeason, seasonForDate, PARTICLE_COUNT } from "../../../src/features/themes/seasons"

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let host: HTMLDivElement | null = null

function stubMatchMedia(reduced: boolean) {
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({
    matches: reduced && q.includes("reduce"),
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  })) as any
}

async function mount(ui: React.ReactNode) {
  host = document.createElement("div")
  document.body.appendChild(host)
  await act(async () => {
    root = createRoot(host!)
    root.render(ui)
  })
  await act(async () => {})
  return host
}

beforeEach(() => {
  localStorage.clear()
  stubMatchMedia(false)
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  localStorage.clear()
})

describe("resolveSeason", () => {
  it("off -> null", () => expect(resolveSeason("off")).toBeNull())
  it.each([
    [new Date(2026, 2, 1), "spring"],
    [new Date(2026, 4, 31), "spring"],
    [new Date(2026, 5, 1), "summer"],
    [new Date(2026, 8, 1), "autumn"],
    [new Date(2026, 10, 30), "autumn"],
    [new Date(2026, 11, 1), "winter"],
    [new Date(2027, 1, 28), "winter"],
  ])("seasonForDate %s -> %s", (d, s) => expect(seasonForDate(d)).toBe(s))
  it("explicit returns itself", () => expect(resolveSeason("autumn")).toBe("autumn"))
  it("the removed auto choice migrates to the current season", () => {
    expect(SEASONS).not.toContain("auto")
    expect(normalizeSettings({ season: "auto" }).season).toBe(seasonForDate(new Date()))
  })
})

describe("buildParticles", () => {
  it("16-24 per season and deterministic", () => {
    for (const s of ["spring", "summer", "autumn", "winter"] as const) {
      const a = buildParticles(s)
      expect(a.length).toBe(PARTICLE_COUNT[s])
      expect(a.length).toBeGreaterThanOrEqual(16)
      expect(a.length).toBeLessThanOrEqual(24)
      expect(buildParticles(s)).toEqual(a)
      expect(a.every(p => p.delay <= 0 && p.size >= 8 && p.size <= 22)).toBe(true)
    }
  })
})

describe("SeasonalLayer", () => {
  it("renders 16-24 particles, aria-hidden, sets data-season", async () => {
    const el = await mount(
      <SettingsProvider initial={{ ...DEFAULT_SETTINGS, season: "winter" }}>
        <SeasonalLayer />
      </SettingsProvider>,
    )
    const layer = el.querySelector('[data-testid="seasonal-layer"]')!
    expect(layer).toBeTruthy()
    expect(layer.getAttribute("aria-hidden")).toBe("true")
    expect(layer.classList.contains("seasonal-layer")).toBe(true)
    const n = layer.querySelectorAll('[data-testid="seasonal-particle"]').length
    expect(n).toBeGreaterThanOrEqual(16)
    expect(n).toBeLessThanOrEqual(24)
    expect(document.documentElement.dataset.season).toBe("winter")
    const css = readFileSync("src/features/themes/themes.css", "utf8")
    expect(css).toMatch(/\.seasonal-layer\s*\{[^}]*pointer-events:\s*none/)
  })

  it("off -> no layer, attribute removed", async () => {
    document.documentElement.dataset.season = "winter"
    const el = await mount(
      <SettingsProvider initial={{ ...DEFAULT_SETTINGS, season: "off" }}>
        <SeasonalLayer />
      </SettingsProvider>,
    )
    expect(el.querySelector('[data-testid="seasonal-layer"]')).toBeNull()
    expect(document.documentElement.dataset.season).toBeUndefined()
  })

  it("reduced motion -> no particles", async () => {
    stubMatchMedia(true)
    const el = await mount(
      <SettingsProvider initial={{ ...DEFAULT_SETTINGS, season: "autumn" }}>
        <SeasonalLayer />
      </SettingsProvider>,
    )
    expect(el.querySelectorAll('[data-testid="seasonal-particle"]').length).toBe(0)
    expect(el.querySelector('[data-testid="seasonal-layer"]')).toBeNull()
  })

  it("removes data-season on unmount", async () => {
    await mount(
      <SettingsProvider initial={{ ...DEFAULT_SETTINGS, season: "spring" }}>
        <SeasonalLayer />
      </SettingsProvider>,
    )
    expect(document.documentElement.dataset.season).toBe("spring")
    act(() => root?.unmount())
    expect(document.documentElement.dataset.season).toBeUndefined()
    root = createRoot(host!)
  })
})

const click = async (el: Element | null) => {
  await act(async () => {
    ;(el as HTMLElement).click()
  })
  await act(async () => {})
}
const stored = () => JSON.parse(localStorage.getItem("tdotask_settings")!)

describe("ThemeSettings", () => {
  const ui = (lang: "en" | "vi" = "en") => (
    <I18nProvider lang={lang}>
      <SettingsProvider>
        <ThemeSettings />
      </SettingsProvider>
    </I18nProvider>
  )

  it("persists season, time format and color mode", async () => {
    const el = await mount(ui())
    expect(el.querySelectorAll('[role="radio"]').length).toBe(5)
    await click(el.querySelector('[data-testid="season-option-autumn"]'))
    expect(stored().season).toBe("autumn")
    expect(el.querySelector('[data-testid="season-option-autumn"]')!.getAttribute("aria-checked")).toBe("true")
    await click(el.querySelector('[data-testid="appearance-time-24h"]'))
    expect(stored().timeFormat).toBe("24h")
    // A season is a standalone palette: light/dark is locked until the season is off.
    expect(el.querySelector<HTMLButtonElement>('[data-testid="appearance-mode-dark"]')!.disabled).toBe(true)
    await click(el.querySelector('[data-testid="season-option-off"]'))
    await click(el.querySelector('[data-testid="appearance-mode-dark"]'))
    expect(stored().colorMode).toBe("dark")
  })

  it("shows Vietnamese labels", async () => {
    const el = await mount(ui("vi"))
    expect(el.textContent).toContain("Chủ đề theo mùa")
    expect(el.querySelector('[data-testid="appearance-mode-dark"]')!.textContent).toBe("Tối")
    expect(el.querySelector('[data-testid="season-option-winter"]')!.textContent).toContain("Đông")
  })
})
