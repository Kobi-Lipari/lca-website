// @vitest-environment jsdom
//
// test/unit/scholastic-kit-line.test.tsx
//
// The Scholastic page's one notation kit line (WS15 part 8): "Learning to
// write the moves? Notation cheat sheet for kids (PDF) · How to scan a
// scoresheet (PDF)", linking the two PDFs in public/kit. It shows on the new
// Scholastic page only, so with scanner2 and newScholastic both on; with
// either off the page carries no kit line.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const flags = vi.hoisted(() => ({ scanner2: false, newScholastic: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      get scanner2() {
        return flags.scanner2
      },
      get newScholastic() {
        return flags.newScholastic
      },
    },
  }
})
const events = vi.hoisted(() => ({ getClearinghouse: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/areas/events/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/areas/events/api')>()), ...events }))

const { ScholasticPage } = await import('@/pages/ScholasticPage')

beforeEach(() => {
  events.getClearinghouse.mockResolvedValue({ tournaments: [] })
})
afterEach(() => {
  cleanup()
  flags.scanner2 = false
  flags.newScholastic = false
})

async function open(scanner2: boolean, newScholastic: boolean) {
  flags.scanner2 = scanner2
  flags.newScholastic = newScholastic
  const view = render(<MemoryRouter><ScholasticPage /></MemoryRouter>)
  await screen.findByText('No upcoming scholastic tournaments')
  return view.container
}

describe('the Scholastic page\'s kit line', () => {
  it.each([
    [false, false],
    [true, false],
    [false, true],
  ])('is not drawn with scanner2 %s and newScholastic %s', async (scanner2, newScholastic) => {
    const container = await open(scanner2, newScholastic)
    expect(container.querySelector('[data-slot="kit-line"]')).toBeNull()
    expect(container.textContent).not.toContain('Learning to write the moves?')
    expect(container.querySelector('a[href^="/kit/"]')).toBeNull()
  })

  it('reads as the brief writes it, linking the two PDFs, with both switches on', async () => {
    const container = await open(true, true)
    const line = container.querySelector('[data-slot="kit-line"]')!
    expect(line.textContent).toBe('Learning to write the moves? Notation cheat sheet for kids (PDF) · How to scan a scoresheet (PDF)')
    expect(screen.getByRole('link', { name: 'Notation cheat sheet for kids (PDF)' }).getAttribute('href')).toBe('/kit/notation-cheat-sheet.pdf')
    expect(screen.getByRole('link', { name: 'How to scan a scoresheet (PDF)' }).getAttribute('href')).toBe('/kit/how-to-scan.pdf')
  })
})
