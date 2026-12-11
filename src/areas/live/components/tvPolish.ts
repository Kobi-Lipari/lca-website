// src/areas/live/components/tvPolish.ts
//
// The pure parts of the hall TV polish: the scale that fits the 1920 by 1080
// drawing to any screen, the round clock's hands, and the words that tell a
// room which section is on screen. No React, no timers.
import { LCA_TIME_ZONE } from '@/lib/lcaTime'
import type { TvFrame } from './tvCycle'

/** The drawing the hall TV is built for, in CSS pixels. */
export const TV_STAGE = { width: 1920, height: 1080 } as const

/**
 * The factor that fits the stage inside a window without cropping it. A 720p
 * screen draws at two thirds of 1080p, a 4K screen at double. Held between a
 * half and four, and 1 when the window has no size yet.
 */
export function tvScale(width: number, height: number): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return 1
  const fit = Math.min(width / TV_STAGE.width, height / TV_STAGE.height)
  return Math.min(4, Math.max(0.5, Math.round(fit * 1000) / 1000))
}

export interface ClockParts {
  hour: number
  minute: number
  second: number
  /** Degrees clockwise from 12 o'clock. */
  hourDeg: number
  minuteDeg: number
  secondDeg: number
  /** "9:41 AM", the same time in words for the room. */
  label: string
}

/** The time of day at a moment, in LCA's own time zone, as hand angles and a label. */
export function clockParts(ms: number, timeZone: string = LCA_TIME_ZONE): ClockParts {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(ms))
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
  const hour = get('hour') % 24
  const minute = get('minute')
  const second = get('second')
  const twelve = hour % 12 === 0 ? 12 : hour % 12
  return {
    hour, minute, second,
    hourDeg: ((hour % 12) + minute / 60) * 30,
    minuteDeg: (minute + second / 60) * 6,
    secondDeg: second * 6,
    label: `${twelve}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`,
  }
}

/** Where the screen is in its cycle, for the words and dots under the header. */
export interface TvPosition {
  /** "Open · 2 of 3", or "All sections" or "Standings". */
  caption: string
  /** One entry for each frame; the one on screen is marked. */
  dots: Array<{ key: string; current: boolean }>
}

export function tvPosition(frames: readonly TvFrame[], index: number, standingsNow: boolean): TvPosition {
  const at = Math.min(Math.max(index, 0), Math.max(frames.length - 1, 0))
  const dots = frames.map((f, i) => ({ key: `${f.kind}-${f.kind === 'section' ? f.section : i}`, current: i === at }))
  const frame = frames[at]
  if (!frame) return { caption: '', dots }
  if (standingsNow || frame.kind === 'standings-all') return { caption: 'Standings', dots }
  if (frame.kind === 'all') return { caption: 'All sections', dots }
  const sections = frames.filter((f) => f.kind === 'section').length
  return { caption: sections > 1 ? `${frame.section} · ${at + 1} of ${sections}` : frame.section, dots }
}
