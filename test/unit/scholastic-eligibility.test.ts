// An event marked Scholastic only by who it is open to (its eligibility) is still a scholastic event: on the
// Scholastic page, in the Scholastic filters and tags, and as the one type the Tournaments list gives it.
import { describe, expect, it } from 'vitest'
import { isScholasticTournament } from '@/areas/events/scholastic'
import { scholasticEvents } from '@/areas/events/scholasticEvents'
import { eventTags } from '@/components/home/eventWords'
import { filterRows } from '@/components/home/homeRows'
import { isScholasticRow } from '@/areas/events/components/discovery/pageQuery'
import { eventType } from '@domain/events/discovery'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'

const EVENT = { id: 'q', name: 'Invitational Qualifier', source: 'lca', is_lca: 1, start_date: '2027-01-09', state: 'LA', eligibility: 'Scholastic', sections: [] } as unknown as UnifiedTournament

describe('an event whose eligibility says it is for students', () => {
  it('counts as scholastic', () => {
    expect(isScholasticTournament(EVENT.name, [], 'Scholastic')).toBe(true)
    expect(isScholasticTournament(EVENT.name, [], 'K-12 only')).toBe(true)
    expect(isScholasticTournament(EVENT.name, [], 'Open to all')).toBe(false)
    expect(isScholasticTournament(EVENT.name, [], 'All ages')).toBe(false)
  })

  it('is on the Scholastic page, in the Scholastic filter and tagged in lists', () => {
    expect(scholasticEvents([EVENT]).map((e) => e.id)).toEqual(['q'])
    expect(filterRows([EVENT], 'scholastic').map((e) => e.id)).toEqual(['q'])
    expect(eventTags(EVENT)).toEqual(['Scholastic'])
    expect(isScholasticRow({ name: EVENT.name, type: 'classical', eligibility: 'Scholastic' })).toBe(true)
  })

  it('is given the scholastic type', () => {
    expect(eventType({ name: EVENT.name, eligibility: 'Scholastic' })).toBe('scholastic')
    expect(eventType({ name: EVENT.name, eligibility: 'Open to all' })).toBe('classical')
  })
})
