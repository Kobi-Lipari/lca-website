// @vitest-environment jsdom
//
// test/unit/scoresheet-sheet.test.tsx
//
// The LCA scoresheet of the printed notation kit (WS15 part 8, criterion
// 24), drawn on its own:
// - typed from a pairing, the header carries the event, section, round,
//   board, both names with their ratings, the date with its weekday and the
//   time control with its plain words;
// - one boxed cell for each move, 1 to 50 on the front and 51 to 100 on the
//   back, the result boxes 1-0 · ½-½ · 0-1 and both signatures;
// - no corner marks and no QR code, the scanner's address and rules in
//   words where a QR code would be, and no grade or birthdate;
// - nothing on it in a colour: black ink, the official logo aside;
// - blank, the header is lines to write on, with the words that say to
//   write the event, round and board;
// - a member-created event's sheet carries "Organized by <name>. Not an LCA
//   event." in place of LCA's logo and name;
// - every board diagram in the kit is drawn in piece images.
import { cleanup, render, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { CheatSheet } from '@/areas/scanner/components/CheatSheet'
import { HowToScanCards } from '@/areas/scanner/components/HowToScanCards'
import { ScoresheetSheet, type ScoresheetHeader } from '@/areas/scanner/components/ScoresheetSheet'
import { KIT_PIECE_IMAGES, type PieceCode } from '@/areas/scanner/components/kitPieces'

afterEach(cleanup)

/** Today's scanner's words that a photo is not kept, put together here so this file does not hold them. */
const OLD_PHOTO_LINE = new RegExp(['never', 'stor'].join(' '), 'i')

const TYPED: ScoresheetHeader = {
  event: 'Fixture Fall Open',
  section: 'U1800',
  round: 3,
  board: 7,
  white: 'Avery Fixture',
  whiteRating: 1650,
  black: 'Blair Sample',
  blackRating: 1388,
  date: '2026-10-24',
  timeControl: 'G/90+30',
}

const field = (root: HTMLElement, name: string) => root.querySelector(`[data-field="${name}"]`) as HTMLElement
const typed = (root: HTMLElement, name: string) => field(root, name).querySelector('[data-typed]')?.textContent ?? null

describe('the scoresheet typed from a pairing', () => {
  it('types the whole header, the date with its weekday and the time control with its plain words', () => {
    const { container } = render(<ScoresheetSheet header={TYPED} />)
    expect(typed(container, 'event')).toBe('Fixture Fall Open')
    expect(typed(container, 'section')).toBe('U1800')
    expect(typed(container, 'round')).toBe('3')
    expect(typed(container, 'board')).toBe('7')
    expect(typed(container, 'white')).toBe('Avery Fixture (1650)')
    expect(typed(container, 'black')).toBe('Blair Sample (1388)')
    expect(typed(container, 'date')).toBe('Sat, Oct 24, 2026')
    expect(typed(container, 'time-control')).toBe('G/90+30 · 90 min each + 30 sec per move')
    // Everything the scanner files by is there, so the sheet does not ask for it.
    expect(container.querySelector('[data-slot="blank-note"]')).toBeNull()
  })

  it('has one boxed cell for each move: 1 to 50 on the front and 51 to 100 on the back', () => {
    const { container } = render(<ScoresheetSheet header={TYPED} />)
    const pages = container.querySelectorAll('[data-slot="kit-page"]')
    expect(pages).toHaveLength(2)
    const moves = (page: Element) => [...page.querySelectorAll('tr[data-move]')].map((tr) => Number(tr.getAttribute('data-move')))
    expect(moves(pages[0])).toEqual(Array.from({ length: 50 }, (_, i) => i + 1))
    expect(moves(pages[1])).toEqual(Array.from({ length: 50 }, (_, i) => i + 51))
    for (const tr of container.querySelectorAll('tr[data-move]')) {
      const cells = tr.querySelectorAll('td')
      expect(cells).toHaveLength(2)
      for (const td of cells) expect(td.className).toContain('border')
    }
    // The back starts a new sheet of paper and names the game it belongs to.
    expect(pages[1].className).toContain('print:break-before-page')
    expect(pages[1].textContent).toContain('Round 3 · Board 7 · Avery Fixture (1650) vs Blair Sample (1388)')
  })

  it('has the result boxes 1-0 · ½-½ · 0-1, in that order, and both signatures', () => {
    const { container } = render(<ScoresheetSheet header={TYPED} />)
    expect([...container.querySelectorAll('[data-result]')].map((r) => r.getAttribute('data-result'))).toEqual(['1-0', '½-½', '0-1'])
    expect(container.textContent).not.toContain('1/2')
    expect(field(container, 'white-signature').textContent).toContain("White's signature")
    expect(field(container, 'black-signature').textContent).toContain("Black's signature")
  })

  it('has no corner marks and no QR code, and gives the scanner in words where a QR code would be', () => {
    const { container } = render(<ScoresheetSheet header={TYPED} />)
    const text = container.textContent ?? ''
    expect(text).not.toMatch(/\bQR\b/)
    expect(text).not.toMatch(/corner mark/i)
    expect(container.querySelectorAll('svg, canvas')).toHaveLength(0)
    // The one picture is the official logo.
    const images = [...container.querySelectorAll('img')]
    expect(images.map((img) => img.getAttribute('data-slot'))).toEqual(['lca-logo'])
    expect(text).toContain('Official scoresheet · moves 1 to 50')
    expect(text).toContain('Louisiana Chess Association')
    expect(text).toContain('Scan it at louisianachess.org/scanner')
    expect(text).toContain('Log in · members only · up to 20 scans a day')
  })

  it('asks for no grade and no birthdate, and keeps today\'s photo line off the sheet', () => {
    const { container } = render(<ScoresheetSheet header={TYPED} />)
    const text = container.textContent ?? ''
    expect(text).not.toMatch(/grade|birth|age\b/i)
    expect(text).not.toMatch(OLD_PHOTO_LINE)
  })

  it('is black ink: no colour class anywhere on the sheet', () => {
    const { container } = render(<ScoresheetSheet header={TYPED} />)
    const classes = [...container.querySelectorAll('[class]')].flatMap((el) => el.getAttribute('class')!.split(/\s+/))
    const coloured = classes.filter((c) => /(gold|navy|red|green|blue|amber|emerald|yellow|warn|bad|ok-|info|mark-)/.test(c))
    expect(coloured).toEqual([])
    // Printed, each page is the paper itself, in black.
    for (const page of container.querySelectorAll('[data-slot="kit-page"]')) expect(page.className).toContain('print:text-black')
  })

  it('marks which player each copy is for when the sheets print one for each player', () => {
    const { container } = render(<ScoresheetSheet header={TYPED} copyFor="Black" />)
    expect([...container.querySelectorAll('[data-copy-for]')].map((n) => n.textContent)).toEqual(["Black's copy", "Black's copy"])
  })
})

describe('the blank scoresheet', () => {
  it('draws every header field as a line to write on, with the words that say what to write', () => {
    const { container } = render(<ScoresheetSheet />)
    for (const name of ['event', 'section', 'round', 'board', 'white', 'black', 'date', 'time-control']) {
      expect(field(container, name), name).not.toBeNull()
      expect(typed(container, name), name).toBeNull()
      expect(within(field(container, name)).getByText('blank, to write in')).toBeTruthy()
    }
    expect(container.querySelector('[data-slot="blank-note"]')?.textContent).toBe('Write the event, round and board so the scanner can file the game')
    expect(container.textContent).toContain('Write the round, board and players on the front.')
  })

  it('still asks for the round and board when only the event is typed', () => {
    const { container } = render(<ScoresheetSheet header={{ event: 'Fixture Club Night', timeControl: 'G/30;d5' }} />)
    expect(typed(container, 'event')).toBe('Fixture Club Night')
    expect(typed(container, 'time-control')).toBe('G/30;d5 · 30 min each + 5 sec delay')
    expect(container.querySelector('[data-slot="blank-note"]')).not.toBeNull()
  })
})

describe('a member-created event\'s scoresheet', () => {
  it('carries the organizer\'s line in place of LCA\'s logo and name', () => {
    const { container } = render(<ScoresheetSheet header={TYPED} organizedBy="Fixture Chess Club" />)
    const text = container.textContent ?? ''
    expect(container.querySelector('[data-slot="organized-by"]')?.textContent).toBe('Organized by Fixture Chess Club. Not an LCA event.')
    expect(container.querySelector('img')).toBeNull()
    expect(text).not.toContain('Louisiana Chess Association')
    expect(text).not.toContain('Official scoresheet')
    expect(text).toContain('Scoresheet · moves 1 to 50')
    // The scanner works on these events as on any other.
    expect(text).toContain('Scan it at louisianachess.org/scanner')
  })
})

describe('every board diagram in the kit', () => {
  it('draws its pieces as images, never as letters', () => {
    const { container } = render(<><ScoresheetSheet /><CheatSheet /><HowToScanCards /></>)
    const boards = [...container.querySelectorAll('[data-slot="kit-board"]')]
    expect(boards.length).toBeGreaterThan(0)
    for (const board of boards) {
      const pieces = [...board.querySelectorAll('img[data-piece]')]
      expect(pieces.length).toBeGreaterThan(0)
      for (const img of pieces) {
        const code = img.getAttribute('data-piece') as PieceCode
        expect(code).toMatch(/^[wb][KQRBNP]$/)
        expect(img.getAttribute('src')).toBe(KIT_PIECE_IMAGES[code])
      }
      // The only words drawn on a board are its edges: files a to h and ranks 1 to 8.
      const seen = [...board.querySelectorAll('span')].filter((s) => s.children.length === 0).map((s) => s.textContent ?? '').filter(Boolean)
      for (const t of seen) expect(t, `"${t}" on a diagram`).toMatch(/^([a-h]|[1-8])$/)
    }
  })
})
