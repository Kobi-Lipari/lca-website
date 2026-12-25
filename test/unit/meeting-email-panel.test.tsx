// @vitest-environment jsdom
// The "Email everyone to join" panel: it makes the letter through the newsletter's own calls, shows the count and a
// confirm step before anything is scheduled, sends a test to the editor first on request, and says so when the newsletter
// refuses. Every value is made up.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  adminGetMeetingDetails: vi.fn(),
  startNewsletterIssue: vi.fn(),
  saveNewsletterIssue: vi.fn(),
  sendNewsletterIssue: vi.fn(),
  sendNewsletterIssueTest: vi.fn(),
  scheduleNewsletterIssue: vi.fn(),
}))
vi.mock('@/lib/api', () => api)
vi.mock('@/lib/supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } } }))

import { EMPTY_MEETING } from '@domain/meeting/details'
import { MeetingEmailPanel } from '@/areas/admin/components/MeetingEmailPanel'

const YEAR = new Date().getUTCFullYear() + 1
// The weekday of September 4 next year, which is a Saturday only in some years.
const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(Date.UTC(YEAR, 8, 4)).getUTCDay()]
const SAVED = { ...EMPTY_MEETING, startsAt: `${YEAR}-09-05 16:30`, joinUrl: 'https://example.zoom.us/my/lcasample', title: 'Sample spring meeting' }

beforeEach(() => {
  vi.clearAllMocks()
  api.adminGetMeetingDetails.mockResolvedValue({ meeting: SAVED })
  api.startNewsletterIssue.mockResolvedValue({ started: { issue: { id: 'issue-1', version: 1 } } })
  api.saveNewsletterIssue.mockResolvedValue({ saved: { id: 'issue-1', version: 2, savedAt: '', bodyHtml: null } })
  api.sendNewsletterIssue.mockResolvedValue({ count: 42 })
  api.sendNewsletterIssueTest.mockResolvedValue({ sent: { to: 'me@example.org' } })
  api.scheduleNewsletterIssue.mockResolvedValue({ scheduled: { version: 3, schedule: null } })
})
afterEach(cleanup)

describe('the Email everyone panel', () => {
  it('asks for a start and a link first when they are not saved', async () => {
    api.adminGetMeetingDetails.mockResolvedValue({ meeting: { ...EMPTY_MEETING } })
    render(<MeetingEmailPanel />)
    expect(await screen.findByText(/Save a start time and a Zoom link above first/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Email everyone to join' })).toBeNull()
  })

  it('confirms, makes the letter through the newsletter calls, shows the count, tests, confirms the time, then schedules at 24 hours before', async () => {
    render(<MeetingEmailPanel />)
    fireEvent.click(await screen.findByRole('button', { name: 'Email everyone to join' }))
    expect(screen.getByText(/takes the place of any newsletter letter that is open/)).toBeTruthy()
    expect(api.startNewsletterIssue).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Make the email' }))
    expect(await screen.findByTestId('recipient-count')).toBeTruthy()
    expect(screen.getByTestId('recipient-count').textContent).toBe('It goes to 42 people.')
    expect(api.startNewsletterIssue).toHaveBeenCalledWith(expect.objectContaining({ from: 'blank' }))
    const saveArg = api.saveNewsletterIssue.mock.calls[0][0]
    expect(saveArg).toMatchObject({ id: 'issue-1', version: 1 })
    expect(saveArg.bodyHtml).toContain('https://example.zoom.us/my/lcasample')
    expect(api.sendNewsletterIssue).toHaveBeenCalledWith({ issueId: 'issue-1', version: 2, countOnly: true })

    fireEvent.click(screen.getByRole('button', { name: 'Send me a test' }))
    await waitFor(() => expect(api.sendNewsletterIssueTest).toHaveBeenCalledWith({ issueId: 'issue-1', version: 2 }))
    expect((await screen.findAllByRole('status'))[0].textContent).toMatch(/A test went to me@example.org/)

    expect((screen.getByLabelText('Send it at (Central time)') as HTMLInputElement).value).toBe(`${YEAR}-09-04T16:30`)
    fireEvent.click(screen.getByRole('button', { name: 'Schedule it' }))
    expect(api.scheduleNewsletterIssue).not.toHaveBeenCalled()
    expect(screen.getByText(`Send to 42 people on ${WEEKDAY}, September 4, ${YEAR} at 4:30 PM Central?`)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Yes, schedule it' }))
    await waitFor(() => expect(api.scheduleNewsletterIssue).toHaveBeenCalledWith({ issueId: 'issue-1', version: 2, day: `${YEAR}-09-04`, time: '16:30' }))
    expect(await screen.findByText(/Scheduled for/)).toBeTruthy()
  })

  it('offers the reminder one hour before the start', async () => {
    render(<MeetingEmailPanel />)
    fireEvent.change(await screen.findByLabelText('Which email'), { target: { value: 'reminder' } })
    fireEvent.click(screen.getByRole('button', { name: 'Email everyone to join' }))
    fireEvent.click(screen.getByRole('button', { name: 'Make the email' }))
    await screen.findByTestId('recipient-count')
    expect((screen.getByLabelText('Send it at (Central time)') as HTMLInputElement).value).toBe(`${YEAR}-09-05T15:30`)
  })

  it('says why when the newsletter has a letter waiting, and writes nothing else', async () => {
    api.startNewsletterIssue.mockResolvedValue({ refused: { error: 'A newsletter letter is already scheduled.', reason: 'scheduled', changedBy: null, changedAt: '' } })
    render(<MeetingEmailPanel />)
    fireEvent.click(await screen.findByRole('button', { name: 'Email everyone to join' }))
    fireEvent.click(screen.getByRole('button', { name: 'Make the email' }))
    expect((await screen.findByRole('alert')).textContent).toBe('A newsletter letter is already scheduled.')
    expect(api.saveNewsletterIssue).not.toHaveBeenCalled()
    expect(api.scheduleNewsletterIssue).not.toHaveBeenCalled()
  })

  it('refuses a time that is already past, in words, before it asks the server', async () => {
    render(<MeetingEmailPanel />)
    fireEvent.click(await screen.findByRole('button', { name: 'Email everyone to join' }))
    fireEvent.click(screen.getByRole('button', { name: 'Make the email' }))
    await screen.findByTestId('recipient-count')
    fireEvent.change(screen.getByLabelText('Send it at (Central time)'), { target: { value: '2020-01-01T09:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Schedule it' }))
    expect((await screen.findByRole('alert')).textContent).toBeTruthy()
    expect(api.scheduleNewsletterIssue).not.toHaveBeenCalled()
  })

  it('gives every control a 44 pixel height', async () => {
    render(<MeetingEmailPanel />)
    expect((await screen.findByRole('button', { name: 'Email everyone to join' })).className).toContain('min-h-11')
    expect(screen.getByLabelText('Which email').className).toContain('min-h-11')
  })
})
