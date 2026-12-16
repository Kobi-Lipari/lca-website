// The region of an event's town (domain/events/eventRegions.ts): a table of towns by region, read the way the
// parish rules place them, and the address words for the five regions. Every name is made up apart from towns.
import { describe, expect, it } from 'vitest'
import { REGIONS } from '@domain/clubs/regions'
import { regionFromSlug, regionOfTown, regionSlug, sameTown } from '@domain/events/eventRegions'

describe('regionOfTown', () => {
  it.each([
    ['New Orleans', 'New Orleans Metro'],
    ['Slidell', 'New Orleans Metro'],
    ['Baton Rouge', 'Baton Rouge / East Central'],
    ['Gonzales', 'Baton Rouge / East Central'],
    ['Lafayette', 'Lafayette / South Central'],
    ['Lake Charles', 'Lake Charles / Southwestern'],
    ['DeRidder', 'Lake Charles / Southwestern'],
    ['Shreveport', 'North Louisiana'],
    ['West Monroe', 'North Louisiana'],
    [' ruston ', 'North Louisiana'],
  ])('puts %s in %s', (town, region) => {
    expect(regionOfTown(town)).toBe(region)
  })
  it('has no region for an unlisted town, or none given', () => {
    expect(regionOfTown('Nowhereville')).toBeNull()
    expect(regionOfTown('')).toBeNull()
    expect(regionOfTown(null)).toBeNull()
  })
})

describe('the address words', () => {
  it('give each region its own word and read each back', () => {
    const slugs = REGIONS.map(regionSlug)
    expect(new Set(slugs).size).toBe(REGIONS.length)
    expect(slugs).toContain('north-louisiana')
    expect(slugs).toContain('baton-rouge-east-central')
    for (const r of REGIONS) expect(regionFromSlug(regionSlug(r))).toBe(r)
  })
  it('read an unknown or empty word as no region', () => {
    expect(regionFromSlug('mars')).toBeNull()
    expect(regionFromSlug('')).toBeNull()
    expect(regionFromSlug(null)).toBeNull()
    expect(regionFromSlug(' NORTH-LOUISIANA ')).toBe('North Louisiana')
  })
})

describe('sameTown', () => {
  it('ignores case and spaces, and never matches nothing with nothing', () => {
    expect(sameTown('Baton Rouge', ' baton  rouge')).toBe(true)
    expect(sameTown('', '')).toBe(false)
    expect(sameTown(null, 'Monroe')).toBe(false)
  })
})
