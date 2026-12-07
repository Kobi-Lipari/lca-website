// test/unit/mail-same-name-hints.test.ts
//
// The same-name hint (domain/mail/sameNameHints.ts): each address of a same-name group cut one character past the
// longest start it shares with any other in the group, lowercased, at least one character, never the @ or past it,
// then "•••"; an address given twice, words with no part of it. Every address here is made up.
import { describe, expect, it } from 'vitest'
import { HINT_MORE, SAME_EMAIL_HINT, sameNameHints } from '@domain/mail/sameNameHints'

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

  it('stops before the @ when the difference lies only after it, so never shows the domain', () => {
    expect(sameNameHints(['jo@example.org', 'jo@example.com'])).toEqual(['jo•••', 'jo•••'])
  })

  it('stops before the @ where one address is the start of another, so never shows the whole shorter one', () => {
    expect(sameNameHints(['ann@example.org', 'ann@example.org.sample'])).toEqual(['ann•••', 'ann•••'])
  })

  it('gives addresses that differ only at the end of the part before the @ that part whole, and no more', () => {
    expect(sameNameHints(['player1@example.org', 'player2@example.org'])).toEqual(['player1•••', 'player2•••'])
  })

  it('gives an address given twice, in any case or spacing, words with no part of it, and the others their start', () => {
    expect(sameNameHints(['pat@example.org', ' PAT@example.org', 'sam@example.org'])).toEqual([SAME_EMAIL_HINT, SAME_EMAIL_HINT, 's•••'])
    expect(SAME_EMAIL_HINT).not.toContain('@')
  })

  it('never holds an @ or a whole address, and gives none for an address with nothing before its @', () => {
    const groups = [
      ['a@example.org', 'a@example.org.sample', 'a@example.com'],
      ['long.name@example.org', 'long.name@example.org', 'long.nam@example.org'],
      ['solo', 'solo2', 'x@example.org'],
    ]
    for (const group of groups) {
      for (const [at, hint] of sameNameHints(group).entries()) {
        expect(hint, group[at]).not.toContain('@')
        expect(hint, group[at]).not.toBe(`${group[at]}${HINT_MORE}`)
      }
    }
    expect(sameNameHints(['@example.org', 'b@example.org'])).toEqual([null, 'b•••'])
  })

  it('compares case blind, and gives at least one character', () => {
    expect(sameNameHints(['A.one@Example.org', 'b.two@example.org'])).toEqual(['a•••', 'b•••'])
    for (const hint of sameNameHints(['x@example.org', 'y@example.org'])) expect(hint.length).toBeGreaterThan(HINT_MORE.length)
  })
})
