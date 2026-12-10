// The review's pure logic (src/areas/scanner/reviewModel.ts, WS15 parts 3
// and 4): which cell each move came from, the place of a cell on its photo
// (the outline and the crop), page numbers kept through mergePages, the
// cut and stepper words, stepping through the game, typing a move, and the
// candidates for a misread move ranked by whether the later moves still
// work, each with its reason.
import { describe, expect, it } from 'vitest'
import {
  cellsForMoves,
  cropStyle,
  cutWords,
  legalBefore,
  looseSan,
  matchTyped,
  nextCellAfter,
  nextMoveAfterCut,
  outlineBox,
  pickTyped,
  placeOf,
  rankFixCandidates,
  slotsOf,
  stepPly,
  tagPages,
  walkPlies,
  type PlacedCell,
} from '@/areas/scanner/reviewModel'
import { mergePages } from '@/lib/scanner/mergePages'
import { renderScan } from '@/lib/scanner/synthetic'
import type { DecodedGame, RawScan } from '@/lib/scanner/types'
import { MATE_SANS, cleanGame, decoded, gridPlace, smudgedMate } from './helpers/scanReview'

describe('the cell each move came from', () => {
  it('pairs each move with its cell, in order', () => {
    const { scan, game } = decoded(smudgedMate())
    const cells = cellsForMoves(scan, game)
    expect(cells.map((c) => c && `${c.row}${c.column[0]}:${c.cell?.raw}`)).toEqual([
      '1w:e4', '1b:e5', '2w:Bc4', '2b:Nb6', '3w:Qh6', '3b:Nf6', '4w:Qxf7#',
    ])
  })

  it('steps past a cell the decoder skipped, and leaves a move put in between cells without one', () => {
    const scan: RawScan = renderScan(['e4', 'e5', 'Nf3'], '*')
    const game: DecodedGame = {
      result: '*',
      warnings: [],
      notation: 'algebraic',
      moves: [
        { ply: 1, san: 'e4', sourceRaw: 'e4', confidence: 1, status: 'matched', alternatives: [], fenBefore: '' },
        { ply: 2, san: 'e5', sourceRaw: null, confidence: 0.2, status: 'guessed', alternatives: [], fenBefore: '' },
        { ply: 3, san: 'Nf3', sourceRaw: 'Nf3', confidence: 1, status: 'matched', alternatives: [], fenBefore: '' },
      ],
    }
    const cells = cellsForMoves(scan, game)
    // The guessed move has no blank cell under it (1… holds "e5"), so it has none.
    expect(cells[1]).toBeNull()
    expect(cells[2]?.row).toBe(2)
    expect(cells[2]?.column).toBe('white')
  })

  it('finds where a game cut short stopped on the sheet', () => {
    const { scan, game } = decoded(smudgedMate())
    const short: DecodedGame = { ...game, moves: game.moves.slice(0, 4), truncatedAtPly: 5 }
    const next = nextCellAfter(scan, cellsForMoves(scan, short))
    expect(next?.cell?.raw).toBe('Qh6')
    const stand = nextMoveAfterCut(short, next)
    expect(stand.ply).toBe(5)
    expect(stand.san).toBe('')
    expect(stand.sourceRaw).toBe('Qh6')
    expect(stand.alternatives.map((a) => a.san)).toContain('Qh5')
  })
})

describe('where a cell sits on the photo', () => {
  it('accepts only a real box, as fractions of the photo', () => {
    const cell = (place: unknown) => ({ raw: 'e4', confidence: 'high', place }) as PlacedCell
    expect(placeOf(cell({ x: 0.1, y: 0.2, w: 0.3, h: 0.02 }))).not.toBeNull()
    expect(placeOf(cell({ x: 1.2, y: 0.2, w: 0.3, h: 0.02 }))).toBeNull()
    expect(placeOf(cell({ x: 0.1, y: 0.2, w: 0, h: 0.02 }))).toBeNull()
    expect(placeOf(cell('top left'))).toBeNull()
    expect(placeOf({ raw: 'e4', confidence: 'high' })).toBeNull()
    expect(placeOf(null)).toBeNull()
  })

  it('outlines a cell in percentages, kept on the photo', () => {
    expect(outlineBox({ x: 0.2, y: 0.1, w: 0.3, h: 0.02 }, 0)).toEqual({ left: '20%', top: '10%', width: '30%', height: '2%' })
    expect(outlineBox({ x: 0, y: 0, w: 0.1, h: 0.1 }, 0.01)).toEqual({ left: '0%', top: '0%', width: '11%', height: '11%' })
  })

  it('crops a cell by scaling the photo so the cell fills the box', () => {
    const crop = cropStyle({ x: 0.2, y: 0.1, w: 0.3, h: 0.02 }, 1, 0)
    expect(crop.backgroundSize).toBe('333.333% 5000%')
    expect(crop.backgroundPosition).toBe('28.571% 10.204%')
    expect(crop.aspectRatio).toBe('15')
  })

  it('keeps each page number through mergePages, so a place still names its page', () => {
    const page1: RawScan = { header: { legibility: 'clear' }, rows: [{ n: 1, white: { raw: 'e4', confidence: 'high', place: { x: 0.2, y: 0.1, w: 0.3, h: 0.02 } } as PlacedCell, black: null }] }
    const page2: RawScan = { header: { legibility: 'clear' }, rows: [{ n: 1, white: null, black: { raw: 'e5', confidence: 'high', place: { x: 0.5, y: 0.1, w: 0.3, h: 0.02 } } as PlacedCell }] }
    const merged = mergePages(tagPages([page1, page2]))
    const cellOf = (raw: string) => slotsOf(merged).find((s) => s.cell?.raw === raw)!.cell
    expect(placeOf(cellOf('e4'))?.page).toBe(1)
    expect(placeOf(cellOf('e5'))?.page).toBe(2)
    // A place that already names its page keeps it.
    const named: RawScan = { header: { legibility: 'clear' }, rows: [{ n: 1, white: { raw: 'e4', confidence: 'high', place: gridPlace(1, 'white', 3) } as PlacedCell, black: null }] }
    expect(placeOf(slotsOf(tagPages([named])[0]!)[0]!.cell)?.page).toBe(3)
  })
})

describe('words and steps', () => {
  it('says which moves Cut the game here keeps', () => {
    expect(cutWords(25)).toBe('Cut the game here · keeps moves 1 to 12')
    expect(cutWords(26)).toBe("Cut the game here · keeps moves 1 to 12 and White's 13")
    expect(cutWords(3)).toBe('Cut the game here · keeps move 1')
    expect(cutWords(2)).toBe("Cut the game here · keeps White's move 1")
    expect(cutWords(1)).toBeNull()
  })

  it('steps First, Back, Forward and Last within the game', () => {
    expect(stepPly(5, 'first', 9)).toBe(0)
    expect(stepPly(0, 'back', 9)).toBe(0)
    expect(stepPly(5, 'forward', 9)).toBe(6)
    expect(stepPly(9, 'forward', 9)).toBe(9)
    expect(stepPly(5, 'last', 9)).toBe(9)
  })

  it('walks the flags open at the start and any open now, in order', () => {
    expect(walkPlies([4, 9, 12], [12, 15])).toEqual([4, 9, 12, 15])
  })

  it('reads a typed move loosely, as today\'s move editor does', () => {
    expect(looseSan('Nxf3+')).toBe('nf3')
    expect(looseSan('0-0')).toBe('o-o')
    const legal = ['Nf3', 'Nc3', 'Nh3', 'e4', 'O-O']
    expect(matchTyped(legal, 'n')).toEqual(['Nf3', 'Nc3', 'Nh3'])
    expect(pickTyped(legal, 'nf3')).toBe('Nf3')
    expect(pickTyped(legal, '0-0')).toBe('O-O')
    expect(pickTyped(legal, 'n')).toBeNull()
    expect(pickTyped(legal, 'nh')).toBe('Nh3')
  })
})

describe('candidates for a misread move', () => {
  it('ranks first the move after which every later move still works', () => {
    const { scan, game } = decoded(smudgedMate())
    const cells = cellsForMoves(scan, game)
    const move = game.moves[4]!
    const ranked = rankFixCandidates(game, move, cells[4]!.cell)
    expect(ranked[0]).toMatchObject({ san: 'Qh5', isCurrent: true, allWork: true, reason: 'Legal here, and every later move still works' })
    for (const c of ranked.slice(1)) {
      expect(c.allWork).toBe(false)
      expect(c.reason).toMatch(/^Legal here, but then /)
    }
    expect(ranked.find((c) => c.san === 'Ba6')?.reason).toBe("Legal here, but then 4. Qxf7# isn't possible any more")
    for (const c of ranked) expect(legalBefore(move)).toContain(c.san)
  })

  it('says when a later capture would capture nothing', () => {
    const { scan, game } = cleanGame(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6'])
    const move = { ...game.moves[3]!, alternatives: [{ san: 'Nf6', score: 0.4 }] }
    const ranked = rankFixCandidates(game, move, cellsForMoves(scan, game)[3]!.cell)
    expect(ranked[0]!.san).toBe('Nc6')
    expect(ranked.find((c) => c.san === 'Nf6')!.reason).toBe('Legal here, but then 4. Bxc6 would capture nothing')
  })

  it('adds the legal moves closest to the writing when the decoder offered few', () => {
    const { game } = cleanGame([...MATE_SANS])
    const move = { ...game.moves[4]!, alternatives: [] }
    const ranked = rankFixCandidates(game, move, { raw: 'Qh6' })
    expect(ranked.length).toBeGreaterThanOrEqual(3)
    expect(ranked[0]!.san).toBe('Qh5')
  })

  it('says it is the last move for the final one', () => {
    const { scan, game } = cleanGame([...MATE_SANS])
    const ranked = rankFixCandidates(game, game.moves[6]!, cellsForMoves(scan, game)[6]!.cell)
    expect(ranked[0]!.reason).toBe('Legal here, and it is the last move')
  })
})
