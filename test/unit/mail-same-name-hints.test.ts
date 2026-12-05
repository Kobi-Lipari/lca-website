// test/unit/mail-same-name-hints.test.ts
//
// The same-name hint (domain/mail/sameNameHints.ts): each address of a same-name group cut one character past the
// longest start it shares with any other in the group, lowercased, at least one character, then "•••"; an address that
// is the start of another kept whole, then "•••". Every address here is made up.
import { describe, expect, it } from 'vitest'
import { HINT_MORE, sameNameHints } from '@domain/mail/sameNameHints'

describe('the same-name hint', () => {
  it('tells two apart at the first character where they differ', () => {
    expect(sameNameHints(['pat.lee@example.com', 'pat.l2@example.org'])).toEqual(['pat.le•••', 'pat.l2•••'])
  })

  it('gives each of three the shortest start no other shares', () => {
    expect(sameNameHints(['sam.one@example.org', 'sam.two@example.org', 'sam.tess@example.com'])).toEqual(['sam.o•••', 'sam.tw•••', 'sam.te•••'])
  })

  it('reads a long shared start to its end', () => {
    expect(sameNameHints(['chesslover.team.lafayette1@example.org', 'chesslover.team.lafayette2@example.org'])).toEqual([
      'chesslover.team.lafayette1•••',
      'chesslover.team.lafayette2•••',
    ])
  })

  it('reaches past the @ when the difference lies only there', () => {
    expect(sameNameHints(['jo@example.org', 'jo@example.com'])).toEqual(['jo@example.o•••', 'jo@example.c•••'])
  })

  it('keeps an address that is the start of another whole, then the mark', () => {
    expect(sameNameHints(['ann@example.org', 'ann@example.org.sample'])).toEqual(['ann@example.org•••', 'ann@example.org.•••'])
  })

  it('compares case blind, and gives at least one character', () => {
    expect(sameNameHints(['A.one@Example.org', 'b.two@example.org'])).toEqual(['a•••', 'b•••'])
    for (const hint of sameNameHints(['x@example.org', 'y@example.org'])) expect(hint.length).toBeGreaterThan(HINT_MORE.length)
  })
})
