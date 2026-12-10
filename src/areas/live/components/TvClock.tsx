// src/areas/live/components/TvClock.tsx
//
// The hall TV's round clock: an analog face for the room with the time in
// words beside it. The drawing is hidden from assistive tech; the words carry
// the time. With reduced motion asked for there is no seconds hand, so the
// face changes once a minute.
import { clockParts } from './tvPolish'

const TICKS = Array.from({ length: 12 }, (_, i) => i)

export function TvClock({ nowMs, showSeconds, size = 128 }: { nowMs: number; showSeconds: boolean; size?: number }) {
  const t = clockParts(nowMs)
  return (
    <div className="flex items-center gap-4" data-testid="tv-clock">
      <svg width={size} height={size} viewBox="-50 -50 100 100" aria-hidden="true" focusable="false" className="shrink-0">
        <circle r="47" fill="none" stroke="currentColor" strokeWidth="3" />
        {TICKS.map((i) => (
          <line key={i} x1="0" y1={i % 3 === 0 ? -38 : -41} x2="0" y2="-44" stroke="currentColor" strokeWidth={i % 3 === 0 ? 4 : 2} transform={`rotate(${i * 30})`} />
        ))}
        <line x1="0" y1="4" x2="0" y2="-24" stroke="currentColor" strokeWidth="5" strokeLinecap="round" transform={`rotate(${t.hourDeg})`} />
        <line x1="0" y1="6" x2="0" y2="-36" stroke="currentColor" strokeWidth="3" strokeLinecap="round" transform={`rotate(${t.minuteDeg})`} />
        {showSeconds && <line x1="0" y1="8" x2="0" y2="-38" stroke="var(--color-status-live)" strokeWidth="1.5" transform={`rotate(${t.secondDeg})`} />}
        <circle r="3" fill="currentColor" />
      </svg>
      <p className="font-mono text-[40px] leading-none font-bold tabular-nums">{t.label}</p>
    </div>
  )
}
