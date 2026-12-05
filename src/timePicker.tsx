import { useState, useRef, useEffect, useCallback } from "react"
import { useT } from "./i18n"

// ─── Helpers ──────────────────────────────────────────────────

function parseAppTime(s: string): { hour: number; minute: number; ampm: "AM" | "PM" } {
  try {
    const clean = s.trim()
    const ampm = clean.slice(-2).toUpperCase()
    const parts = clean.slice(0, -2).trim().split(":").map(Number)
    const h = parts[0] ?? 9
    const m = parts[1] ?? 0
    const hour = h >= 1 && h <= 12 ? h : 9
    const minute = m >= 0 && m <= 59 ? m : 0
    return { hour, minute, ampm: ampm === "PM" ? "PM" : "AM" }
  } catch {
    return { hour: 9, minute: 0, ampm: "AM" }
  }
}

type Unit = "seconds" | "minutes" | "hours"

const UNIT_SUFFIX: Record<Unit, string> = { seconds: "s", minutes: "m", hours: "h" }

function parseDuration(s: string): { amount: number; unit: Unit } {
  if (!s) return { amount: 30, unit: "minutes" }
  const m = s.trim().match(/^(\d+(?:\.\d+)?)\s*(seconds?|minutes?|hours?|s|m|h)$/i)
  if (m) {
    const amount = Math.round(parseFloat(m[1]))
    const raw = m[2].toLowerCase()
    const unit: Unit =
      raw === "s" || raw.startsWith("sec") ? "seconds"
      : raw === "h" || raw.startsWith("hou") ? "hours"
      : "minutes"
    return { amount, unit }
  }
  return { amount: 30, unit: "minutes" }
}

// ─── M3 Clock Dial ────────────────────────────────────────────

const DIAL_SIZE = 256
const CENTER = DIAL_SIZE / 2
const NUM_RADIUS = CENTER - 26

/** Point on the dial at `deg` degrees clockwise from 12 o'clock. */
function polar(deg: number, radius: number) {
  const rad = ((deg - 90) * Math.PI) / 180
  return { x: CENTER + radius * Math.cos(rad), y: CENTER + radius * Math.sin(rad) }
}

/** Degrees clockwise from 12 o'clock for a point in dial coordinates. */
function degFromPoint(x: number, y: number) {
  const dx = x - CENTER
  const dy = y - CENTER
  return ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360
}

const NUMS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
const NUMS_60 = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]

/**
 * Shared M3 clock face. `scale` is "12" for a 1–12 face (hours) or "60" for a
 * 0–59 face in single-unit steps (minutes and seconds).
 */
function Dial({
  scale,
  value,
  onChange,
  onCommit,
  label,
  valueText,
}: {
  scale: "12" | "60"
  value: number
  onChange: (v: number) => void
  onCommit?: () => void
  label: string
  valueText: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)

  function apply(clientX: number, clientY: number) {
    const box = ref.current?.getBoundingClientRect()
    if (!box) return
    // Normalise to dial coordinates — the element may be scaled down by CSS.
    const x = ((clientX - box.left) / box.width) * DIAL_SIZE
    const y = ((clientY - box.top) / box.height) * DIAL_SIZE
    const deg = degFromPoint(x, y)
    if (scale === "12") {
      const step = Math.round(deg / 30) % 12
      onChange(step === 0 ? 12 : step)
    } else {
      onChange(Math.round(deg / 6) % 60)
    }
  }

  function down(e: React.PointerEvent<HTMLDivElement>) {
    dragging.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
    apply(e.clientX, e.clientY)
  }

  function move(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging.current) return
    apply(e.clientX, e.clientY)
  }

  function up(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging.current) return
    dragging.current = false
    e.currentTarget.releasePointerCapture(e.pointerId)
    apply(e.clientX, e.clientY)
    onCommit?.()
  }

  const deg = scale === "12" ? (value % 12) * 30 : value * 6
  const knob = polar(deg, NUM_RADIUS)
  // Values between labelled ticks get a small dot instead of the large knob.
  const offTick = scale === "60" && value % 5 !== 0
  const nums = scale === "12" ? NUMS_12 : NUMS_60

  return (
    <div
      className="m3-dial"
      ref={ref}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      role="slider"
      aria-label={label}
      aria-valuetext={valueText}
    >
      <svg className="m3-hand" viewBox={`0 0 ${DIAL_SIZE} ${DIAL_SIZE}`}>
        <line className="m3-hand-line" x1={CENTER} y1={CENTER} x2={knob.x} y2={knob.y} />
        <circle className="m3-hand-center" cx={CENTER} cy={CENTER} r={4} />
        <circle className="m3-hand-knob" cx={knob.x} cy={knob.y} r={offTick ? 4 : 19} />
      </svg>

      {nums.map((n, i) => {
        const p = polar(i * 30, NUM_RADIUS)
        return (
          <span
            key={n}
            className={`m3-dial-num${n === value ? " active" : ""}`}
            style={{ left: `${(p.x / DIAL_SIZE) * 100}%`, top: `${(p.y / DIAL_SIZE) * 100}%` }}
          >
            {scale === "60" ? String(n).padStart(2, "0") : n}
          </span>
        )
      })}
    </div>
  )
}

function KeyboardIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="6" width="20" height="12" rx="2" />
      <line x1="6" y1="10" x2="6" y2="10" />
      <line x1="10" y1="10" x2="10" y2="10" />
      <line x1="14" y1="10" x2="14" y2="10" />
      <line x1="18" y1="10" x2="18" y2="10" />
      <line x1="8" y1="14" x2="16" y2="14" />
    </svg>
  )
}

function ClockIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <polyline points="12 7 12 12 15.5 14" />
    </svg>
  )
}

/** Esc closes, Enter confirms. */
function useDialogKeys(onClose: () => void, onConfirm: () => void) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose()
      if (e.key === "Enter") onConfirm()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose, onConfirm])
}

// ─── TimePickerDialog ─────────────────────────────────────────

interface TimePickerDialogProps {
  value: string
  onConfirm: (time: string) => void
  onClose: () => void
}

export function TimePickerDialog({ value, onConfirm, onClose }: TimePickerDialogProps) {
  const { t } = useT()
  const parsed = parseAppTime(value)
  const [hour, setHour] = useState(parsed.hour)
  const [minute, setMinute] = useState(parsed.minute)
  const [ampm, setAmpm] = useState<"AM" | "PM">(parsed.ampm)
  const [mode, setMode] = useState<"hour" | "minute">("hour")
  const [keyboard, setKeyboard] = useState(false)
  const [hourText, setHourText] = useState("")
  const [minuteText, setMinuteText] = useState("")

  const timeString = `${hour}:${String(minute).padStart(2, "0")} ${ampm}`

  const handleConfirm = useCallback(() => {
    onConfirm(timeString)
    onClose()
  }, [timeString, onConfirm, onClose])

  useDialogKeys(onClose, handleConfirm)

  function openKeyboard() {
    setHourText(String(hour))
    setMinuteText(String(minute).padStart(2, "0"))
    setKeyboard(true)
  }

  // Kept as raw text so the field can be emptied mid-edit; commits when valid.
  function editHour(raw: string) {
    const clean = raw.replace(/\D/g, "").slice(0, 2)
    setHourText(clean)
    const n = parseInt(clean, 10)
    if (n >= 1 && n <= 12) setHour(n)
  }

  function editMinute(raw: string) {
    const clean = raw.replace(/\D/g, "").slice(0, 2)
    setMinuteText(clean)
    const n = parseInt(clean, 10)
    if (n >= 0 && n <= 59) setMinute(n)
  }

  return (
    <div className="time-overlay" onClick={onClose}>
      <div className="m3-dialog" onClick={e => e.stopPropagation()} role="dialog" aria-label={t("picker.selectTime")}>
        <div className="m3-dialog-label">{keyboard ? t("picker.enterTime") : t("picker.selectTime")}</div>

        <div className="m3-body">
          <div className="m3-input-group">
            <div className="m3-fields">
              {keyboard ? (
                <input
                  className="m3-field m3-field-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={hourText}
                  onChange={e => editHour(e.target.value)}
                  aria-label={t("picker.hour")}
                />
              ) : (
                <button
                  className={`m3-field${mode === "hour" ? " selected" : ""}`}
                  onClick={() => setMode("hour")}
                  aria-label={t("picker.selectHour")}
                >
                  {hour}
                </button>
              )}

              <span className="m3-field-colon">:</span>

              {keyboard ? (
                <input
                  className="m3-field m3-field-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={minuteText}
                  onChange={e => editMinute(e.target.value)}
                  aria-label={t("picker.minute")}
                />
              ) : (
                <button
                  className={`m3-field${mode === "minute" ? " selected" : ""}`}
                  onClick={() => setMode("minute")}
                  aria-label={t("picker.selectMinute")}
                >
                  {String(minute).padStart(2, "0")}
                </button>
              )}

              <div className="m3-meridiem">
                <button
                  className={`m3-meridiem-btn${ampm === "AM" ? " active" : ""}`}
                  onClick={() => setAmpm("AM")}
                >AM</button>
                <button
                  className={`m3-meridiem-btn${ampm === "PM" ? " active" : ""}`}
                  onClick={() => setAmpm("PM")}
                >PM</button>
              </div>
            </div>

            {keyboard && <div className="m3-input-hint">{t("picker.timeHint")}</div>}
          </div>

          {!keyboard && (
            mode === "hour" ? (
              <Dial
                scale="12"
                value={hour}
                onChange={setHour}
                onCommit={() => setMode("minute")}
                label={t("picker.selectHour")}
                valueText={timeString}
              />
            ) : (
              <Dial
                scale="60"
                value={minute}
                onChange={setMinute}
                label={t("picker.selectMinute")}
                valueText={timeString}
              />
            )
          )}
        </div>

        <div className="m3-actions">
          <button
            className="m3-icon-btn"
            onClick={() => (keyboard ? setKeyboard(false) : openKeyboard())}
            title={keyboard ? t("picker.toDial") : t("picker.toKeyboard")}
            aria-label={keyboard ? t("picker.toDial") : t("picker.toKeyboard")}
          >
            {keyboard ? <ClockIcon /> : <KeyboardIcon />}
          </button>

          <div className="m3-actions-right">
            <button className="m3-text-btn" onClick={onClose}>{t("common.cancel")}</button>
            <button className="m3-text-btn primary" onClick={handleConfirm}>{t("picker.ok")}</button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── DurationPickerDialog ─────────────────────────────────────

interface DurationPickerDialogProps {
  value: string
  onConfirm: (duration: string) => void
  onClose: () => void
}

export function DurationPickerDialog({ value, onConfirm, onClose }: DurationPickerDialogProps) {
  const { t } = useT()
  const parsed = parseDuration(value)
  const [amount, setAmount] = useState(parsed.amount)
  const [unit, setUnit] = useState<Unit>(parsed.unit)
  const [keyboard, setKeyboard] = useState(false)
  const [amountText, setAmountText] = useState("")

  // Hours read off a 1–12 face; seconds and minutes off a 0–59 face.
  const scale: "12" | "60" = unit === "hours" ? "12" : "60"
  const max = unit === "hours" ? 12 : 59
  const preview = `${amount} ${amount === 1 ? unit.slice(0, -1) : unit}`

  const handleConfirm = useCallback(() => {
    if (amount <= 0) return
    onConfirm(`${amount}${UNIT_SUFFIX[unit]}`)
    onClose()
  }, [amount, unit, onConfirm, onClose])

  useDialogKeys(onClose, handleConfirm)

  function changeUnit(u: Unit) {
    setUnit(u)
    // A 1–12 face can't show values above 12, so clamp when switching to hours.
    if (u === "hours" && amount > 12) setAmount(12)
  }

  function openKeyboard() {
    setAmountText(String(amount))
    setKeyboard(true)
  }

  function editAmount(raw: string) {
    const clean = raw.replace(/\D/g, "").slice(0, 2)
    setAmountText(clean)
    const n = parseInt(clean, 10)
    if (n >= 0 && n <= max) setAmount(n)
  }

  function handleClear() {
    onConfirm("")
    onClose()
  }

  return (
    <div className="time-overlay" onClick={onClose}>
      <div className="m3-dialog" onClick={e => e.stopPropagation()} role="dialog" aria-label={t("picker.selectDuration")}>
        <div className="m3-dialog-label">{keyboard ? t("picker.enterDuration") : t("picker.selectDuration")}</div>

        <div className="m3-body">
          <div className="m3-input-group">
            <div className="m3-fields">
              {keyboard ? (
                <input
                  className="m3-field m3-field-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={amountText}
                  onChange={e => editAmount(e.target.value)}
                  aria-label={t("picker.durationAmount")}
                />
              ) : (
                <div className="m3-field selected" aria-label={t("picker.durationAmount")}>
                  {scale === "60" ? String(amount).padStart(2, "0") : amount}
                </div>
              )}

              <div className="m3-meridiem m3-unit-column">
                {(["seconds", "minutes", "hours"] as const).map(u => (
                  <button
                    key={u}
                    className={`m3-meridiem-btn${unit === u ? " active" : ""}`}
                    onClick={() => changeUnit(u)}
                  >
                    {u === "seconds" ? "SEC" : u === "minutes" ? "MIN" : "HR"}
                  </button>
                ))}
              </div>
            </div>

            <div className="m3-input-hint">
              {keyboard ? `0–${max} ${unit}` : preview}
            </div>
          </div>

          {!keyboard && (
            <Dial
              scale={scale}
              value={amount}
              onChange={setAmount}
              label={t("picker.selectDuration")}
              valueText={preview}
            />
          )}
        </div>

        <div className="m3-actions">
          <button
            className="m3-icon-btn"
            onClick={() => (keyboard ? setKeyboard(false) : openKeyboard())}
            title={keyboard ? t("picker.toDial") : t("picker.toKeyboard")}
            aria-label={keyboard ? t("picker.toDial") : t("picker.toKeyboard")}
          >
            {keyboard ? <ClockIcon /> : <KeyboardIcon />}
          </button>

          <div className="m3-actions-right">
            <button className="m3-text-btn" onClick={handleClear}>{t("picker.clear")}</button>
            <button className="m3-text-btn" onClick={onClose}>{t("common.cancel")}</button>
            <button className="m3-text-btn primary" onClick={handleConfirm} disabled={amount <= 0}>{t("picker.ok")}</button>
          </div>
        </div>
      </div>
    </div>
  )
}
