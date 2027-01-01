// src/areas/registration/joinAndEnter.ts
//
// What carries a person from an event page to the checkout that adds their LCA membership (joinAndEnter, set on
// Admin's Site settings), and back: the choices they had made, and the event to return to after a membership bought
// on its own. Kept for the browser tab only. The server prices and checks everything again.
import { useEffect, useState } from 'react'
import { useJoinAndEnter } from '@/lib/siteSettings'
import { getHouseholdCheckoutInfo } from './api'
import type { PreviewChoice } from './householdPreview'

/** Choices by player: 'self' for the person signed in, else the child's id. */
export type JoinChoices = Record<string, PreviewChoice>

const choicesKey = (tournamentId: string) => `lca-join:${tournamentId}`
const RETURN_KEY = 'lca_return_event'

export function keepJoinChoices(tournamentId: string, choices: JoinChoices): void {
  try { sessionStorage.setItem(choicesKey(tournamentId), JSON.stringify(choices)) } catch { /* the checkout starts empty */ }
}

export function readJoinChoices(tournamentId: string): JoinChoices {
  try {
    const kept = JSON.parse(sessionStorage.getItem(choicesKey(tournamentId)) ?? '{}') as unknown
    return kept && typeof kept === 'object' ? (kept as JoinChoices) : {}
  } catch {
    return {}
  }
}

export function forgetJoinChoices(tournamentId: string): void {
  try { sessionStorage.removeItem(choicesKey(tournamentId)) } catch { /* nothing kept */ }
}

export interface ReturnEvent { path: string; name: string }

export function keepReturnEvent(event: ReturnEvent): void {
  try { sessionStorage.setItem(RETURN_KEY, JSON.stringify(event)) } catch { /* no way back is offered */ }
}

export function readReturnEvent(): ReturnEvent | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(RETURN_KEY) ?? 'null') as Partial<ReturnEvent> | null
    // Only an address of an event on this site is followed.
    return kept && typeof kept.name === 'string' && typeof kept.path === 'string' && /^\/tournaments\/[^/?#]+$/.test(kept.path)
      ? { path: kept.path, name: kept.name }
      : null
  } catch {
    return null
  }
}

/**
 * Whether the setting is on for this signed-in person, and whether the site asks a membership for every event. Off
 * until both have been read; the server refuses on its own either way.
 */
export function useMembershipAtEntry(tournamentId: string, signedIn: boolean): { on: boolean; forceAll: boolean } {
  const on = useJoinAndEnter() === true && signedIn
  const [forceAll, setForceAll] = useState(false)
  useEffect(() => {
    if (!on || !tournamentId) return
    let current = true
    getHouseholdCheckoutInfo(tournamentId)
      .then((info) => { if (current) setForceAll(info.membershipRequiredForAll) })
      .catch(() => { /* the event's own setting is used */ })
    return () => { current = false }
  }, [on, tournamentId])
  return { on, forceAll }
}
