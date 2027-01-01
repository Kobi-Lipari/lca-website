// @vitest-environment jsdom
//
// The tidied governance pages (governanceTidy), drawn with the switch on and with it off:
// - the Annual meeting card: the date, time, place and link of the next meeting, the plain line when none is set or the
//   date has passed, a wait line while the setting is read, and https-only links that open in a new tab;
// - the Bylaws page's top: "Current bylaws, adopted <year>" with a download, then the amendments, all read from the
//   documents; no year in the data, no year in the heading;
// - the Minutes page's line naming the years that have none, only when some are missing;
// - the Governance menu without State Champions, and with it while the switch is off.
// Every document, date and address here is made up.
import './holdRecordsPageOff'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const held = vi.hoisted(() => ({
  tidy: true,
  next: { state: 'ready' as 'ready' | 'loading', meeting: null as null | { date: string; time: string; place: string; link: string } },
  bylaws: [] as unknown[],
  amendments: [] as unknown[],
  minutes: [] as unknown[],
}))

vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      newLook: true,
      themeHeritage: false,
      newNav: false,
      get governanceTidy() {
        return held.tidy
      },
    },
  }
})
vi.mock('@/contexts/auth-context', () => ({ useAuth: () => ({ role: null }) }))
vi.mock('@/lib/siteSettings', () => ({ useNextMeeting: () => held.next }))
vi.mock('@/lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/areas/governance/api')>()
  return {
    ...real,
    getGovernanceDocuments: async (category?: string) =>
      category === 'bylaws' ? held.bylaws : category === 'amendments' ? held.amendments : category === 'minutes' ? held.minutes : [],
  }
})

const { NextMeetingCard } = await import('@/areas/governance/components/NextMeetingCard')
const { CurrentBylaws } = await import('@/areas/governance/components/CurrentBylaws')
const { GovLayout } = await import('@/areas/governance/components/GovLayout')
const { MinutesPage } = await import('@/pages/MinutesPage')

const doc = (id: string, category: string, title: string, date: string, content: string | null = '<p>Sample text.</p>', file_url: string | null = null) =>
  ({ id, category, title, filename: null, file_url, doc_date: date, year: null, created_at: '', content })

beforeEach(() => {
  held.tidy = true
  held.next = { state: 'ready', meeting: null }
  held.bylaws = []
  held.amendments = []
  held.minutes = []
})
afterEach(cleanup)

describe('the Annual meeting card', () => {
  it('says when the meeting is usually held while none is set', () => {
    render(<NextMeetingCard />)
    expect(screen.getByRole('heading', { name: 'Next meeting' })).toBeTruthy()
    expect(screen.getByText('Held each year in early September. The date is announced here and by email.')).toBeTruthy()
  })

  it('treats a date that has passed as not set', () => {
    held.next = { state: 'ready', meeting: { date: '2001-09-01', time: '10:00', place: 'A sample hall', link: '' } }
    render(<NextMeetingCard />)
    expect(screen.getByText(/Held each year in early September/)).toBeTruthy()
    expect(screen.queryByText('A sample hall')).toBeNull()
  })

  it('shows the date, time, place and link of a meeting to come', () => {
    held.next = { state: 'ready', meeting: { date: '2099-09-05', time: '14:30', place: 'A sample hall', link: 'https://example.org/join' } }
    render(<NextMeetingCard />)
    expect(screen.getByText('Saturday, September 5, 2099')).toBeTruthy()
    expect(screen.getByText('2:30 PM Central')).toBeTruthy()
    expect(screen.getByText('A sample hall')).toBeTruthy()
    const link = screen.getByRole('link', { name: /Meeting link/ })
    expect(link.getAttribute('href')).toBe('https://example.org/join')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toContain('noopener')
    expect(link.className).toContain('min-h-11')
  })

  it('leaves out what is not given', () => {
    held.next = { state: 'ready', meeting: { date: '2099-09-05', time: '', place: '', link: '' } }
    render(<NextMeetingCard />)
    expect(screen.getByText('Saturday, September 5, 2099')).toBeTruthy()
    expect(screen.queryByText(/Central/)).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('waits quietly while the setting is read, without saying the meeting is unset', () => {
    held.next = { state: 'loading', meeting: null }
    render(<NextMeetingCard />)
    expect(screen.getByRole('status').textContent).toContain('Loading')
    expect(screen.queryByText(/Held each year/)).toBeNull()
  })
})

describe('the Bylaws page top', () => {
  beforeEach(() => {
    held.bylaws = [
      doc('a', 'bylaws', '2018 Amendments', '2018-09-01'),
      doc('b', 'bylaws', 'By-Laws of a Sample Association (est. 2016)', '2016-09-01', '<h2>Article 1</h2><p>Sample article.</p>'),
      doc('c', 'bylaws', '2016 Amendments', '2016-09-01'),
    ]
  })

  it('opens with the current bylaws as one document with a download, then the amendments as history', async () => {
    render(<CurrentBylaws />)
    const heading = await screen.findByRole('heading', { name: 'Current bylaws, adopted 2016' })
    expect(heading.tagName).toBe('H2')
    expect(screen.getByText(/Amended through 2018/)).toBeTruthy()
    // These sample bylaws carry no file, so there is no download button and no placeholder words.
    expect(screen.queryByRole('link', { name: /Download/ })).toBeNull()
    expect(screen.queryByText(/web page file|PDF/)).toBeNull()
    expect(screen.getByText('Sample article.')).toBeTruthy()
    const history = screen.getByRole('heading', { name: 'Resolutions passed at membership meetings, by year' })
    const items = within(history.closest('section')!).getAllByRole('listitem').map((li) => li.textContent)
    expect(items.map((t) => t?.slice(0, 14))).toEqual(['2018 Amendment', '2016 Amendment'])
    // The current bylaws come before the history on the page.
    expect(heading.compareDocumentPosition(history) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('says above the adopted text that the older initials mean US Chess, and leaves the text as it is', async () => {
    held.bylaws = [doc('b', 'bylaws', 'Sample bylaws', '2016-09-01', '<p>Members of the Federation.</p>')]
    render(<CurrentBylaws />)
    const line = await screen.findByText('Where the bylaws name the national federation by its older initials, they mean US Chess.')
    const text = screen.getByText('Members of the Federation.')
    expect(line.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('offers the document\'s own PDF as a download when it has one at an https address', async () => {
    held.bylaws = [doc('b', 'bylaws', 'Sample bylaws', '2016-09-01', null, 'https://example.org/bylaws.pdf')]
    render(<CurrentBylaws />)
    const download = await screen.findByRole('link', { name: /Download the bylaws \(PDF\)/ })
    expect(download.getAttribute('href')).toBe('https://example.org/bylaws.pdf')
    expect(download.getAttribute('target')).toBe('_blank')
    expect(download.getAttribute('rel')).toContain('noopener')
    expect(download.className).toContain('min-h-11')
  })

  it('draws no download for a file address that is not https', async () => {
    for (const bad of ['http://example.org/b.pdf', 'javascript:alert(1)', '/files/b.pdf']) {
      held.bylaws = [doc('b', 'bylaws', 'Sample bylaws', '2016-09-01', '<p>Text.</p>', bad)]
      render(<CurrentBylaws />)
      await screen.findByRole('heading', { name: 'Current bylaws, adopted 2016' })
      expect(screen.queryByRole('link', { name: /Download/ })).toBeNull()
      cleanup()
    }
  })

  it('names no year when the data has none', async () => {
    held.bylaws = [{ ...doc('b', 'bylaws', 'Sample bylaws', ''), doc_date: null }]
    render(<CurrentBylaws />)
    expect(await screen.findByRole('heading', { name: 'Current bylaws' })).toBeTruthy()
  })
})

describe('the Minutes page', () => {
  const minutes = (years: number[]) => years.map((y) => doc(`m${y}`, 'minutes', `Sample minutes ${y}`, `${y}-09-01`))
  const draw = () => render(<MemoryRouter initialEntries={['/governance/minutes']}><MinutesPage /></MemoryRouter>)

  it('says plainly which years are not posted, from the documents', async () => {
    held.minutes = minutes([2025, 2024, 2023, 2018, 2017])
    draw()
    await waitFor(() => expect(screen.getByText(/Minutes for these years are not posted here: 2019 to 2022\./)).toBeTruthy())
  })

  it('puts that line in the list, between the 2023 and the 2018 minutes, and not at the top of the page', async () => {
    held.minutes = minutes([2025, 2024, 2023, 2018, 2017])
    draw()
    const line = await screen.findByText(/Minutes for these years are not posted here: 2019 to 2022\./)
    // The titles are headings inside each document's button, so they are read as text.
    const titles = [...document.querySelectorAll('h4')].map((h) => h.textContent)
    expect(titles).toEqual(['Sample minutes 2025', 'Sample minutes 2024', 'Sample minutes 2023', 'Sample minutes 2018', 'Sample minutes 2017'])
    const before = screen.getByText('Sample minutes 2023')
    const after = screen.getByText('Sample minutes 2018')
    expect(before.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(line.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getAllByText(/not posted here/)).toHaveLength(1)
  })

  it('says nothing when no year is missing, or with the switch off', async () => {
    held.minutes = minutes([2025, 2024, 2023])
    draw()
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByText(/not posted here/)).toBeNull()
    cleanup()
    held.tidy = false
    held.minutes = minutes([2025, 2020])
    draw()
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByText(/not posted here/)).toBeNull()
  })
})

describe('the Governance menu', () => {
  const labels = () => {
    render(
      <MemoryRouter initialEntries={['/governance/minutes']}>
        <GovLayout title="Meeting minutes" subtitle="Records"><p>Body</p></GovLayout>
      </MemoryRouter>,
    )
    return within(screen.getByRole('navigation', { name: 'Governance' })).getAllByRole('link').map((l) => l.textContent)
  }

  it('drops State Champions with the switch on, and keeps the other six tabs', () => {
    // With newAbout on, the About page's own names (src/lib/pageNames.ts); test/unit/gov-menu-names.test.tsx holds today's labels with it off.
    expect(labels()).toEqual(['About LCA', 'Our history', 'Board and regions', 'Bylaws and rules', 'Minutes', 'Annual meeting'])
  })

  it('keeps State Champions with the switch off', () => {
    held.tidy = false
    expect(labels()).toContain('State champions')
  })
})
