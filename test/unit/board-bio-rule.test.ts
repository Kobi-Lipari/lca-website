// test/unit/board-bio-rule.test.ts
//
// The one rule for a Board page bio (domain/members/boardBio.ts), read by the
// server and by both boxes that edit it: trimmed, empty is none, and over
// BOARD_BIO_MAX characters is refused in words, never cut short.
import { describe, expect, it } from 'vitest'
import { BOARD_BIO_MAX, BOARD_BIO_TOO_LONG, cleanBoardBio } from '../../domain/members/boardBio'

describe('cleanBoardBio', () => {
  it('trims the bio and keeps its words', () => {
    expect(cleanBoardBio('  Plays on Saturdays.\n')).toEqual({ bio: 'Plays on Saturdays.' })
  })
  it('gives null for nothing, an empty string or spaces alone', () => {
    expect(cleanBoardBio(null)).toEqual({ bio: null })
    expect(cleanBoardBio(undefined)).toEqual({ bio: null })
    expect(cleanBoardBio('   ')).toEqual({ bio: null })
  })
  it('keeps a bio of exactly the limit, counted after the trim, and refuses one character more', () => {
    expect(cleanBoardBio(` ${'x'.repeat(BOARD_BIO_MAX)} `)).toEqual({ bio: 'x'.repeat(BOARD_BIO_MAX) })
    expect(cleanBoardBio('x'.repeat(BOARD_BIO_MAX + 1))).toEqual({ problem: BOARD_BIO_TOO_LONG })
    expect(BOARD_BIO_TOO_LONG).toBe('A bio can be up to 400 characters. Make it shorter and save again.')
  })
})
