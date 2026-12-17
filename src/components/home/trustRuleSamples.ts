// src/components/home/trustRuleSamples.ts
//
// Stand-in events so each of the four trust strip contents can be looked at (?trustRule=1 to 4 on the home page, read only
// while heroLook is on, so the page as it ships never reads it). They are made up, named "Sample", and go through the same
// function as the real calendar.
import { addDays, centralDay } from '@domain/events/discovery'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import type { FinishedEvent, TrustInput } from '@/components/home/trustRule'

const event = (id: string, name: string, day: string, lca: boolean): UnifiedTournament => ({
  id, name, start_date: day, end_date: null, organizer: null, city: 'New Orleans', state: 'LA', venue: null, rating_system: null,
  eligibility: null, contact: null, link: lca ? null : 'https://example.org/sample', is_lca: lca ? 1 : 0, source: lca ? 'lca' : 'clearinghouse', sections: [],
})

export function sampleInput(rule: 1 | 2 | 3 | 4, featured: UnifiedTournament | null, now: number): TrustInput {
  const today = centralDay(now)
  const [y, m] = today.split('-').map(Number)
  const lastDay = `${y}-${String(m).padStart(2, '0')}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`
  const day = (i: number) => { const d = addDays(today, i); return d <= lastDay ? d : lastDay }
  if (rule === 1) {
    const many = Array.from({ length: 11 }, (_, i) => event(`sample-${i}`, `Sample LCA event ${i + 1}`, day(i), true))
    return { events: many, featured, results: null, now }
  }
  if (rule === 2) {
    const done: FinishedEvent = { id: 'sample-results', name: 'Sample Winter Open', date: addDays(today, -5), end_date: addDays(today, -4) }
    return { events: featured ? [featured] : [], featured, results: [done], now }
  }
  if (rule === 3) {
    const rows = [event('sample-a', 'Sample Scholastic', addDays(today, 3), true), event('sample-b', 'Sample Blitz Night', addDays(today, 6), false), event('sample-c', 'Sample Bayou Classic', addDays(today, 9), false)]
    return { events: [...(featured ? [featured] : []), ...rows], featured, results: null, now }
  }
  return { events: featured ? [featured] : [], featured, results: null, now }
}
