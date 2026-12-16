// @vitest-environment jsdom
//
// test/unit/cheat-sheet.test.tsx
//
// The notation kit's sheets for parents and coaches (WS15 part 8):
// - the kids' cheat sheet stands each piece's image beside its letter, gives
//   each mark its plain words, draws its diagrams in piece images with words
//   for a screen reader, and its famous finish is the real position, played
//   out here with chess.js;
// - the two cut-out cards: the TD-table card, "Scan your scoresheet", with
//   its three steps, and the photo-tips card, Good and Retake in words, each
//   with the fine print that says how long a photo is kept;
// - the twelve cburnett files are all there, each drawn from its own file,
//   with the licence note beside them;
// - nothing on these sheets carries today's scanner's line that a photo is
//   not kept, and there is no QR code.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, render, within } from '@testing-library/react'
import { Chess } from 'chess.js'
import { afterEach, describe, expect, it } from 'vitest'
import { CheatSheet } from '@/areas/scanner/components/CheatSheet'
import { HowToScanCards } from '@/areas/scanner/components/HowToScanCards'
import { KitBoard } from '@/areas/scanner/components/KitBoard'
import { KIT_PIECE_IMAGES, OPERA_FINISH, placement, type PieceCode } from '@/areas/scanner/components/kitPieces'
import { KIT_FINE_PRINT } from '@/areas/scanner/components/kitSheets'

afterEach(cleanup)

const ROOT = join(__dirname, '../..')
/** Today's scanner's words that a photo is not kept, put together here so this file does not hold them. */
const OLD_PHOTO_LINE = new RegExp(['never', 'stor'].join(' '), 'i')

describe('the kids\' notation cheat sheet', () => {
  it('stands each piece\'s image beside its letter, the pawn with no letter', () => {
    const { container } = render(<CheatSheet />)
    const rows = [...container.querySelectorAll('li[data-letter]')]
    expect(rows.map((li) => li.getAttribute('data-letter'))).toEqual(['K', 'Q', 'R', 'B', 'N', 'P'])
    const expected: Record<string, [string, string]> = {
      K: ['K', 'King'], Q: ['Q', 'Queen'], R: ['R', 'Rook'], B: ['B', 'Bishop'], N: ['N', 'Knight'], P: ['none', 'Pawn'],
    }
    for (const li of rows) {
      const letter = li.getAttribute('data-letter')!
      const img = li.querySelector('img')!
      expect(img.getAttribute('data-piece')).toBe(`w${letter}`)
      expect(img.getAttribute('src')).toBe(KIT_PIECE_IMAGES[`w${letter}` as PieceCode])
      const [code, name] = expected[letter]
      expect(li.textContent).toBe(`${code}${name}`)
    }
  })

  it('gives each mark and castling its plain words', () => {
    const { container } = render(<CheatSheet />)
    const text = container.textContent ?? ''
    for (const words of ['takes', 'check', 'checkmate', "castles on the King's side", "castles on the Queen's side", 'pawn becomes a Queen', 'Knight to f3', 'Queen to h5']) {
      expect(text).toContain(words)
    }
    expect(text).toContain('Answers: Nc3 · dxe5 · Bxf7+')
    expect(text).toContain('louisianachess.org/scanner')
    expect(text).toContain('Log in · members only · up to 20 scans a day')
    expect(text).not.toMatch(/\bQR\b/)
    expect(text).not.toMatch(OLD_PHOTO_LINE)
  })

  it('draws two diagrams in piece images, each one image named in words for a screen reader', () => {
    const { container } = render(<CheatSheet />)
    const boards = [...container.querySelectorAll('[data-slot="kit-board"]')]
    expect(boards).toHaveLength(2)
    for (const board of boards) {
      expect(board.getAttribute('role')).toBe('img')
      expect(board.querySelector('[aria-hidden="true"]')).not.toBeNull()
    }
    expect(boards[0].getAttribute('aria-label')).toBe('A board with the square e4 marked, a white pawn on it. White pawn on e4.')
    expect(boards[0].querySelector('[data-square="e4"] [data-marked]')).not.toBeNull()
    expect(boards[1].getAttribute('aria-label')).toMatch(/^The Opera Game after 16\. Qb8\+ Nxb8, White to move: 17\. Rd8# is checkmate\. Black knight on b8, Black king on e8/)
    expect(boards[1].querySelectorAll('img[data-piece]')).toHaveLength(placement(OPERA_FINISH).size)
  })

  it('reads the famous finish from the real game, and Rd8 is mate from it', () => {
    const game = new Chess()
    for (const move of 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8'.split(' ')) game.move(move)
    expect(game.fen()).toBe(OPERA_FINISH)
    game.move('Rd8')
    expect(game.isCheckmate()).toBe(true)
  })
})

describe('a kit board', () => {
  it('reads the placement of a position, square by square, and shades a1 as a dark square', () => {
    const { container } = render(<KitBoard fen="4k3/8/8/8/8/8/8/R3K3 w - - 0 1" caption="Fixture" />)
    expect(container.querySelector('[data-slot="kit-board"]')!.getAttribute('aria-label')).toBe('Fixture. Black king on e8, White rook on a1, White king on e1.')
    expect(container.querySelector('[data-square="a1"]')!.className).toContain('bg-current/25')
    expect(container.querySelector('[data-square="h1"]')!.className).toContain('bg-transparent')
    expect(container.querySelectorAll('[data-square]')).toHaveLength(64)
  })

  it('names an empty board as one', () => {
    const { container } = render(<KitBoard fen="8/8/8/8/8/8/8/8 w - - 0 1" caption="Fixture" />)
    expect(container.querySelector('[data-slot="kit-board"]')!.getAttribute('aria-label')).toBe('Fixture. An empty board.')
  })
})

describe('the two cut-out cards', () => {
  it('has the TD-table card, Scan your scoresheet, with its three steps', () => {
    const { container } = render(<HowToScanCards />)
    const cards = [...container.querySelectorAll('[data-slot="kit-card"]')] as HTMLElement[]
    expect(cards).toHaveLength(2)
    const td = within(cards[0])
    expect(td.getByRole('heading', { name: 'Scan your scoresheet' })).toBeTruthy()
    expect(cards[0].textContent).toContain('For the TD table')
    expect(cards[0].textContent).toContain('louisianachess.org/scanner')
    const steps = cards[0].querySelectorAll('ol > li')
    expect([...steps].map((li) => li.querySelector('strong')!.textContent)).toEqual(['Snap', 'Check', 'Keep'])
    expect(cards[0].textContent).toContain('Check this')
    expect(cards[0].textContent).toContain('the game file chess programs read')
  })

  it('has the photo-tips card, each check in words', () => {
    const { container } = render(<HowToScanCards />)
    const tips = container.querySelectorAll('[data-slot="kit-card"]')[1] as HTMLElement
    expect(within(tips).getByRole('heading', { name: 'Get a clean read' })).toBeTruthy()
    expect([...tips.querySelectorAll('[data-verdict]')].map((n) => n.querySelector('strong')!.textContent)).toEqual(['Good', 'Retake', 'Retake'])
    expect(tips.textContent).toContain('Directors: print sheets already filled in from the pairings.')
  })

  it('gives both cards the fine print, which says a photo is kept 30 days, and not today\'s photo line', () => {
    const { container } = render(<HowToScanCards />)
    const fine = [...container.querySelectorAll('[data-slot="fine-print"]')].map((n) => n.textContent)
    expect(fine).toEqual([KIT_FINE_PRINT, KIT_FINE_PRINT])
    expect(KIT_FINE_PRINT).toBe('Log in to scan · members only · up to 20 scans a day · Photos are kept 30 days, then deleted, unless you keep one with its game')
    expect(container.textContent).not.toMatch(OLD_PHOTO_LINE)
    expect(container.textContent).not.toMatch(/read once/i)
    expect(container.textContent).not.toMatch(/\bQR\b|corner mark/)
  })
})

describe('the piece set', () => {
  it('has all twelve cburnett files, each drawn from its own file, with the licence note beside them', () => {
    const codes = Object.keys(KIT_PIECE_IMAGES).sort()
    expect(codes).toEqual(['bB', 'bK', 'bN', 'bP', 'bQ', 'bR', 'wB', 'wK', 'wN', 'wP', 'wQ', 'wR'])
    expect(new Set(Object.values(KIT_PIECE_IMAGES)).size).toBe(12)
    for (const code of codes) expect(existsSync(join(ROOT, `src/assets/pieces/cburnett/${code}.svg`)), code).toBe(true)
    const licence = readFileSync(join(ROOT, 'src/assets/pieces/cburnett/LICENSE.md'), 'utf8')
    expect(licence).toContain('GNU General Public License')
    expect(licence).toContain('/scanner/kit')
  })
})
