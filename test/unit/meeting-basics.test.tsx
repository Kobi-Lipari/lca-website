// @vitest-environment jsdom
//
// The three short cards and the minutes row under "Next meeting" on the Annual meeting page: the cards carry the words
// of src/pages/annualMeetingWords.ts, and the row opens the Minutes page, naming the newest minutes when they can be
// read, and still opening the Minutes page when there are none or the list cannot be read. Every title is made up.
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { newestMinutes } from '@/areas/governance/governanceYears'

const held = vi.hoisted(() => ({ minutes: [] as unknown[], fail: false }))
vi.mock('@/lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/areas/governance/api')>()
  return {
    ...real,
    getGovernanceDocuments: async () => {
      if (held.fail) throw new Error('down')
      return held.minutes
    },
  }
})

const { MeetingBasics } = await import('@/areas/governance/components/MeetingBasics')
const { MEETING_CARDS, MEETING_MINUTES_ROW } = await import('@/pages/annualMeetingWords')

const minutes = (id: string, title: string, doc_date: string | null, year: number | null = null) =>
  ({ id, category: 'minutes', title, filename: null, file_url: null, doc_date, year, created_at: '', content: null })

const draw = () => render(<MemoryRouter><MeetingBasics cards={MEETING_CARDS} minutesRow={MEETING_MINUTES_ROW} /></MemoryRouter>)

beforeEach(() => { held.minutes = []; held.fail = false })
afterEach(cleanup)

describe('the cards under Next meeting', () => {
  it('draws Who can come, What happens and How to join, each with its words', () => {
    draw()
    expect(MEETING_CARDS.map((c) => c.title)).toEqual(['Who can come', 'What happens', 'How to join'])
    for (const card of MEETING_CARDS) {
      expect(screen.getByRole('heading', { name: card.title })).toBeTruthy()
      for (const line of card.lines) expect(screen.getByText(line)).toBeTruthy()
    }
  })

  it('keeps the draft words to what the site already says: no dollar amount, quorum or fixed date', () => {
    const all = MEETING_CARDS.flatMap((c) => c.lines).join(' ')
    expect(all).not.toMatch(/\$|quorum|\d{1,2}:\d{2}|\b(19|20)\d{2}\b/i)
    expect(all).not.toMatch(/ — | – |USCF/)
  })
})

describe('the minutes row', () => {
  it('names the newest minutes and opens the Minutes page', async () => {
    held.minutes = [minutes('a', 'September 2024 minutes', '2024-09-07'), minutes('b', 'September 2025 minutes', '2025-09-06'), minutes('c', 'September 2023 minutes', null, 2023)]
    draw()
    await waitFor(() => expect(screen.getByText('September 2025 minutes')).toBeTruthy())
    const row = document.querySelector('[data-slot="meeting-minutes-row"]') as HTMLAnchorElement
    expect(row.getAttribute('href')).toBe('/governance/minutes')
    expect(row.textContent).toContain('Read the minutes')
  })

  it('still opens the Minutes page with no minutes posted', async () => {
    draw()
    const row = document.querySelector('[data-slot="meeting-minutes-row"]') as HTMLAnchorElement
    expect(row.getAttribute('href')).toBe('/governance/minutes')
    expect(row.textContent).toContain(MEETING_MINUTES_ROW.fallbackTitle)
  })

  it('still opens the Minutes page when the list cannot be read', async () => {
    held.fail = true
    draw()
    await waitFor(() => expect(document.querySelector('[data-slot="meeting-minutes-row"]')!.textContent).toContain(MEETING_MINUTES_ROW.fallbackTitle))
  })
})

describe('newestMinutes', () => {
  it('is null for none, the latest date for dated ones, and the year when there is no date', () => {
    expect(newestMinutes([])).toBeNull()
    expect(newestMinutes([minutes('a', 'A', '2020-09-01'), minutes('b', 'B', '2021-09-01')])!.id).toBe('b')
    expect(newestMinutes([minutes('a', 'A', null, 2019), minutes('b', 'B', null, 2022)])!.id).toBe('b')
  })
})
