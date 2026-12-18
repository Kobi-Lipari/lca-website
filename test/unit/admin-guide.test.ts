// The words of the admin guide (src/areas/admin/adminGuide.ts), held to the site's copy rules so an edit cannot break them:
// every screen has an entry with its three parts, the order and the addresses cover every entry, the first sentence is one
// sentence, and no part uses "&", a dash inside a sentence, or "USCF".
import { describe, expect, it } from 'vitest'
import { ADMIN_GUIDE, GUIDE_ORDER, GUIDE_PATH, guideFor, type GuideId } from '@/areas/admin/adminGuide'
import { homeGroups } from '@/areas/admin/adminGroups'

const IDS = Object.keys(ADMIN_GUIDE) as GuideId[]

describe('the admin guide', () => {
  it('lists every entry once, in an order and with an address', () => {
    expect([...GUIDE_ORDER].sort()).toEqual([...IDS].sort())
    expect(new Set(GUIDE_ORDER).size).toBe(GUIDE_ORDER.length)
    expect(Object.keys(GUIDE_PATH).sort()).toEqual([...IDS].sort())
  })

  it('has an entry for every row of the grouped sidebar, but the guide\'s own', () => {
    const rows = homeGroups('Email', true, true, true, true, true).flatMap((g) => g.items.map((i) => i.id)).filter((id) => id !== 'guide')
    for (const id of rows) expect(guideFor(id), `${id} has an entry`).toBeDefined()
  })

  it.each(IDS)('%s: three short parts, plain words', (id) => {
    const e = ADMIN_GUIDE[id]
    for (const part of [e.about, e.when, e.check]) {
      expect(part.length).toBeGreaterThan(20)
      expect(part.length).toBeLessThan(330)
      expect(part).not.toMatch(/&/)
      expect(part).not.toMatch(/\bUSCF\b/)
      expect(part).not.toMatch(/[\u2013\u2014]| - /)
      expect(part.endsWith('.')).toBe(true)
    }
    // The first part is one sentence, which the page shows under its title.
    expect(e.about.slice(0, -1)).not.toMatch(/[.!?] /)
    expect(e.title).not.toMatch(/&/)
  })

  it('has no entry for an unknown screen', () => {
    expect(guideFor('nope')).toBeUndefined()
    expect(guideFor('constructor')).toBeUndefined()
  })
})
