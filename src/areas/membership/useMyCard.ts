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

function keep(value: Kept): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(value))
  } catch {
    // No storage: the card works without it.
  }
}

const isExpired = (card: MemberCardResponse, now: number) => Date.parse(card.expiresAt) <= now

export function useMyCard(enabled: boolean, memberId: string | null): MyCardState {
  const [state, setState] = useState<MyCardState>(() => {
    const kept = enabled && memberId ? readKept(memberId) : null
    return kept ? { kind: 'ready', card: kept.card, asOf: kept.at, stale: true, expired: isExpired(kept.card, Date.now()) } : { kind: 'loading' }
  })
  const had = useRef<Kept | null>(null)

  const run = useCallback(async () => {
    try {
      const card = await getMyCard()
      const kept = { at: Date.now(), card }
      had.current = kept
      keep(kept)
      setState({ kind: 'ready', card, asOf: kept.at, stale: false, expired: isExpired(card, kept.at) })
    } catch {
      const kept = had.current
      setState(kept ? { kind: 'ready', card: kept.card, asOf: kept.at, stale: true, expired: isExpired(kept.card, Date.now()) } : { kind: 'failed' })
    }
  }, [])
  const ask = useRef<() => void>(() => {})
  useEffect(() => {
    ask.current = () => void run()
  }, [run])

  useEffect(() => {
    if (!enabled || !memberId) return
    had.current = readKept(memberId)
    ask.current()
    const again = () => { if (document.visibilityState !== 'hidden') ask.current() }
    window.addEventListener('online', again)
    document.addEventListener('visibilitychange', again)
    return () => {
      window.removeEventListener('online', again)
      document.removeEventListener('visibilitychange', again)
    }
  }, [enabled, memberId])

  return state
}
