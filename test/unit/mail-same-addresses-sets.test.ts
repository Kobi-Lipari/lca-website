// test/unit/mail-same-addresses-sets.test.ts
//
// sameAddresses in functions/utils/mail/schedule.ts compares two lists of
// addresses as sets: the same addresses in any order, and a list that repeats
// an address never matches a different list. Case is as the code already
// treats it: typedAddresses in functions/utils/admin/campaigns.ts trims and
// lowercases each typed address once, as it comes in, and sameAddresses then
// compares the stored forms exactly. The club pages switch (CLUB_PAGES_ON)
// changes none of it, so each case runs with the switch on and off, set
// through a getter on a mock of its module. Every address is plainly made up.
import { afterEach, describe, expect, it, vi } from 'vitest'

const flags = vi.hoisted(() => ({ pagesOn: false }))
vi.mock('../../functions/utils/clubs/pages', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/clubs/pages')>()
  return {
    ...real,
    get CLUB_PAGES_ON() {
      return flags.pagesOn
    },
  }
})

const { sameAddresses } = await import('../../functions/utils/mail/schedule')
const { typedAddresses } = await import('../../functions/utils/admin/campaigns')

afterEach(() => {
  flags.pagesOn = false
})

/** The same list in a fixed, made-up shuffled order, so a run is the same each time. */
function shuffled<T>(list: readonly T[]): T[] {
  const out = [...list]
  let seed = 7
  for (let i = out.length - 1; i > 0; i--) {
    seed = (seed * 48271) % 2147483647
    const j = seed % (i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

const typed = (raw: string[]) => {
  const answer = typedAddresses(raw, 5000)
  if ('error' in answer) throw new Error(answer.error)
  return answer.extras
}

for (const on of [false, true]) {
  describe(`sameAddresses with the club pages ${on ? 'on' : 'off'}`, () => {
    it('is true for the same addresses in any order', () => {
      flags.pagesOn = on
      const a = 'player.one@example.org'
      const b = 'player.two@example.org'
      const c = 'parent.one@example.net'
      expect(sameAddresses([a, b, c], [b, c, a])).toBe(true)
      expect(sameAddresses([a, b, c], [c, b, a])).toBe(true)
      expect(sameAddresses([], [])).toBe(true)
    })

    it('is false when one address differs, is missing or is repeated in place of another', () => {
      flags.pagesOn = on
      const a = 'player.one@example.org'
      const b = 'player.two@example.org'
      expect(sameAddresses([a, b], [a])).toBe(false)
      expect(sameAddresses([a], [])).toBe(false)
      expect(sameAddresses([a, a], [a, b])).toBe(false)
      expect(sameAddresses([b, a], [a, 'player.three@example.org'])).toBe(false)
    })

    it('compares case as the code treats it: typed addresses are lowercased on the way in, then compared exactly', () => {
      flags.pagesOn = on
      const stored = typed(['player.one@example.org', 'player.two@example.org'])
      expect(sameAddresses(typed([' Player.Two@Example.ORG', 'PLAYER.ONE@example.org']), stored)).toBe(true)
      expect(sameAddresses(['Player.One@Example.org'], ['player.one@example.org'])).toBe(false)
    })

    it('compares 1,000 addresses each side, in any order, in well under a second', () => {
      flags.pagesOn = on
      const many = Array.from({ length: 1000 }, (_, i) => `player.${i}@example.org`)
      const other = shuffled(many)
      expect(other).not.toEqual(many)
      const start = performance.now()
      expect(sameAddresses(many, other)).toBe(true)
      expect(sameAddresses(other, many)).toBe(true)
      expect(sameAddresses(many, [...other.slice(1), 'player.other@example.org'])).toBe(false)
      expect(sameAddresses(many, [...other.slice(1), other[1]])).toBe(false)
      expect(performance.now() - start).toBeLessThan(250)
    })
  })
}
