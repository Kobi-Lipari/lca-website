// test/unit/share-slug.test.ts
//
// A shared game's slug (WS15): 16 random characters from
// crypto.getRandomValues, from an alphabet of 32 that leaves out l, o, 0 and
// 1, with no names in it, and a different slug each time.
import { describe, expect, it, vi } from 'vitest'
import { newShareSlug, SHARE_SLUG_ALPHABET, SHARE_SLUG_LENGTH, SHARE_SLUG_PATTERN } from '../../domain/scanner/shareSlug'

describe('newShareSlug', () => {
  it('is 16 characters from the 32 that do not read alike', () => {
    expect(SHARE_SLUG_LENGTH).toBe(16)
    expect(SHARE_SLUG_ALPHABET).toHaveLength(32)
    expect(new Set(SHARE_SLUG_ALPHABET).size).toBe(32)
    expect(SHARE_SLUG_ALPHABET).not.toMatch(/[lo01]/)
    for (let i = 0; i < 200; i++) {
      const slug = newShareSlug()
      expect(slug).toHaveLength(16)
      expect(slug).toMatch(SHARE_SLUG_PATTERN)
    }
  })

  it('draws its bytes from crypto.getRandomValues', () => {
    const spy = vi.spyOn(crypto, 'getRandomValues')
    newShareSlug()
    expect(spy).toHaveBeenCalledTimes(1)
    expect((spy.mock.calls[0][0] as Uint8Array).length).toBe(16)
    spy.mockRestore()
  })

  it('maps every byte value evenly, so no character is favoured', () => {
    const counts = new Map<string, number>()
    for (let start = 0; start < 256; start += 16) {
      const slug = newShareSlug((bytes) => bytes.map((_, i) => start + i))
      for (const ch of slug) counts.set(ch, (counts.get(ch) ?? 0) + 1)
    }
    expect([...counts.values()].every((n) => n === 8)).toBe(true)
  })

  it('carries no name: it is made from random bytes alone, whatever the game holds', () => {
    // The function takes nothing but its bytes, so a name cannot reach the slug.
    expect(newShareSlug.length).toBe(0)
    expect(newShareSlug(() => new Uint8Array(16))).toBe('a'.repeat(16))
  })

  it('is different each time', () => {
    const slugs = new Set(Array.from({ length: 1000 }, () => newShareSlug()))
    expect(slugs.size).toBe(1000)
  })
})
