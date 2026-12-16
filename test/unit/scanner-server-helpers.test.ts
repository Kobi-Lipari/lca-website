// test/unit/scanner-server-helpers.test.ts
//
// The small pure parts of the scanner's server (WS15): the PGN check that
// refuses a game that does not replay as legal moves, what a draft takes
// from the header the reading copied off the sheet, and how names on a sheet
// are set against the names in the pairings. Every name here is made up.
import { describe, expect, it } from 'vitest'
import { replayPgn } from '../../domain/scanner/pgn'
import { playedOnOf, sheetResultOf, wholeNumberOf } from '../../domain/scanner/sheetHeader'
import { nameScore, nameWords, ownerIn } from '../../functions/utils/scan/match'
import { STAGE_WORDS, WORDS } from '../../domain/scanner/words'

describe('replayPgn', () => {
  it('takes a legal game, with its final position and its moves as the sheet numbers them', () => {
    const replay = replayPgn('[Event "Example Open"]\n[White "Player One"]\n[Black "Player Two"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 1-0')
    expect(replay).toEqual({ ok: true, finalFen: 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3', plies: 5, moveCount: 3 })
  })

  it('refuses an illegal move, an empty PGN, a PGN with no moves and one far too long', () => {
    expect(replayPgn('1. e4 e5 2. Ke3 Nc6 *')).toMatchObject({ ok: false })
    expect(replayPgn('   ')).toMatchObject({ ok: false })
    expect(replayPgn('[Event "Example Open"]\n\n*')).toMatchObject({ ok: false })
    expect(replayPgn(`1. e4 e5 ${' '.repeat(20_001)}`)).toMatchObject({ ok: false })
  })
})

describe('the sheet header', () => {
  it('reads the result written on the sheet, a draw as 1/2-1/2', () => {
    expect(sheetResultOf('1-0')).toBe('1-0')
    expect(sheetResultOf(' 0 - 1 ')).toBe('0-1')
    expect(sheetResultOf('½-½')).toBe('1/2-1/2')
    expect(sheetResultOf('1/2-1/2')).toBe('1/2-1/2')
    expect(sheetResultOf('White won')).toBeNull()
    expect(sheetResultOf(undefined)).toBeNull()
  })

  it('reads a round, a board and a rating only when written as a whole number within bounds', () => {
    expect(wholeNumberOf('4', 1, 999)).toBe(4)
    expect(wholeNumberOf('R4', 1, 999)).toBeNull()
    expect(wholeNumberOf('0', 1, 999)).toBeNull()
    expect(wholeNumberOf('1850', 0, 3500)).toBe(1850)
    expect(wholeNumberOf('1850P', 0, 3500)).toBeNull()
  })

  it('reads a date written plainly, and nothing that is not a real day', () => {
    expect(playedOnOf('2026-10-24')).toBe('2026-10-24')
    expect(playedOnOf('10/24/2026')).toBe('2026-10-24')
    expect(playedOnOf('10/24/26')).toBe('2026-10-24')
    expect(playedOnOf('2/30/2026')).toBeNull()
    expect(playedOnOf('Oct 24')).toBeNull()
  })
})

describe('matching names to the pairings', () => {
  it('reads names in any order, case and punctuation', () => {
    expect(nameWords('LANDRY, Marcus.')).toEqual(['landry', 'marcus'])
    expect(nameScore('Landry, Marcus', 'Marcus Landry')).toBe(2)
    expect(nameScore('M. Landry', 'Marcus Landry')).toBe(1)
    expect(nameScore('Shah', 'Marcus Landry')).toBe(0)
    expect(nameScore(null, 'Marcus Landry')).toBe(0)
  })

  it('finds the profile among the ones given that played a pairing', () => {
    expect(ownerIn({ white_member_id: 'player-one', black_member_id: 'player-two' }, ['player-two'])).toBe('player-two')
    expect(ownerIn({ white_member_id: 'player-one', black_member_id: 'player-two' }, ['player-three'])).toBeNull()
  })
})

describe('the words', () => {
  it('names the junior rule and the second link exactly as the spec writes them', () => {
    expect(WORDS.juniorNeedsOk).toBe("Sharing a junior's game needs a guardian's OK")
    expect(WORDS.alreadyLinked).toBe('This game is already on the crosstable')
    expect(WORDS.dailyLimit).toBe("You've used all 20 scans for today. The limit resets at midnight.")
    expect(WORDS.photoNotKept).toBe('Photo not kept')
    expect(Object.keys(STAGE_WORDS)).toEqual(['reading', 'matching', 'ready', 'unreadable', 'failed'])
  })
})
