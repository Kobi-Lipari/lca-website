// @vitest-environment jsdom
//
// The site banners panel (src/areas/admin/components/AdminAnnouncementPanel.tsx)
// labels each banner Scheduled, Live or Expired. A banner's start and end are
// typed as Louisiana wall-clock time, so the label has to compare them with
// Louisiana time. It used to compare them with UTC, which called a banner Live
// five or six hours before it went up and Expired as long before it came down.
// The clock is fixed and the list is stood in for; every banner is made up.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiAdminAnnouncement } from '@/lib/api'

const banners = vi.hoisted(() => ({ list: [] as ApiAdminAnnouncement[] }))
vi.mock('@/lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/api')>()
  return { ...real, adminGetAnnouncements: async () => ({ announcements: banners.list }) }
})

const { AdminAnnouncementPanel } = await import('@/areas/admin/components/AdminAnnouncementPanel')

function banner(id: string, message: string, startsAt: string | null, endsAt: string | null): ApiAdminAnnouncement {
  return {
    id, enabled: 1, message, link_url: null, link_label: null, tone: 'gold', size: 'default',
    sort_order: 0, starts_at: startsAt, ends_at: endsAt, updated_at: '2026-10-01 12:00:00',
  }
}

/** The status label shown beside a banner's message. */
async function labelOf(message: string): Promise<string> {
  const item = (await screen.findByText(message)).closest('li')
  if (!item) throw new Error(`no list item for ${message}`)
  const label = within(item).queryByText(/^(Scheduled|Live|Expired|Off)$/)
  return label?.textContent ?? ''
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  banners.list = []
})

describe('the Scheduled, Live and Expired labels read Louisiana time', () => {
  it('at 1:00 PM on Thu, Oct 15, 2026 in Louisiana (6:00 PM UTC)', async () => {
    vi.setSystemTime(Date.UTC(2026, 9, 15, 18, 0))
    banners.list = [
      banner('b1', 'Starts at 2:00 PM', '2026-10-15 14:00:00', null),
      banner('b2', 'Started at noon, ends at 2:00 PM', '2026-10-15 12:00:00', '2026-10-15 14:00:00'),
      banner('b3', 'Ended at noon', null, '2026-10-15 12:00:00'),
      banner('b4', 'Starts at 7:00 PM, typed with a T', '2026-10-15T19:00', null),
    ]
    render(<AdminAnnouncementPanel />)

    expect(await labelOf('Starts at 2:00 PM')).toBe('Scheduled')
    expect(await labelOf('Started at noon, ends at 2:00 PM')).toBe('Live')
    expect(await labelOf('Ended at noon')).toBe('Expired')
    expect(await labelOf('Starts at 7:00 PM, typed with a T')).toBe('Scheduled')
  })

  it('at 11:30 PM on Sat, Jan 9, 2027 in Louisiana, already Sunday in UTC', async () => {
    vi.setSystemTime(Date.UTC(2027, 0, 10, 5, 30))
    banners.list = [
      banner('b1', 'Starts at 11:45 PM Saturday', '2027-01-09 23:45:00', null),
      banner('b2', 'Ends at 12:30 AM Sunday', '2027-01-09 22:00:00', '2027-01-10 00:30:00'),
    ]
    render(<AdminAnnouncementPanel />)

    expect(await labelOf('Starts at 11:45 PM Saturday')).toBe('Scheduled')
    expect(await labelOf('Ends at 12:30 AM Sunday')).toBe('Live')
  })
})

describe('the date fields', () => {
  it('say the times are Louisiana time, and each field points to those words', async () => {
    vi.setSystemTime(Date.UTC(2026, 9, 15, 18, 0))
    render(<AdminAnnouncementPanel />)
    fireEvent.click(await screen.findByRole('button', { name: /Add banner/ }))

    const words = screen.getByText('Times are Louisiana time.')
    for (const name of [/^Starts/, /^Ends/]) {
      expect(screen.getByLabelText(name).getAttribute('aria-describedby')).toBe(words.id)
    }
  })
})
