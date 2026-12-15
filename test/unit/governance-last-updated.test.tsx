// @vitest-environment jsdom
//
// "Last updated" on the pages that are not About tabs (newAbout off): /governance/bylaws, /governance/minutes and
// /meeting each say when their own records last changed, from the records themselves, and say nothing where no record
// has a date (no placeholder, no held room). Every document and date here is made up.
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const held = vi.hoisted(() => ({
  bylaws: [] as unknown[],
  minutes: [] as unknown[],
  meeting: { meeting: {} as Record<string, string>, updatedAt: null as string | null },
}))

vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, newAbout: false, newLook: true, themeHeritage: false, newNav: false, governanceTidy: false } }
})
vi.mock('@/contexts/auth-context', () => ({ useAuth: () => ({ role: null }) }))
vi.mock('@/lib/siteSettings', () => ({ useNextMeeting: () => ({ state: 'ready', meeting: null }) }))
vi.mock('@/lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/api')>()
  return {
    ...real,
    getGovernanceDocuments: async (category?: string) => (category === 'bylaws' ? held.bylaws : category === 'minutes' ? held.minutes : []),
    getMeetingDetails: async () => held.meeting,
  }
})

const { BylawsPage } = await import('@/pages/BylawsPage')
const { MinutesPage } = await import('@/pages/MinutesPage')
const { AnnualMeetingPage } = await import('@/pages/AnnualMeetingPage')

const doc = (id: string, category: string, created_at: string) =>
  ({ id, category, title: `Sample ${id}`, filename: null, file_url: null, doc_date: '2024-09-01', year: null, created_at, content: '<p>Sample.</p>' })

const draw = (path: string, page: React.ReactElement) => render(<MemoryRouter initialEntries={[path]}>{page}</MemoryRouter>)
const line = () => document.querySelector('[data-slot="last-updated"]')

beforeEach(() => {
  held.bylaws = []
  held.minutes = []
  held.meeting = { meeting: {}, updatedAt: null }
})
afterEach(cleanup)

describe('Bylaws', () => {
  it('says when its newest document was added, from the documents', async () => {
    held.bylaws = [doc('a', 'bylaws', '2025-03-04 12:00:00'), doc('b', 'bylaws', '2026-11-20 12:00:00')]
    draw('/governance/bylaws', <BylawsPage />)
    await waitFor(() => expect(line()?.textContent).toBe('Last updated Friday, November 20, 2026'))
  })

  it('says nothing when no document has a date', async () => {
    held.bylaws = [doc('a', 'bylaws', '')]
    draw('/governance/bylaws', <BylawsPage />)
    await new Promise((r) => setTimeout(r, 30))
    expect(line()).toBeNull()
  })
})

describe('Minutes', () => {
  it('says when its newest record was added', async () => {
    held.minutes = [doc('m', 'minutes', '2026-09-07 08:00:00')]
    draw('/governance/minutes', <MinutesPage />)
    await waitFor(() => expect(line()?.textContent).toBe('Last updated Monday, September 7, 2026'))
  })

  it('says nothing when there is nothing to date it by', async () => {
    draw('/governance/minutes', <MinutesPage />)
    await new Promise((r) => setTimeout(r, 30))
    expect(line()).toBeNull()
  })
})

describe('Annual meeting', () => {
  it('says when the posted details were last saved', async () => {
    held.meeting = { meeting: { title: 'Sample meeting', joinUrl: 'https://zoom.us/j/1' }, updatedAt: '2026-10-02 15:30:00' }
    draw('/meeting', <AnnualMeetingPage />)
    await waitFor(() => expect(line()?.textContent).toBe('Last updated Friday, October 2, 2026'))
  })

  it('says nothing while no details are posted', async () => {
    draw('/meeting', <AnnualMeetingPage />)
    await new Promise((r) => setTimeout(r, 30))
    expect(line()).toBeNull()
  })
})
