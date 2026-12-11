// The words and picks behind the homepage's Clubs, Champions and Membership bands.
import { describe, expect, it } from 'vitest'
import type { ApiClubListItem } from '@/areas/clubs/api'
import type { ApiChampion } from '@/areas/events/api'
import { clubCountWords, clubsHeading, decadeLinks, honourName, honourPortraits, MAP_PINS, MEMBERSHIP_BENEFITS, navTo, regionRows, REGION_ROW_ORDER } from '@/components/home/bandsData'
import { REGIONS } from '@/lib/regions'

const club = (id: string, city: string, region: string | null): ApiClubListItem => ({ id, name: `Club ${id}`, city, meeting_schedule: '', color: null, image_url: null, region })
const champ = (year: number, name: string, extra: Partial<ApiChampion> = {}): ApiChampion => ({
  id: `c-${year}-${name}`, year, title: 'Louisiana State Champion', champion: name, notes: null, tournament_id: null, tournament_name: null, kind: 'state', photo_url: `/p/${year}.jpg`, ...extra,
})

describe('club count words', () => {
  it('rounds down to a multiple of five with a plus', () => {
    expect(clubCountWords(25)).toBe('25+')
    expect(clubCountWords(29)).toBe('25+')
    expect(clubCountWords(30)).toBe('30+')
    expect(clubCountWords(5)).toBe('5+')
  })
  it('says the plain count under five and nothing when unknown', () => {
    expect(clubCountWords(3)).toBe('3')
    expect(clubCountWords(0)).toBeNull()
    expect(clubCountWords(null)).toBeNull()
  })
  it('makes the heading from it', () => {
    expect(clubsHeading(27)).toBe('25+ clubs, from Shreveport to Slidell')
    expect(clubsHeading(null)).toBe('Clubs, from Shreveport to Slidell')
  })
})

describe('region rows', () => {
  it('lists the five regions once each, in the spec order', () => {
    expect([...REGION_ROW_ORDER].sort()).toEqual([...REGIONS].sort())
    expect(regionRows(null).map((r) => r.region)).toEqual([...REGION_ROW_ORDER])
  })
  it('shows the spec towns with no club list', () => {
    expect(regionRows(null)[0]).toEqual({ region: 'North Louisiana', towns: 'Shreveport, Monroe, Ruston' })
  })
  it('takes towns from the clubs, most clubs first, then by name, five at most', () => {
    const rows = regionRows([
      club('1', 'Monroe', 'North Louisiana'), club('2', 'Shreveport', 'North Louisiana'), club('3', 'Shreveport', 'North Louisiana'),
      club('4', 'Ruston', 'North Louisiana'), club('5', 'Bastrop', 'North Louisiana'), club('6', 'Minden', 'North Louisiana'), club('7', 'Arcadia', 'North Louisiana'),
      club('8', 'Houma', 'Lafayette / South Central'),
    ])
    expect(rows[0].towns).toBe('Shreveport, Arcadia, Bastrop, Minden, Monroe')
    expect(rows.find((r) => r.region === 'Lafayette / South Central')?.towns).toBe('Houma')
    expect(rows.find((r) => r.region === 'Baton Rouge / East Central')?.towns).toBe('Baton Rouge, Gonzales')
  })
})

describe('the map', () => {
  it('has the eight towns of the spec', () => {
    expect(MAP_PINS.map((p) => p.town)).toEqual(['Shreveport', 'Ruston', 'Monroe', 'Lake Charles', 'Lafayette', 'Baton Rouge', 'New Orleans', 'Slidell'])
  })
})

describe('honour roll portraits', () => {
  const rows = [champ(2026, 'Dr. Robert Forney'), champ(2025, 'Nicholas Matta', { notes: 'FIDE Master' }), champ(2024, 'Nicholas Matta'), champ(1967, 'Jude Acers'), champ(1923, 'Carlos Torre Repetto'), champ(2025, 'Kid', { kind: 'scholastic', id: 'k' })]
  it('is the newest two state champions, then 1967 and 1923', () => {
    expect(honourPortraits(rows).map((p) => [p.year, p.name])).toEqual([[2026, 'Dr. Robert Forney'], [2025, 'Nicholas Matta, FM'], [1967, 'Jude Acers'], [1923, 'Carlos Torre Repetto']])
  })
  it('leaves a missing pick out and never invents one', () => {
    expect(honourPortraits(rows.filter((r) => r.year !== 1923))).toHaveLength(3)
    expect(honourPortraits([])).toEqual([])
  })
  it('does not repeat a pick that is already one of the newest two', () => {
    expect(honourPortraits([champ(1967, 'Jude Acers'), champ(1923, 'Carlos Torre Repetto')]).map((p) => p.year)).toEqual([1967, 1923])
  })
  it('adds FM only for a FIDE Master note', () => {
    expect(honourName({ champion: 'A', notes: 'FIDE Master' })).toBe('A, FM')
    expect(honourName({ champion: 'A', notes: null })).toBe('A')
  })
})

describe('decade links', () => {
  const rows = [champ(2026, 'A'), champ(2015, 'B'), champ(1987, 'C'), champ(1955, 'D'), champ(1944, 'E'), champ(1923, 'F')]
  it('runs from the newest decade down to the 1950s, then Earlier', () => {
    expect(decadeLinks(rows).map((d) => d.label)).toEqual(['2020s', '2010s', '1980s', '1950s', 'Earlier'])
  })
  it('points Earlier at the newest decade before 1950 and each decade at its heading', () => {
    const links = decadeLinks(rows)
    expect(links[0].anchor).toBe('state-2020s')
    expect(links[links.length - 1].anchor).toBe('state-1940s')
  })
  it('places a person in the decade of their latest win, as the champions page does', () => {
    expect(decadeLinks([champ(2026, 'A'), champ(2014, 'A'), champ(2012, 'B')]).map((d) => d.label)).toEqual(['2020s', '2010s'])
    expect(decadeLinks([champ(2026, 'A'), champ(1995, 'A')]).map((d) => d.label)).toEqual(['2020s'])
  })
  it('is empty with no state champions', () => {
    expect(decadeLinks([champ(2025, 'K', { kind: 'scholastic' })])).toEqual([])
  })
})

describe('links and copy', () => {
  it('takes addresses from the nav model', () => {
    expect(navTo('clubMap')).toBe('/clubs#map')
    expect(navTo('membership')).toBe('/membership')
  })
  it('lists the six benefits of the spec and mentions no card', () => {
    expect(MEMBERSHIP_BENEFITS).toHaveLength(6)
    expect(MEMBERSHIP_BENEFITS).toContain('A vote in LCA board elections')
    expect(MEMBERSHIP_BENEFITS).toContain('Keep scholastic chess growing')
    expect(MEMBERSHIP_BENEFITS.join(' ')).not.toMatch(/\bcards?\b|print|mailed|discount/i)
  })
})
