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
vi.mock('@/lib/supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } } }))

import { MeetingDetailsPanel } from '@/areas/admin/components/MeetingDetailsPanel'
import { AnnualMeetingPage } from '@/pages/AnnualMeetingPage'

const FILLED = { joinUrl: 'https://meet.example.org/j/1000?pwd=sample', meetingId: '100 000 000', passcode: '123456', dialIn: '+1 555 010 0100' }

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

describe('the Admin form', () => {
  it('loads what is saved, labels every box, gives each a 44 pixel height, and saves all four', async () => {
    api.adminGetMeetingDetails.mockResolvedValue({ meeting: FILLED })
    api.adminSaveMeetingDetails.mockImplementation(async (body) => ({ meeting: body }))
    render(<MeetingDetailsPanel />)
    const link = (await screen.findByLabelText('Join link')) as HTMLInputElement
    expect(link.value).toBe(FILLED.joinUrl)
    for (const label of ['Join link', 'Meeting ID', 'Passcode', 'Dial-in number']) {
      expect(screen.getByLabelText(label).className).toContain('min-h-11')
    }
    fireEvent.change(screen.getByLabelText('Passcode'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save meeting details' }))
    await waitFor(() => expect(api.adminSaveMeetingDetails).toHaveBeenCalledWith({ ...FILLED, passcode: '' }))
    expect((await screen.findByRole('status')).textContent).toMatch(/Saved/)
    expect(screen.getByRole('button', { name: 'Save meeting details' }).className).toContain('min-h-11')
  })

  it('refuses a link that is not https before it asks the server, and says why', async () => {
    api.adminGetMeetingDetails.mockResolvedValue({ meeting: { joinUrl: '', meetingId: '', passcode: '', dialIn: '' } })
    render(<MeetingDetailsPanel />)
    fireEvent.change(await screen.findByLabelText('Join link'), { target: { value: 'http://meet.example.org/j/1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save meeting details' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/https/)
    expect(api.adminSaveMeetingDetails).not.toHaveBeenCalled()
  })

  it('shows the server\'s message when a save is refused', async () => {
    api.adminGetMeetingDetails.mockResolvedValue({ meeting: { joinUrl: '', meetingId: '', passcode: '', dialIn: '' } })
    api.adminSaveMeetingDetails.mockRejectedValue(new Error('Forbidden'))
    render(<MeetingDetailsPanel />)
    await screen.findByLabelText('Passcode')
    fireEvent.click(screen.getByRole('button', { name: 'Save meeting details' }))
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
