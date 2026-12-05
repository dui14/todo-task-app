import type { Season } from "../../settings/types"

export type ActiveSeason = "spring" | "summer" | "autumn" | "winter"
export type ParticleKind = "petal" | "blossom" | "glint" | "mote" | "leaf" | "flake" | "dot" | "sun"

export function resolveSeason(setting: Season): ActiveSeason | null {
  return setting === "off" ? null : setting
}

/** Northern-hemisphere meteorological season of a date (used to migrate the removed "auto" choice). */
export function seasonForDate(date: Date): ActiveSeason {
  const m = date.getMonth() // 0 = Jan
  if (m >= 2 && m <= 4) return "spring"
  if (m >= 5 && m <= 7) return "summer"
  if (m >= 8 && m <= 10) return "autumn"
  return "winter"
}

export interface Particle {
  id: number
  kind: ParticleKind
  variant: number
  /** left position, percent of viewport width */
  x: number
  /** px */
  size: number
  /** seconds, negative so the screen is populated on load */
  delay: number
  duration: number
  opacity: number
  /** horizontal travel over the whole fall/rise, px */
  dx: number
  /** sway amplitude, px */
  sway: number
  /** inner animation duration, seconds */
  spin: number
}

export const PARTICLE_COUNT: Record<ActiveSeason, number> = { spring: 22, summer: 18, autumn: 16, winter: 24 }
export const MAX_PARTICLES = 24

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const SEEDS: Record<ActiveSeason, number> = { spring: 1103, summer: 2207, autumn: 3319, winter: 4421 }

/** Deterministic layout: same season always yields the same particles. */
export function buildParticles(season: ActiveSeason): Particle[] {
  const rnd = mulberry32(SEEDS[season])
  const range = (a: number, b: number) => a + rnd() * (b - a)
  const count = Math.min(PARTICLE_COUNT[season], MAX_PARTICLES)
  const out: Particle[] = []
  for (let i = 0; i < count; i++) {
    const x = range(0, 100)
    const size01 = rnd()
    let kind: ParticleKind
    let variant = 0
    let size: number
    let duration: number
    let opacity: number
    let dx: number
    let sway: number
    let spin: number
    switch (season) {
      case "spring":
        // Sakura: mostly loose notched petals, every fourth a whole five-petal blossom.
        kind = i % 4 === 3 ? "blossom" : "petal"
        variant = i % 2
        size = kind === "blossom" ? 15 + size01 * 7 : 10 + size01 * 8
        duration = range(11, 19)
        opacity = range(0.5, 0.8)
        dx = range(-120, 160)
        sway = range(14, 30)
        spin = range(5, 9)
        break
      case "summer":
        kind = i % 3 === 0 ? "glint" : "mote"
        variant = i % 2
        size = 8 + size01 * 8
        duration = range(12, 20)
        opacity = range(0.4, 0.8)
        dx = range(-60, 60)
        sway = range(6, 16)
        spin = range(2.5, 5)
        break
      case "autumn":
        kind = "leaf"
        variant = i % 3
        size = 14 + size01 * 8
        duration = range(10, 18)
        opacity = range(0.5, 0.8)
        dx = range(-80, 140)
        sway = range(20, 40)
        spin = range(3, 6)
        break
      default:
        kind = i % 3 === 2 ? "dot" : "flake"
        size = kind === "dot" ? 8 + size01 * 6 : 10 + size01 * 12
        // parallax: larger = nearer = faster and more opaque
        duration = 20 - size01 * 12 + range(-1, 1)
        opacity = 0.35 + size01 * 0.4
        dx = range(-60, 60)
        sway = range(8, 22)
        spin = range(8, 16)
    }
    out.push({
      id: i,
      kind,
      variant,
      x: Math.round(x * 10) / 10,
      size: Math.round(size * 10) / 10,
      delay: -Math.round(rnd() * duration * 100) / 100,
      duration: Math.round(duration * 100) / 100,
      opacity: Math.round(opacity * 100) / 100,
      dx: Math.round(dx),
      sway: Math.round(sway),
      spin: Math.round(spin * 100) / 100,
    })
  }
  return out
}
