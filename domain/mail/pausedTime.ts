// domain/mail/pausedTime.ts
//
// The age limits of a send, with the time all newsletter and group email was paused left out. Pure: the caller gives the
// changes of the pause and "now".

/** One change of the pause: when, and whether email was paused from then on. */
export interface PauseChange {
  ms: number
  paused: boolean
}

/** A stretch in which email was paused; `to` is Infinity while it still is. */
export interface Pause {
  from: number
  to: number
}

/** The pauses a list of changes makes, oldest first. A change to what already holds, or with no readable time, makes none. */
export function pausesFrom(changes: readonly PauseChange[]): Pause[] {
  const out: Pause[] = []
  let from: number | null = null
  // A stable sort: two changes in one second keep the order they were given in.
  for (const c of changes.filter((x) => Number.isFinite(x.ms)).sort((a, b) => a.ms - b.ms)) {
    if (c.paused) from ??= c.ms
    else if (from !== null) {
      out.push({ from, to: c.ms })
      from = null
    }
  }
  if (from !== null) out.push({ from, to: Infinity })
  return out
}

/**
 * How far back from `now` a time may lie before `limitMs` of unpaused time has passed since it: `limitMs` itself when no
 * pause falls within it, and longer by each pause that does.
 */
export function ageLimitMs(pauses: readonly Pause[], now: number, limitMs: number): number {
  let limit = limitMs
  for (const pause of [...pauses].sort((a, b) => b.from - a.from)) {
    const to = Math.min(pause.to, now)
    if (to <= pause.from) continue
    // A pause that ended before the stretch counted so far is older than anything the limit reaches.
    if (to <= now - limit) break
    limit += to - pause.from
  }
  return limit
}
