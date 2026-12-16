// The homepage's list rules, src/components/home/homeRows.ts: six Louisiana rows, the hero's event left out, and the champions band's 13 month rule.
import { describe, expect, it } from 'vitest'
import { upcomingRows, currentChampions, championsFresh } from '../../src/components/home/homeRows'
import type { UnifiedTournament } from '../../src/areas/events/clearinghouse'
import type { ApiChampion } from '../../src/areas/events/api'

const t = (id: string, start: string, state = 'LA', status = 'upcoming') => ({ id, start_date: start, state, status, name: id }) as UnifiedTournament
const c = (year: number, kind: ApiChampion['kind']) => ({ id: `${kind}${year}`, year, kind, title: 'T', champion: 'N' }) as ApiChampion

describe('upcomingRows', () => {
  it('keeps Louisiana only, soonest first, six at most, without the excluded event', () => {
    const list = ['h', 'a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id, i) => t(id, `2027-01-${String(10 - i).padStart(2, '0')}`))
    list.push(t('tx', '2027-01-01', 'TX'), t('done', '2027-01-01', 'LA', 'completed'))
    const rows = upcomingRows(list, ['h'])
    expect(rows).toHaveLength(6)
    expect(rows.map((r) => r.id)).toEqual(['g', 'f', 'e', 'd', 'c', 'b'])
  })
})
describe('champions', () => {
  it('takes the newest of each kind', () => {
    expect(currentChampions([c(2024, 'state'), c(2025, 'state'), c(2023, 'scholastic')]).map((r) => r.id)).toEqual(['state2025', 'scholastic2023'])
  })
  it('hides after 13 months from the title year end', () => {
    expect(championsFresh([c(2025, 'state')], new Date('2027-01-31T12:00:00Z'))).toBe(true)
    expect(championsFresh([c(2025, 'state')], new Date('2027-02-01T12:00:00Z'))).toBe(false)
    expect(championsFresh([], new Date())).toBe(false)
  })
})
