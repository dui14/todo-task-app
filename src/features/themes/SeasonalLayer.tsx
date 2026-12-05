import { useEffect, useMemo, useState, type CSSProperties } from "react"
import { useSettings } from "../../settings/SettingsContext"
import { Shape } from "./shapes"
import { buildParticles, resolveSeason } from "./seasons"
import "./themes.css"

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)"

function usePrefersReducedMotion(): boolean {
  const get = () => (typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(REDUCED_QUERY).matches : false)
  const [reduced, setReduced] = useState(get)
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return
    const mql = window.matchMedia(REDUCED_QUERY)
    const onChange = () => setReduced(mql.matches)
    onChange()
    mql.addEventListener?.("change", onChange)
    return () => mql.removeEventListener?.("change", onChange)
  }, [])
  return reduced
}

function usePageHidden(): boolean {
  const [hidden, setHidden] = useState(() => typeof document !== "undefined" && document.hidden)
  useEffect(() => {
    const onChange = () => setHidden(document.hidden)
    document.addEventListener("visibilitychange", onChange)
    return () => document.removeEventListener("visibilitychange", onChange)
  }, [])
  return hidden
}

/** Decorative animated layer rendered once behind the app content. Fully contained in src/features/themes. */
export default function SeasonalLayer() {
  const { settings } = useSettings()
  const reduced = usePrefersReducedMotion()
  const hidden = usePageHidden()
  const season = resolveSeason(settings.season)
  const particles = useMemo(() => (season ? buildParticles(season) : []), [season])

  useEffect(() => {
    const root = document.documentElement
    if (season) root.dataset.season = season
    else delete root.dataset.season
    return () => {
      delete root.dataset.season
    }
  }, [season])

  useEffect(() => {
    const root = document.documentElement
    if (hidden) root.dataset.seasonPaused = ""
    else delete root.dataset.seasonPaused
  }, [hidden])

  if (!season || reduced) return null

  return (
    <div
      className={`seasonal-layer seasonal-${season}${hidden ? " is-paused" : ""}`}
      data-testid="seasonal-layer"
      aria-hidden="true"
    >
      {season === "summer" && <div className="sl-glow" />}
      {particles.map(p => (
        <span
          key={p.id}
          className="sl-particle"
          data-testid="seasonal-particle"
          style={
            {
              "--x": `${p.x}%`,
              "--s": `${p.size}px`,
              "--dur": `${p.duration}s`,
              "--delay": `${p.delay}s`,
              "--o": p.opacity,
              "--dx": `${p.dx}px`,
              "--sway": `${p.sway}px`,
              "--spin": `${p.spin}s`,
            } as CSSProperties
          }
        >
          <span className="sl-inner">
            <Shape kind={p.kind} variant={p.variant} />
          </span>
        </span>
      ))}
    </div>
  )
}
