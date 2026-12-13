// @vitest-environment jsdom
//
// test/unit/parent-questions.test.tsx
//
// Questions parents ask on today's Scholastic page (parentGuide): drawn only
// with the switch on and newScholastic off; seven questions in order, the
// first open and the rest closed; the prices from the table checkout charges;
// and the next scholastic event beside them, soonest first, Louisiana first,
// with past events left out and the right link for an LCA event and a partner
// event. The feed is today's clearinghouse answer, mocked.
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MEMBERSHIP_TIER_PRICES } from '@domain/membership/tiers'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'

const flags = vi.hoisted(() => ({ parentGuide: false, newScholastic: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      get parentGuide() {
        return flags.parentGuide
      },
      get newScholastic() {
        return flags.newScholastic
      },
    },
  }
})
const events = vi.hoisted(() => ({ getClearinghouse: vi.fn(), getChampions: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/areas/events/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/areas/events/api')>()), ...events }))

const { ScholasticPage } = await import('@/pages/ScholasticPage')
const { nextScholasticEvents } = await import('@/areas/events/components/ParentQuestions')
const { PARENT_QUESTIONS } = await import('@/areas/events/parentQuestions')

const row = (over: Partial<UnifiedTournament>): UnifiedTournament => ({
  id: 'x', source: 'clearinghouse', is_lca: 0, name: 'Fixture Scholastic', start_date: '2099-03-01', end_date: null,
  organizer: 'Fixture Chess', city: 'Lafayette', state: 'LA', venue: null, sections: [],
  ...over,
} as UnifiedTournament)

const FEED = [
  row({ id: 'tx', name: 'Texas Scholastic Open', start_date: '2099-01-05', city: 'Houston', state: 'TX' }),
  row({ id: 'late', name: 'Spring Scholastic Meet', start_date: '2099-04-10', link: 'https://example.test/spring' }),
  row({ id: 'lca', source: 'lca', is_lca: 1, name: 'Fixture LCA Scholastic', start_date: '2099-02-06', organizer: null, city: 'Baton Rouge', registration_status: 'open' }),
  row({ id: 'old', name: 'Old Scholastic Meet', start_date: '2020-01-04' }),
]

beforeEach(() => {
  events.getClearinghouse.mockResolvedValue({ tournaments: FEED })
  events.getChampions.mockResolvedValue({ champions: [], upcoming: [] })
})
afterEach(() => {
  cleanup()
  flags.parentGuide = false
  flags.newScholastic = false
})

async function open(parentGuide: boolean, newScholastic = false) {
  flags.parentGuide = parentGuide
  flags.newScholastic = newScholastic
  const view = render(<MemoryRouter><ScholasticPage /></MemoryRouter>)
  await screen.findAllByText('Fixture LCA Scholastic')
  return view.container
}

describe('Questions parents ask', () => {
  it('is not drawn with parentGuide off', async () => {
    const page = await open(false)
    expect(page.querySelector('[data-section="parent-questions"]')).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Questions parents ask' })).toBeNull()
  })

  it('is not drawn on the new Scholastic page, which has its own guide', async () => {
    const page = await open(true, true)
    expect(page.querySelector('[data-section="parent-questions"]')).toBeNull()
  })

  it('draws seven questions in order, the first open and the rest closed', async () => {
    const page = await open(true)
    const section = page.querySelector('[data-section="parent-questions"]') as HTMLElement
    expect(section).toBeTruthy()
    expect(within(section).getByRole('heading', { level: 2, name: 'Questions parents ask' })).toBeTruthy()
    const items = Array.from(section.querySelectorAll('details'))
    expect(items.map((d) => d.querySelector('summary')!.textContent!.replace('+', '').trim())).toEqual([
      'What is a first tournament like?',
      'Does my child need a US Chess membership?',
      'How much does it cost?',
      'What should we bring?',
      'How long does it take?',
      'What do rated and unrated mean?',
      'Who can I ask?',
    ])
    expect(items.map((d) => d.open)).toEqual([true, false, false, false, false, false, false])
  })

  it('quotes the prices from the table checkout charges', () => {
    const cost = PARENT_QUESTIONS.find((x) => x.q === 'How much does it cost?')!
    expect(cost.a).toContain(`$${MEMBERSHIP_TIER_PRICES.scholastic} a year`)
    expect(cost.a).toContain(`$${MEMBERSHIP_TIER_PRICES.family} a year`)
  })

  it('says US Chess, never USCF, and writes no dash in a sentence', () => {
    for (const x of PARENT_QUESTIONS) {
      for (const text of [x.q, x.a]) {
        expect(text).not.toMatch(/USCF/)
        expect(text).not.toMatch(/[–—]| - /)
      }
    }
  })

  it('names the next scholastic event in Louisiana, links an LCA event here, and names the one after it', async () => {
    const page = await open(true)
    const card = within(page.querySelector('[data-section="parent-questions"]') as HTMLElement).getByRole('complementary', { name: 'Next scholastic event' })
    expect(within(card).getByText('Fixture LCA Scholastic')).toBeTruthy()
    expect(within(card).getByRole('link', { name: 'See the event' }).getAttribute('href')).toBe('/tournaments/lca')
    expect(within(card).getByText(/^Then: Spring Scholastic Meet/)).toBeTruthy()
    expect(within(card).queryByText(/Texas Scholastic Open/)).toBeNull()
    expect(within(card).queryByText(/Old Scholastic Meet/)).toBeNull()
  })

  it('says so when no scholastic event is listed', async () => {
    events.getClearinghouse.mockResolvedValue({ tournaments: [] })
    flags.parentGuide = true
    render(<MemoryRouter><ScholasticPage /></MemoryRouter>)
    await screen.findByText('No upcoming scholastic tournaments')
    const card = screen.getByRole('complementary', { name: 'Next scholastic event' })
    expect(within(card).getByText('No scholastic events are listed right now.')).toBeTruthy()
    expect(within(card).getByRole('link', { name: 'All tournaments' }).getAttribute('href')).toBe('/tournaments')
  })
})

describe('nextScholasticEvents', () => {
  it('puts Louisiana events first, soonest first, and leaves past events out', () => {
    expect(nextScholasticEvents(FEED).map((t) => t.id)).toEqual(['lca', 'late'])
  })

  it('falls back to events in other states when Louisiana has none', () => {
    expect(nextScholasticEvents([FEED[0], FEED[3]]).map((t) => t.id)).toEqual(['tx'])
  })

  it('links a partner event to the organizer\'s site, in a new tab', async () => {
    events.getClearinghouse.mockResolvedValue({ tournaments: [FEED[1]] })
    flags.parentGuide = true
    render(<MemoryRouter><ScholasticPage /></MemoryRouter>)
    const card = await screen.findByRole('complementary', { name: 'Next scholastic event' })
    await within(card).findByText('Spring Scholastic Meet')
    const link = within(card).getByRole('link', { name: /See the event on the organizer's site/ })
    expect(link.getAttribute('href')).toBe('https://example.test/spring')
    expect(link.getAttribute('target')).toBe('_blank')
  })
})
