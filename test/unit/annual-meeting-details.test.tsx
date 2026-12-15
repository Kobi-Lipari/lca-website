// @vitest-environment jsdom
// The annual meeting page draws only the join details that are filled in, and the Admin form that fills them in.
// Every value is made up. A last test reads the source tree for the kind of live meeting link the page once held.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  getMeetingDetails: vi.fn(),
  adminGetMeetingDetails: vi.fn(),
  adminSaveMeetingDetails: vi.fn(),
}))
vi.mock('@/lib/api', () => api)
// On since the governance tidy-up's switch-on; held off here, so the page is as it was. test/unit/governance-tidy.test.tsx holds it with it on.
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, governanceTidy: false } }
})
vi.mock('@/lib/supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } } }))

import { EMPTY_MEETING } from '@domain/meeting/details'
import { MeetingDetailsPanel } from '@/areas/admin/components/MeetingDetailsPanel'
import { AnnualMeetingPage } from '@/pages/AnnualMeetingPage'

const FILLED = { joinUrl: 'https://example.zoom.us/my/lcasample', meetingId: '100 000 000', passcode: '123456', dialIn: '+1 555 010 0100' }

function page() {
  return render(<MemoryRouter><AnnualMeetingPage /></MemoryRouter>)
}

beforeEach(() => vi.clearAllMocks())
afterEach(cleanup)

describe('the public page', () => {
  it('says the details will be posted when nothing is filled in, and shows no link, ID, passcode or number', async () => {
    api.getMeetingDetails.mockResolvedValue({ meeting: {} })
    const { container } = page()
    expect(await screen.findByText('Meeting details will be posted here.')).toBeTruthy()
    expect(container.querySelector('a[href^="http"], a[href^="tel:"]')).toBeNull()
    expect(screen.queryByText('Meeting ID')).toBeNull()
    expect(screen.queryByText('Passcode')).toBeNull()
  })

  it('says the same when the details cannot be read', async () => {
    api.getMeetingDetails.mockRejectedValue(new Error('down'))
    page()
    expect(await screen.findByText('Meeting details will be posted here.')).toBeTruthy()
  })

  it('draws every filled-in detail, with 44 pixel targets for the links', async () => {
    api.getMeetingDetails.mockResolvedValue({ meeting: FILLED })
    const { container } = page()
    const join = await screen.findByRole('link', { name: /Join online/ })
    expect(join.getAttribute('href')).toBe(FILLED.joinUrl)
    expect(join.getAttribute('rel')).toContain('noopener')
    expect(join.className).toContain('min-h-11')
    expect(screen.getByText(FILLED.meetingId)).toBeTruthy()
    expect(screen.getByText(FILLED.passcode)).toBeTruthy()
    const phone = container.querySelector('a[href="tel:+15550100100"]')
    expect(phone?.className).toContain('min-h-11')
    expect(container.querySelector('a[href^="tel:+15550100100,,100000000%23,,,,*123456%23"]')).not.toBeNull()
    expect(screen.queryByText('Meeting details will be posted here.')).toBeNull()
  })

  it('draws only what is filled in', async () => {
    api.getMeetingDetails.mockResolvedValue({ meeting: { meetingId: '100 000 000' } })
    const { container } = page()
    expect(await screen.findByText('Meeting ID')).toBeTruthy()
    expect(screen.queryByText('Passcode')).toBeNull()
    expect(screen.queryByText('Join by phone')).toBeNull()
    expect(container.querySelector('a[href^="http"]')).toBeNull()
  })

  it('does not draw a link that is not https', async () => {
    api.getMeetingDetails.mockResolvedValue({ meeting: { joinUrl: 'javascript:alert(1)' } })
    const { container } = page()
    expect(await screen.findByText('Meeting details will be posted here.')).toBeTruthy()
    expect(container.querySelector('a[href^="javascript"]')).toBeNull()
  })
})

describe('the page\'s own words and times', () => {
  it('says its default title and intro, and shows no date or countdown, while none is set', async () => {
    api.getMeetingDetails.mockResolvedValue({ meeting: {} })
    page()
    expect(await screen.findByRole('heading', { level: 1, name: 'Annual business meeting' })).toBeTruthy()
    expect(screen.getByText(/Open to all members/)).toBeTruthy()
    expect(screen.queryByText(/Central/)).toBeNull()
    expect(screen.queryByText(/In \d+/)).toBeNull()
  })

  it('draws the editor\'s title, intro, agenda, and the start in Central time with its countdown', async () => {
    const soon = new Date(Date.now() + 3 * 86_400_000)
    const pad = (n: number) => String(n).padStart(2, '0')
    // A Central wall-clock start about three days out; the page words it with its weekday and "Central".
    const startsAt = `${soon.getUTCFullYear()}-${pad(soon.getUTCMonth() + 1)}-${pad(soon.getUTCDate())} 12:00`
    api.getMeetingDetails.mockResolvedValue({ meeting: { title: 'Sample spring meeting', intro: 'A sample intro line.', agenda: 'First item\nSecond item', startsAt } })
    page()
    expect(await screen.findByRole('heading', { level: 1, name: 'Sample spring meeting' })).toBeTruthy()
    expect(screen.getByText('A sample intro line.')).toBeTruthy()
    expect(screen.getByText(/12:00 PM Central/)).toBeTruthy()
    expect(screen.getByText(/^In \d+ day/)).toBeTruthy()
    const agenda = screen.getByText(/First item/)
    expect(agenda.textContent).toBe('First item\nSecond item')
    expect(agenda.tagName).toBe('P')
  })

  it('says the meeting has ended once its length has run', async () => {
    api.getMeetingDetails.mockResolvedValue({ meeting: { startsAt: '2020-01-05 12:00', lengthMinutes: '60' } })
    page()
    expect(await screen.findByText('This meeting has ended')).toBeTruthy()
  })
})

describe('the Admin form', () => {
  it('loads what is saved, labels every box, gives each a 44 pixel height, and saves all four', async () => {
    api.adminGetMeetingDetails.mockResolvedValue({ meeting: FILLED })
    api.adminSaveMeetingDetails.mockImplementation(async (body) => ({ meeting: body }))
    render(<MeetingDetailsPanel />)
    const link = (await screen.findByLabelText('Join link')) as HTMLInputElement
    expect(link.value).toBe(FILLED.joinUrl)
    for (const label of ['Page title', 'Intro line', 'Start', 'Length', 'Agenda note', 'Join link', 'Meeting ID', 'Passcode', 'Dial-in number', 'Banner lead time']) {
      if (label !== 'Agenda note') expect(screen.getByLabelText(label).className).toContain('min-h-11')
    }
    expect(screen.getByLabelText('Banner with a Join link on every page').className).toContain('min-h-11')
    fireEvent.change(screen.getByLabelText('Passcode'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save meeting page' }))
    await waitFor(() => expect(api.adminSaveMeetingDetails).toHaveBeenCalledWith({ ...EMPTY_MEETING, ...FILLED, passcode: '' }))
    expect((await screen.findByRole('status')).textContent).toMatch(/Saved/)
    expect(screen.getByRole('button', { name: 'Save meeting page' }).className).toContain('min-h-11')
  })

  it('refuses a link that is not https before it asks the server, and says why', async () => {
    api.adminGetMeetingDetails.mockResolvedValue({ meeting: { ...EMPTY_MEETING } })
    render(<MeetingDetailsPanel />)
    fireEvent.change(await screen.findByLabelText('Join link'), { target: { value: 'http://meet.example.org/j/1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save meeting page' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/https/)
    expect(api.adminSaveMeetingDetails).not.toHaveBeenCalled()
  })

  it('shows the server\'s message when a save is refused', async () => {
    api.adminGetMeetingDetails.mockResolvedValue({ meeting: { ...EMPTY_MEETING } })
    api.adminSaveMeetingDetails.mockRejectedValue(new Error('Forbidden'))
    render(<MeetingDetailsPanel />)
    await screen.findByLabelText('Passcode')
    fireEvent.click(screen.getByRole('button', { name: 'Save meeting page' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Forbidden')
  })
})

describe('the source tree', () => {
  it('holds no live meeting link or invitation passcode', () => {
    const hits: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        if (['node_modules', '.git', 'dist', '.wrangler'].includes(name)) continue
        const path = join(dir, name)
        if (statSync(path).isDirectory()) { walk(path); continue }
        if (!/\.(tsx?|md|json|html|sql|css)$/.test(name) || path.endsWith('annual-meeting-details.test.tsx')) continue
        if (/zoom\.us\/j\/\d|zoom\.us\/[^\s"']*pwd=/i.test(readFileSync(path, 'utf8'))) hits.push(path)
      }
    }
    for (const dir of ['src', 'functions', 'domain', 'test', 'docs', 'migrations', 'scripts', 'public']) walk(join(process.cwd(), dir))
    expect(hits).toEqual([])
  })
})
