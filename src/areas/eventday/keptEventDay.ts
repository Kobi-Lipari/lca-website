// src/areas/eventday/keptEventDay.ts
//
// The last answer the event-day card had, kept in this tab's session storage so
// a reload with no signal still shows it. Session storage, not local, so a
// shared computer holds nothing once the tab is closed; and sign-out forgets it
// (AuthContext), so the next person to sign in on the same tab never sees the
// last one's children. In its own small file, so sign-out loads none of the card.
import type { EventModeResponse } from '@domain/contracts/eventMode'

const KEPT_KEY = 'lca.eventDay.kept'

export interface KeptEventDay {
  readonly at: number
  readonly data: EventModeResponse
}

export function readKeptEventDay(): KeptEventDay | null {
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(KEPT_KEY) ?? 'null') as KeptEventDay | null
    return parsed && typeof parsed.at === 'number' && parsed.data && Array.isArray(parsed.data.items) ? parsed : null
  } catch {
    return null
  }
}

/** Keeps an answer, or with null forgets the one kept: on "nothing today", and on sign-out. */
export function keepEventDay(kept: KeptEventDay | null): void {
  try {
    if (kept) window.sessionStorage.setItem(KEPT_KEY, JSON.stringify(kept))
    else window.sessionStorage.removeItem(KEPT_KEY)
  } catch {
    // Storage refused: the card simply has no earlier answer to fall back on.
  }
}
