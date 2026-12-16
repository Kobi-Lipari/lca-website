// @vitest-environment jsdom
//
// test/unit/notation-kit-page.test.tsx
//
// /scanner/kit and its print pages, /scanner/kit/:sheet (WS15 part 8):
// - the kit page is split by audience and links each sheet's PDF in
//   public/kit and its print page, tells directors where the typed
//   scoresheets print, gives the scanner's fine print and credits the piece
//   set as its licence asks, naming no person;
// - each print page draws its sheet, with Back and Print kept off the paper,
//   and an unknown sheet says so and links back to the kit;
// - none of it carries today's scanner's line that a photo is not kept.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const { ScannerKitPage } = await import('@/pages/ScannerKitPage')
const { ScannerKitPrintPage } = await import('@/pages/ScannerKitPrintPage')
const { KIT_SHEETS } = await import('@/areas/scanner/components/kitSheets')

afterEach(cleanup)

/** Today's scanner's words that a photo is not kept, put together here so this file does not hold them. */
const OLD_PHOTO_LINE = new RegExp(['never', 'stor'].join(' '), 'i')

function open(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/scanner/kit" element={<ScannerKitPage />} />
        <Route path="/scanner/kit/:sheet" element={<ScannerKitPrintPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('/scanner/kit', () => {
  it('links each sheet\'s PDF and its print page, grouped by who it is for', () => {
    open('/scanner/kit')
    expect(screen.getByRole('heading', { level: 1, name: 'The notation kit' })).toBeTruthy()
    for (const name of ['For players and club nights', 'For parents and coaches', 'For tournament directors']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeTruthy()
    }
    for (const sheet of KIT_SHEETS) {
      const pdf = screen.getByRole('link', { name: `${sheet.title} (PDF)` })
      expect(pdf.getAttribute('href')).toBe(sheet.pdf)
      expect(pdf.getAttribute('href')).toMatch(/^\/kit\/[a-z-]+\.pdf$/)
      expect(document.querySelector(`[data-kit-sheet="${sheet.slug}"] a[href="/scanner/kit/${sheet.slug}"]`)).not.toBeNull()
    }
    // The cheat sheet and the cards sit together, for parents and coaches.
    const parents = screen.getByRole('heading', { name: 'For parents and coaches' }).closest('section')!
    expect([...parents.querySelectorAll('[data-kit-sheet]')].map((n) => n.getAttribute('data-kit-sheet'))).toEqual(['cheat-sheet', 'how-to-scan'])
  })

  it('tells directors where the typed scoresheets print, and links the scanner', () => {
    open('/scanner/kit')
    const directors = screen.getByRole('heading', { name: 'For tournament directors' }).closest('section')!
    expect(directors.textContent).toContain('choose Print, then Scoresheets')
    expect(screen.getByRole('link', { name: 'Find your event' }).getAttribute('href')).toBe('/tournaments')
    expect(screen.getByRole('link', { name: 'louisianachess.org/scanner' }).getAttribute('href')).toBe('/scanner')
  })

  it('says photos are kept 30 days, and not today\'s photo line', () => {
    open('/scanner/kit')
    expect(document.querySelector('[data-slot="fine-print"]')!.textContent).toBe('Log in to scan · members only · up to 20 scans a day · Photos are kept 30 days, then deleted, unless you keep one with its game.')
    expect(document.body.textContent).not.toMatch(OLD_PHOTO_LINE)
  })

  it('credits the piece set and its licence, naming no person', () => {
    open('/scanner/kit')
    const credit = document.querySelector('[data-slot="piece-credit"]')!
    expect(credit.textContent).toContain('cburnett')
    expect(credit.textContent).toContain('GNU General Public License, version 2 or later')
    expect(credit.querySelector('a[href="https://github.com/lichess-org/lila"]')).not.toBeNull()
    expect(credit.querySelector('a[href="https://www.gnu.org/licenses/gpl-2.0.txt"]')).not.toBeNull()
    // The whole credit, word for word: the set, where it comes from and its licence.
    expect(credit.textContent).toBe('Piece images: the cburnett set, as the lichess source carries it (github.com/lichess-org/lila), under the GNU General Public License, version 2 or later.')
  })
})

describe('/scanner/kit/:sheet', () => {
  it.each([
    ['cheat-sheet', 'cheat-sheet'],
    ['how-to-scan', 'how-to-scan'],
    ['blank-scoresheet', 'scoresheet'],
  ])('%s draws its sheet, ready for the paper', (slug, slot) => {
    const { container } = open(`/scanner/kit/${slug}`)
    expect(container.querySelector(`[data-slot="${slot}"]`)).not.toBeNull()
    expect(container.querySelector('[data-kit-ready]')).not.toBeNull()
    // US Letter with half an inch all round.
    expect(container.querySelector('style')!.textContent).toBe('@page { size: letter; margin: 0.5in; }')
    // Back and Print are on the screen only.
    const bar = screen.getByRole('button', { name: 'Print' }).parentElement!
    expect(bar.className).toContain('print:hidden')
    expect(screen.getByRole('link', { name: 'Notation kit' }).getAttribute('href')).toBe('/scanner/kit')
    expect(container.textContent).not.toMatch(OLD_PHOTO_LINE)
  })

  it('the blank scoresheet is blank, with the words that say what to write', () => {
    const { container } = open('/scanner/kit/blank-scoresheet')
    expect(container.querySelector('[data-typed]')).toBeNull()
    expect(container.textContent).toContain('Write the event, round and board so the scanner can file the game')
  })

  it('an unknown sheet says so and links back to the kit', () => {
    const { container } = open('/scanner/kit/nothing-here')
    expect(screen.getByRole('heading', { name: "We couldn't find that sheet" })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open the notation kit' }).getAttribute('href')).toBe('/scanner/kit')
    expect(container.querySelector('[data-kit-ready]')).toBeNull()
  })
})
