// src/components/home/useTrustChoice.ts
//
// The right half of the trust strip's choice for the page: the pure rule (trustRule.ts) fed the page's own calendar, plus
// the finished LCA events read once from the results index (GET /api/results, which the Results page already uses) and
// only when rule 1 does not hold, since nothing else needs them. The join line is left out for someone who is already a
// member, by the rule the header's Join slot follows.
import { useContext, useEffect, useState } from 'react'
import { getResults } from '@/areas/events/api'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { AuthContext } from '@/contexts/auth-context'
import { joinSlotOf } from '@/components/layout/headerParts'
import { centralDay } from '@domain/events/discovery'
import { chooseTrustRight, type FinishedEvent, type TrustChoice } from '@/components/home/trustRule'
import { sampleInput } from '@/components/home/trustRuleSamples'

/** What the strip is given: the page's calendar, the featured event, the clock, and, only for looking at a rule, which one to show. */
export interface TrustSideData {
  events: readonly UnifiedTournament[] | undefined
  featured: UnifiedTournament | null
  now: number
  force?: 1 | 2 | 3 | 4
}

/** The finished events from the results index: the newest year's, and the year before it in the first two weeks of January. */
function useFinishedEvents(enabled: boolean, now: number): readonly FinishedEvent[] | null {
  const [found, setFound] = useState<readonly FinishedEvent[] | null>(null)
  useEffect(() => {
    if (!enabled) return
    let live = true
    const today = centralDay(now)
    const earlyJanuary = today.slice(5, 7) === '01' && Number(today.slice(8, 10)) <= 14
    const asks = [getResults()]
    if (earlyJanuary) asks.push(getResults({ year: Number(today.slice(0, 4)) - 1 }))
    Promise.all(asks)
      .then((all) => { if (live) setFound(all.flatMap((r) => r.events)) })
      .catch(() => undefined)
    return () => { live = false }
  }, [enabled, now])
  return found
}

export interface TrustHalf {
  choice: TrustChoice
  /** For the Join line: the header's slot, 'joinLca' or 'renew'. */
  slot: 'joinLca' | 'renew'
}

/** The content for the right half, or null when there is nothing to say (a member who needs no Join line). */
export function useTrustChoice(side: TrustSideData | undefined): TrustHalf | null {
  const auth = useContext(AuthContext)
  const forced = side?.force ? sampleInput(side.force, side.featured, side.now) : null
  const base = side ? { events: side.events, featured: side.featured, now: side.now } : null
  const needResults = !!side && !forced && base !== null && chooseTrustRight({ ...base, results: null }).rule !== 1
  const results = useFinishedEvents(needResults, side?.now ?? 0)
  if (!side || !base) return null
  const choice = forced ? chooseTrustRight(forced) : chooseTrustRight({ ...base, results })
  const slot = auth?.user ? joinSlotOf(auth) : 'joinLca'
  if (choice.rule === 4 && slot === null) return null
  return { choice, slot: slot ?? 'joinLca' }
}
