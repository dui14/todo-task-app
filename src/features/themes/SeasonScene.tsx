import type { CSSProperties, ReactNode } from "react"
import { useSettings } from "../../settings/SettingsContext"
import { resolveSeason, type ActiveSeason } from "./seasons"

/**
 * Decorative animated landscape: the active season, or with seasons off a day (light) / night (dark) scene.
 * Purely visual: aria-hidden, no pointer events, not selectable or draggable, never touches data.
 * Motion stops with prefers-reduced-motion and while the page is hidden (themes.css).
 */

const PETAL = "M0 6 C-3.2 3 -3.4 -2 -1.1 -5.4 L0 -3.6 L1.1 -5.4 C3.4 -2 3.2 3 0 6Z"
const MAPLE = "M0 -10.5 L2.3 -5 L7.8 -6.6 L5.6 -1.2 L10 1 L3.4 2.8 L3.6 7 L0 5 L-3.6 7 L-3.4 2.8 L-10 1 L-5.6 -1.2 L-7.8 -6.6 L-2.3 -5Z"

type Vars = CSSProperties & Record<`--${string}`, string | number>

/** One falling particle: starts at (x, y), drifts dx and falls `fall` px, looping. */
function Fall({ x, y, dx, fall, dur, delay, rot = 360, children }: { x: number; y: number; dx: number; fall: number; dur: number; delay: number; rot?: number; children: ReactNode }) {
  const style: Vars = { "--dx": `${dx}px`, "--fall": `${fall}px`, "--rot": `${rot}deg`, animationDuration: `${dur}s`, animationDelay: `${-delay}s` }
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="scene-fall" style={style}>
        {children}
      </g>
    </g>
  )
}

/** Rotates its content back and forth around (ox, oy). */
function Sway({ ox, oy, deg = 2, dur = 5, children, className = "" }: { ox: number; oy: number; deg?: number; dur?: number; children: ReactNode; className?: string }) {
  const style: Vars = { transformOrigin: `${ox}px ${oy}px`, "--deg": `${deg}deg`, animationDuration: `${dur}s` }
  return (
    <g className={`scene-sway ${className}`} style={style}>
      {children}
    </g>
  )
}

function Spring() {
  const canopy: [number, number, number, string][] = [
    [96, 206, 34, "#f4a7bf"], [212, 202, 36, "#f4a7bf"], [132, 178, 42, "#f9cad8"], [178, 170, 44, "#f6b3c8"],
    [150, 214, 40, "#fbd9e2"], [108, 236, 26, "#f6b3c8"], [196, 236, 28, "#f9cad8"], [154, 150, 30, "#fbd9e2"],
  ]
  const blossoms: [number, number][] = [[84, 196], [118, 160], [150, 136], [190, 150], [222, 190], [170, 196], [128, 214], [204, 226], [100, 226], [160, 236]]
  return (
    <>
      <ellipse cx="150" cy="376" rx="150" ry="26" fill="#d8ecc4" />
      <ellipse cx="150" cy="372" rx="120" ry="14" fill="#c4e2a8" />
      <path d="M140 374 C142 332 144 300 146 262 L156 262 C158 300 160 332 166 374 Z" fill="#6b4a3a" />
      <g stroke="#6b4a3a" strokeLinecap="round" fill="none">
        <path d="M150 272 C138 252 118 238 98 224" strokeWidth="9" />
        <path d="M152 268 C170 250 190 238 210 228" strokeWidth="9" />
        <path d="M151 264 C150 240 156 214 162 192" strokeWidth="8" />
      </g>
      <Sway ox={152} oy={262} deg={1.6} dur={6}>
        {canopy.map(([cx, cy, r, fill], i) => <circle key={i} cx={cx} cy={cy} r={r} fill={fill} />)}
        {blossoms.map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y}) scale(0.55)`} fill="#fff" opacity="0.9">
            {[0, 72, 144, 216, 288].map(a => <ellipse key={a} cx="0" cy="-6" rx="3.6" ry="6" transform={`rotate(${a})`} />)}
            <circle r="2.4" fill="#d9467a" />
          </g>
        ))}
      </Sway>
      {[
        [96, 226, 40, 140, 7, 0], [140, 238, -30, 128, 8, 2.5], [182, 232, 50, 134, 6.5, 4.2], [214, 222, 20, 146, 7.5, 1.2],
        [120, 200, -50, 168, 9, 5.5], [170, 206, 60, 162, 8.5, 3.3], [204, 244, -20, 122, 6, 6.1], [150, 220, 10, 150, 7, 0.8],
      ].map(([x, y, dx, fall, dur, delay], i) => (
        <Fall key={i} x={x} y={y} dx={dx} fall={fall} dur={dur} delay={delay} rot={i % 2 ? 300 : -320}>
          <path d={PETAL} fill={i % 2 ? "#f4a7bf" : "#f9cad8"} transform="scale(1.3)" />
        </Fall>
      ))}
      {[[70, 370, 20], [118, 378, -30], [204, 374, 50], [236, 368, -10]].map(([x, y, r], i) => (
        <path key={i} d={PETAL} fill="#f4a7bf" opacity="0.8" transform={`translate(${x} ${y}) rotate(${r + 90}) scale(1.1)`} />
      ))}
    </>
  )
}

function Summer() {
  return (
    <>
      <defs>
        <linearGradient id="scene-sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8fd8e8" />
          <stop offset="1" stopColor="#2aa7c4" />
        </linearGradient>
        {/* The waves are wider than the sea so the tide can slide them; the svg overflows (for the sun),
            so they are clipped to the water or they spill over the cards beside the scene. */}
        <clipPath id="scene-sea-clip">
          <rect x="0" y="300" width="300" height="100" />
        </clipPath>
      </defs>
      <g className="scene-spin" style={{ transformOrigin: "232px 74px" }}>
        {Array.from({ length: 12 }, (_, i) => (
          <rect key={i} x="230" y="28" width="4" height="12" rx="2" fill="#ffc94a" transform={`rotate(${i * 30} 232 74)`} />
        ))}
      </g>
      <circle cx="232" cy="74" r="26" fill="#ffcc4d" />
      <circle cx="232" cy="74" r="18" fill="#ffdb7a" />
      <rect x="0" y="300" width="300" height="100" fill="url(#scene-sea)" />
      <g clipPath="url(#scene-sea-clip)">
      <g className="scene-tide">
        <path d="M-60 312 q15 -8 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0" stroke="#e9f8fb" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M-75 336 q15 -8 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0" stroke="#bfeaf3" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.8" />
      </g>
      </g>
      <ellipse cx="118" cy="340" rx="112" ry="26" fill="#f3d9a4" />
      <ellipse cx="118" cy="334" rx="96" ry="16" fill="#f7e4bb" />
      <path d="M104 336 C108 296 120 250 142 176 L150 178 C130 252 120 298 116 336 Z" fill="#a8743f" />
      {[300, 280, 258, 236, 214, 194].map((y, i) => (
        <path key={y} d={`M${106 + i * 6} ${y} l12 -2`} stroke="#8a5d30" strokeWidth="2" strokeLinecap="round" />
      ))}
      <Sway ox={146} oy={176} deg={4} dur={4.5}>
        {[
          "M146 176 C120 160 96 166 78 184 C102 172 124 172 146 180Z",
          "M146 176 C130 146 104 136 84 140 C108 148 128 160 146 180Z",
          "M146 176 C150 142 170 124 194 122 C176 138 160 156 148 180Z",
          "M146 176 C176 160 202 166 218 186 C194 174 170 174 148 180Z",
          "M146 176 C168 176 192 190 204 212 C186 198 166 188 146 182Z",
          "M146 176 C128 182 108 196 100 218 C116 200 132 190 146 182Z",
        ].map((d, i) => <path key={i} d={d} fill={i % 2 ? "#2f9e5b" : "#3cb56c"} />)}
        <circle cx="140" cy="186" r="7" fill="#7a5226" />
        <circle cx="153" cy="187" r="7" fill="#6a4520" />
      </Sway>
      <g transform="translate(196 334)">
        <path d="M-26 0 A26 26 0 0 0 26 0 Z" fill="#3c9a4b" />
        <path d="M-22 0 A22 22 0 0 0 22 0 Z" fill="#f2f0d0" />
        <path d="M-19 0 A19 19 0 0 0 19 0 Z" fill="#ef5a5a" />
        {[[-9, 6], [0, 10], [9, 6], [-4, 3], [5, 3]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="1.4" ry="2.2" fill="#3b2222" />)}
      </g>
      <g transform="translate(56 344)">
        <path d="M-10 0 C-10 -12 10 -12 10 0 Z" fill="#f6c1a8" />
        {[-6, -2, 2, 6].map(x => <path key={x} d={`M0 0 L${x} -9`} stroke="#e39a7e" strokeWidth="1.2" />)}
      </g>
    </>
  )
}

function Autumn() {
  const canopy: [number, number, number, string][] = [
    [98, 210, 34, "#d9541e"], [210, 206, 36, "#c8901a"], [134, 180, 42, "#e0662a"], [180, 172, 44, "#d9541e"],
    [152, 216, 40, "#e98a3a"], [110, 240, 26, "#b5462a"], [196, 240, 28, "#e0662a"], [156, 150, 30, "#e98a3a"],
  ]
  return (
    <>
      <circle cx="62" cy="70" r="40" fill="#fdf1c7" opacity="0.35" />
      <circle cx="62" cy="70" r="26" fill="#fdf1c7" />
      <circle cx="54" cy="64" r="5" fill="#f3e2a6" />
      <circle cx="70" cy="78" r="3.5" fill="#f3e2a6" />
      <ellipse cx="150" cy="376" rx="150" ry="26" fill="#ecd2a8" />
      <path d="M140 374 C142 332 144 300 146 262 L156 262 C158 300 160 332 166 374 Z" fill="#5c3d2a" />
      <g stroke="#5c3d2a" strokeLinecap="round" fill="none">
        <path d="M150 272 C138 252 118 238 98 224" strokeWidth="9" />
        <path d="M152 268 C170 250 190 238 210 228" strokeWidth="9" />
        <path d="M151 264 C150 240 156 214 162 192" strokeWidth="8" />
      </g>
      <Sway ox={152} oy={262} deg={1.8} dur={5.5}>
        {canopy.map(([cx, cy, r, fill], i) => <circle key={i} cx={cx} cy={cy} r={r} fill={fill} />)}
      </Sway>
      {[
        [100, 232, 50, 134, 7, 0], [146, 240, -40, 126, 8, 2.8], [190, 236, 60, 130, 6.5, 4.6], [216, 220, 10, 150, 7.5, 1.4],
        [124, 204, -60, 164, 9, 5.8], [172, 208, 40, 160, 8.5, 3.6],
      ].map(([x, y, dx, fall, dur, delay], i) => (
        <Fall key={i} x={x} y={y} dx={dx} fall={fall} dur={dur} delay={delay} rot={i % 2 ? 260 : -280}>
          <path d={MAPLE} fill={["#e0662a", "#c8901a", "#b5462a"][i % 3]} transform="scale(0.9)" />
        </Fall>
      ))}
      {[[76, 372, 15, "#c8901a"], [126, 380, -20, "#e0662a"], [244, 372, 40, "#b5462a"]].map(([x, y, r, c], i) => (
        <path key={i} d={MAPLE} fill={c as string} opacity="0.85" transform={`translate(${x} ${y}) rotate(${r}) scale(0.8)`} />
      ))}
      <g transform="translate(222 356)">
        <ellipse cx="-12" cy="0" rx="14" ry="16" fill="#e67a22" />
        <ellipse cx="12" cy="0" rx="14" ry="16" fill="#e67a22" />
        <ellipse cx="0" cy="0" rx="13" ry="17" fill="#f08c2e" />
        <path d="M0 -16 C1 -22 4 -25 8 -26" stroke="#5f7a2b" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
      <g transform="translate(62 360)">
        <path d="M-14 -12 H14 L11 6 C10 10 -10 10 -11 6 Z" fill="#fff8ec" stroke="#c9a77a" strokeWidth="1.5" />
        <path d="M14 -7 C22 -7 22 3 12 3" stroke="#c9a77a" strokeWidth="2" fill="none" />
        <rect x="-12" y="-11" width="24" height="4" fill="#a8622c" />
        {[-6, 0, 6].map((x, i) => (
          <path key={x} className="scene-steam" style={{ animationDelay: `${-i * 0.9}s` }} d={`M${x} -16 c-4 -6 4 -10 0 -16`} stroke="#c9a77a" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        ))}
      </g>
    </>
  )
}

function Winter() {
  return (
    <>
      <ellipse cx="150" cy="376" rx="150" ry="28" fill="#f4f8fc" />
      <ellipse cx="150" cy="370" rx="120" ry="12" fill="#e4edf7" />
      <g transform="translate(78 0)">
        <rect x="-6" y="330" width="12" height="40" fill="#6b4a3a" />
        {[
          [250, 46, "#2f6b4f"], [212, 38, "#357757"], [178, 30, "#3c8460"],
        ].map(([top, half, c], i) => (
          <g key={i}>
            <path d={`M0 ${top} L${half} ${(top as number) + 80} L${-(half as number)} ${(top as number) + 80} Z`} fill={c as string} />
            <path d={`M0 ${top} L${(half as number) * 0.42} ${(top as number) + 34} Q0 ${(top as number) + 26} ${-(half as number) * 0.42} ${(top as number) + 34} Z`} fill="#f4f8fc" />
          </g>
        ))}
      </g>
      <Sway ox={196} oy={372} deg={3.5} dur={2.8} className="scene-snowman">
        <circle cx="196" cy="330" r="42" fill="#ffffff" stroke="#d6e2ef" strokeWidth="2" />
        <circle cx="196" cy="266" r="30" fill="#ffffff" stroke="#d6e2ef" strokeWidth="2" />
        <circle cx="196" cy="218" r="22" fill="#ffffff" stroke="#d6e2ef" strokeWidth="2" />
        <path d="M168 262 L138 240 M144 244 L136 236 M144 244 L140 250" stroke="#6b4a3a" strokeWidth="3" strokeLinecap="round" fill="none" />
        <path d="M224 262 L254 238 M248 243 L256 234 M248 243 L256 248" stroke="#6b4a3a" strokeWidth="3" strokeLinecap="round" fill="none" />
        <circle cx="188" cy="212" r="2.6" fill="#2b2b2b" />
        <circle cx="204" cy="212" r="2.6" fill="#2b2b2b" />
        <path d="M196 219 L214 223 L196 225 Z" fill="#f08c2e" />
        {[186, 191, 196, 201, 206].map((x, i) => <circle key={x} cx={x} cy={229 + (i === 0 || i === 4 ? -1.5 : 0)} r="1.4" fill="#2b2b2b" />)}
        {[252, 268, 284].map(y => <circle key={y} cx="196" cy={y} r="3" fill="#2b2b2b" />)}
        <path d="M172 240 C186 248 206 248 220 240 L221 249 C206 256 186 256 171 249 Z" fill="#d64545" />
        <g className="scene-scarf" style={{ transformOrigin: "212px 246px" }}>
          <path d="M206 246 L216 246 L222 278 L210 280 Z" fill="#c23a3a" />
        </g>
        <rect x="180" y="190" width="32" height="6" rx="2" fill="#2b2b2b" />
        <rect x="185" y="166" width="22" height="26" rx="2" fill="#2b2b2b" />
        <rect x="185" y="184" width="22" height="5" fill="#d64545" />
      </Sway>
      {[
        [30, 0, 10, 380, 9, 0, 3], [70, -20, -10, 400, 11, 3, 2.4], [120, 10, 14, 370, 8, 5, 2.8], [160, -10, -8, 390, 10, 1.5, 2.2],
        [210, 0, 12, 380, 9.5, 6.5, 3.2], [250, -30, -12, 410, 12, 2.2, 2.6], [280, 10, 8, 370, 8.5, 4.4, 2], [100, -40, 6, 420, 13, 7.8, 2.4],
        [230, -50, -6, 430, 14, 9.1, 1.8], [50, -60, 10, 440, 15, 10.4, 2],
      ].map(([x, y, dx, fall, dur, delay, r], i) => (
        <Fall key={i} x={x} y={y} dx={dx} fall={fall} dur={dur} delay={delay} rot={0}>
          <circle r={r} fill="#ffffff" stroke="#cfe2f6" strokeWidth="0.8" />
        </Fall>
      ))}
    </>
  )
}

/** Rounded mound of ground shared by the light and dark scenes (no hard edge at the bottom). */
function Hills({ back, front, tufts }: { back: string; front: string; tufts: string }) {
  return (
    <>
      <ellipse cx="150" cy="392" rx="140" ry="8" fill={tufts} opacity="0.18" />
      <path d="M8 356 C52 320 128 314 182 330 C222 342 262 322 294 334 C304 362 278 388 150 390 C34 390 0 378 8 356 Z" fill={back} />
      <path d="M22 372 C78 352 150 354 202 362 C240 368 268 360 284 366 C280 386 230 394 150 394 C70 394 18 388 22 372 Z" fill={front} />
      {[[52, 374], [110, 368], [176, 372], [236, 374]].map(([x, y]) => (
        <path key={x} d={`M${x} ${y} q-3 -6 -7 -9 M${x} ${y} q0 -8 1 -12 M${x} ${y} q3 -6 7 -8`} stroke={tufts} strokeWidth="1.6" strokeLinecap="round" fill="none" opacity="0.7" />
      ))}
    </>
  )
}

function Cloud({ x, y, s = 1, fill, dur, delay }: { x: number; y: number; s?: number; fill: string; dur: number; delay: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="scene-cloud" style={{ animationDuration: `${dur}s`, animationDelay: `${-delay}s` }}>
        <path d="M-30 10 C-34 -2 -20 -10 -10 -4 C-6 -16 14 -16 18 -4 C28 -8 38 2 32 10 Z" fill={fill} />
      </g>
    </g>
  )
}

function Day() {
  return (
    <>
      <g className="scene-spin" style={{ transformOrigin: "180px 150px" }}>
        {Array.from({ length: 16 }, (_, i) => (
          <rect key={i} x="177" y={i % 2 ? 92 : 86} width="6" height={i % 2 ? 12 : 18} rx="3" fill="#ffc94a" transform={`rotate(${i * 22.5} 180 150)`} />
        ))}
      </g>
      <circle className="scene-glow" cx="180" cy="150" r="46" fill="#ffd866" opacity="0.35" />
      <circle cx="180" cy="150" r="38" fill="#ffcc4d" />
      <circle cx="180" cy="150" r="28" fill="#ffdb7a" />
      <Cloud x={70} y={110} s={1.3} fill="#eef4fa" dur={9} delay={0} />
      <Cloud x={244} y={226} s={0.9} fill="#e3ecf6" dur={11} delay={4} />
      <Hills back="#bfe3a6" front="#9fd283" tufts="#7bbf63" />
      <g transform="translate(76 346)">
        <rect x="-3" y="-30" width="6" height="30" fill="#7a5a44" />
        <circle cx="0" cy="-40" r="18" fill="#6fbf6a" />
        <circle cx="-10" cy="-32" r="12" fill="#62b25e" />
        <circle cx="10" cy="-32" r="12" fill="#7cc976" />
      </g>
    </>
  )
}

function Night() {
  const stars: [number, number, number][] = [[40, 60, 2], [90, 120, 1.5], [140, 50, 2.4], [250, 70, 1.6], [270, 160, 2], [60, 200, 1.4], [120, 230, 1.8], [220, 250, 1.4], [30, 290, 1.6], [280, 250, 1.8]]
  return (
    <>
      {stars.map(([x, y, r], i) => (
        <circle key={i} className="scene-twinkle" cx={x} cy={y} r={r} fill="#fdf6d8" style={{ animationDelay: `${-i * 0.7}s`, animationDuration: `${2.4 + (i % 3)}s` }} />
      ))}
      <defs>
        <radialGradient id="scene-moon-glow">
          <stop offset="0.45" stopColor="#fdf1c7" stopOpacity="0.28" />
          <stop offset="1" stopColor="#fdf1c7" stopOpacity="0" />
        </radialGradient>
        <mask id="scene-moon-cut">
          <rect width="300" height="400" fill="#fff" />
          <circle cx="208" cy="118" r="34" fill="#000" />
        </mask>
      </defs>
      <circle className="scene-glow" cx="190" cy="132" r="78" fill="url(#scene-moon-glow)" />
      <g mask="url(#scene-moon-cut)">
        <circle cx="190" cy="132" r="40" fill="#fdf1c7" />
        <circle cx="168" cy="140" r="5" fill="#efe0a8" />
        <circle cx="178" cy="160" r="3.5" fill="#efe0a8" />
      </g>
      <Cloud x={92} y={170} s={1} fill="#3a4a6b" dur={12} delay={2} />
      <Hills back="#24324f" front="#1b2740" tufts="#33456a" />
      <g transform="translate(226 340)">
        <path d="M-22 0 V-22 L0 -40 L22 -22 V0 Z" fill="#2c3b5c" />
        <rect className="scene-window" x="-7" y="-20" width="14" height="12" rx="1.5" fill="#ffd47a" />
      </g>
      <g transform="translate(70 346)">
        <path d="M0 -46 L16 -10 L-16 -10 Z" fill="#14203a" />
        <path d="M0 -30 L20 6 L-20 6 Z" fill="#14203a" />
      </g>
    </>
  )
}

type SceneKey = ActiveSeason | "day" | "night"
const SCENES: Record<SceneKey, () => ReactNode> = { spring: Spring, summer: Summer, autumn: Autumn, winter: Winter, day: Day, night: Night }

export default function SeasonScene({ variant }: { variant: "panel" | "corner" }) {
  const { settings } = useSettings()
  const key: SceneKey = resolveSeason(settings.season) ?? (settings.colorMode === "dark" ? "night" : "day")
  const Scene = SCENES[key]
  return (
    <div className={`season-scene season-scene-${variant} scene-${key}`} aria-hidden="true" data-testid={`season-scene-${variant}`}>
      <svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMax meet" focusable="false">
        <Scene />
      </svg>
    </div>
  )
}
