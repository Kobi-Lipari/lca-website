// src/areas/live/components/tvCycle.ts
//
// What the hall TV shows and when it changes, with no React in it. The screen
// never changes layout by itself: the layout is the director's pick
// (tv_layout) and only a new answer from the server changes it.
export const TV_STEP_MS = 15_000

export type TvFrame =
  | { kind: 'section'; section: string }
  | { kind: 'all' }
  | { kind: 'standings-all' }

export interface TvFramesInput {
  layout: 'cycle' | 'all'
  /** The sections with a game in the round on screen, in their own order. */
  sections: readonly string[]
  showStandings: boolean
  /** At least one result of the round is in. */
  anyResult: boolean
}

/**
 * Cycle: one frame for each section. All on one screen: the whole round, and,
 * with standings on and a result in, the standings as a second frame that
 * alternates with it.
 */
export function tvFrames({ layout, sections, showStandings, anyResult }: TvFramesInput): TvFrame[] {
  if (layout === 'cycle') return sections.map((section) => ({ kind: 'section', section }))
  const frames: TvFrame[] = [{ kind: 'all' }]
  if (showStandings && anyResult) frames.push({ kind: 'standings-all' })
  return frames
}

export interface TvCycleState {
  index: number
  paused: boolean
}

export type TvCycleAction = { type: 'tick' } | { type: 'next' } | { type: 'prev' } | { type: 'toggle' } | { type: 'clamp'; count: number }

/** The next index after a step, wrapping; 0 when there is nothing to step through. */
export function stepIndex(index: number, count: number, direction: 1 | -1): number {
  if (count <= 0) return 0
  return (((index + direction) % count) + count) % count
}

export function tvCycleReducer(state: TvCycleState, action: TvCycleAction, count: number): TvCycleState {
  switch (action.type) {
    case 'tick': return state.paused ? state : { ...state, index: stepIndex(state.index, count, 1) }
    case 'next': return { ...state, index: stepIndex(state.index, count, 1) }
    case 'prev': return { ...state, index: stepIndex(state.index, count, -1) }
    case 'toggle': return { ...state, paused: !state.paused }
    case 'clamp': return state.index < Math.max(action.count, 1) ? state : { ...state, index: 0 }
  }
}

/** Whole minutes and seconds until a start, or null once it has passed. */
export function countdownWords(startMs: number, nowMs: number): string | null {
  const left = Math.ceil((startMs - nowMs) / 1000)
  if (!Number.isFinite(left) || left <= 0) return null
  const h = Math.floor(left / 3600)
  const m = Math.floor((left % 3600) / 60)
  const s = left % 60
  if (h > 0) return `${h} hr ${m} min`
  return `${m} min ${String(s).padStart(2, '0')} sec`
}
