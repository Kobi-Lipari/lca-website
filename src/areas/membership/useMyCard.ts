// src/areas/membership/useMyCard.ts
//
// The signed member card (memberCardQr): asks GET /api/me/card when the page
// opens, again when the tab returns to view or the connection comes back, and
// keeps the last good answer in this browser (local storage, read and written
// inside try/catch; the card works without it) so a card already on the phone
// still draws with no signal. A failed ask never blanks the card. The copy is
// the member's own card and token, keyed by their id; the token is good for 24
// hours and the check-in refuses it after that, so a stale copy says when it
// is from and that it needs a connection.
import { useCallback, useEffect, useRef, useState } from 'react'
import { getMyCard, type MemberCardResponse } from './cardApi'

const KEY = 'lca.memberCard.v1'

interface Kept {
  readonly at: number
  readonly card: MemberCardResponse
}

export type MyCardState =
  | { kind: 'loading' }
  | { kind: 'ready'; card: MemberCardResponse; /** When this copy was read. */ asOf: number; /** True while the last ask failed and this is the earlier copy. */ stale: boolean; /** True once the token's own expiry has passed. */ expired: boolean }
  | { kind: 'failed' }

function readKept(memberId: string | null): Kept | null {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Kept | null
    const card = parsed?.card
    if (!parsed || typeof parsed.at !== 'number' || !card || typeof card.token !== 'string' || typeof card.memberId !== 'string') return null
    return card.memberId === memberId ? parsed : null
  } catch {
    return null
  }
}

/** Forgets the stored copy: on sign-out, and whenever the signed-in member is not the one it was made for. */
export function clearKeptCard(): void {
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    // No storage: nothing was kept.
  }
}

function keep(value: Kept): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(value))
  } catch {
    // No storage: the card works without it.
  }
}

const isExpired = (card: MemberCardResponse, now: number) => Date.parse(card.expiresAt) <= now

function initial(enabled: boolean, memberId: string | null): MyCardState {
  const kept = enabled && memberId ? readKept(memberId) : null
  return kept ? { kind: 'ready', card: kept.card, asOf: kept.at, stale: true, expired: isExpired(kept.card, Date.now()) } : { kind: 'loading' }
}

export function useMyCard(enabled: boolean, memberId: string | null): MyCardState {
  // The state is kept with the member it is for: when the signed-in member changes (sign-in switch, My LCA's view as another member
  // starting or ending), what was held for the other one is never shown, not even for a frame.
  const [held, setHeld] = useState<{ id: string | null; state: MyCardState }>(() => ({ id: memberId, state: initial(enabled, memberId) }))
  const had = useRef<Kept | null>(null)
  const current = useRef<string | null>(memberId)

  const run = useCallback(async (forId: string) => {
    const put = (state: MyCardState) => { if (current.current === forId) setHeld({ id: forId, state }) }
    try {
      const card = await getMyCard()
      if (card.memberId !== forId) return
      const kept = { at: Date.now(), card }
      had.current = kept
      keep(kept)
      put({ kind: 'ready', card, asOf: kept.at, stale: false, expired: isExpired(card, kept.at) })
    } catch {
      const kept = had.current
      put(kept ? { kind: 'ready', card: kept.card, asOf: kept.at, stale: true, expired: isExpired(kept.card, Date.now()) } : { kind: 'failed' })
    }
  }, [])
  const ask = useRef<(forId: string) => void>(() => {})
  useEffect(() => {
    ask.current = (forId) => void run(forId)
  }, [run])

  useEffect(() => {
    current.current = memberId
    if (!enabled || !memberId) return
    // A copy made for another member goes: it is not read again and is not left on the device.
    had.current = readKept(memberId)
    if (!had.current) clearKeptCard()
    ask.current(memberId)
    const again = () => { if (document.visibilityState !== 'hidden') ask.current(memberId) }
    window.addEventListener('online', again)
    document.addEventListener('visibilitychange', again)
    return () => {
      current.current = null
      window.removeEventListener('online', again)
      document.removeEventListener('visibilitychange', again)
    }
  }, [enabled, memberId])

  return held.id === memberId ? held.state : initial(enabled, memberId)
}
