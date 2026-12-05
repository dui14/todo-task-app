import type { ParticleKind } from "./seasons"

/** Hand-authored 24x24 SVG shapes. Colors come from classes in themes.css. */
export function Shape({ kind, variant = 0 }: { kind: ParticleKind; variant?: number }) {
  const common = { viewBox: "0 0 24 24", width: "100%", height: "100%", "aria-hidden": true, focusable: false } as const
  switch (kind) {
    case "petal":
      return (
        <svg {...common}>
          <path className={`sl-petal sl-petal-${variant}`} d="M12 22 C5 16 3.5 8 8.5 3 L12 6.2 L15.5 3 C20.5 8 19 16 12 22Z" />
          <path className="sl-petal-vein" d="M12 20 L12 9" />
        </svg>
      )
    case "blossom":
      return (
        <svg {...common}>
          <g className="sl-blossom">
            {[0, 72, 144, 216, 288].map(a => (
              <path key={a} transform={`rotate(${a} 12 12)`} d="M12 12 C8.6 9.2 8.1 5 10.2 2.6 L12 4.4 L13.8 2.6 C15.9 5 15.4 9.2 12 12Z" />
            ))}
          </g>
          <circle className="sl-blossom-core" cx="12" cy="12" r="1.9" />
        </svg>
      )
    case "sun":
      return (
        <svg {...common}>
          <g className="sl-sun">
            {[0, 45, 90, 135, 180, 225, 270, 315].map(a => (
              <rect key={a} transform={`rotate(${a} 12 12)`} x="11.1" y="1.5" width="1.8" height="4" rx="0.9" />
            ))}
            <circle cx="12" cy="12" r="5" />
          </g>
        </svg>
      )
    case "leaf":
      return (
        <svg {...common}>
          {variant === 0 && (
            <path
              className="sl-leaf sl-leaf-0"
              d="M12 1.5 L14.3 7 L19.8 5.4 L17.6 10.8 L22 13 L15.4 14.8 L15.6 19 L12 17 L8.4 19 L8.6 14.8 L2 13 L6.4 10.8 L4.2 5.4 L9.7 7Z"
            />
          )}
          {variant === 1 && (
            <path
              className="sl-leaf sl-leaf-1"
              d="M12 2 C15 3 14 6 17 7 C19.5 9 17 11 19 13.2 C19 17 15.5 20 12 22 C8.5 20 5 17 5 13.2 C7 11 4.5 9 7 7 C10 6 9 3 12 2Z"
            />
          )}
          {variant >= 2 && <path className="sl-leaf sl-leaf-2" d="M12 2 C19.5 8 19.5 16 12 22 C4.5 16 4.5 8 12 2Z" />}
          <path className="sl-leaf-vein" d="M12 22.5 L12 7 M12 14 L8.5 10.5 M12 14 L15.5 10.5" />
        </svg>
      )
    case "flake":
      return (
        <svg {...common}>
          <g className="sl-flake">
            {[0, 60, 120, 180, 240, 300].map(a => (
              <path key={a} transform={`rotate(${a} 12 12)`} d="M12 12 L12 2.2 M12 6.4 L9.6 4 M12 6.4 L14.4 4" />
            ))}
          </g>
        </svg>
      )
    case "dot":
      return (
        <svg {...common}>
          <circle className="sl-dot-halo" cx="12" cy="12" r="11" />
          <circle className="sl-dot" cx="12" cy="12" r="6.5" />
        </svg>
      )
    case "glint":
      return (
        <svg {...common}>
          <path className="sl-glint" d="M12 1 L14.2 9.8 L23 12 L14.2 14.2 L12 23 L9.8 14.2 L1 12 L9.8 9.8Z" />
        </svg>
      )
    default:
      return (
        <svg {...common}>
          <circle className="sl-mote-halo" cx="12" cy="12" r="11" />
          <circle className="sl-mote" cx="12" cy="12" r="5" />
        </svg>
      )
  }
}
