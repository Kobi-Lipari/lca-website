// @vitest-environment jsdom
//
// The one Email page (src/areas/admin/mail/MailPage.tsx), drawn as the route draws it while mailOnePage is on: the
// three tabs kept in the address, the Write cards for each sender, the Requests tab, and the Sent tab with Stop on a
// newsletter that is sending, a letter to chosen people waiting for its time with Change the time and Stop it, and the
// Not delivered list only while mailTools is on. The Media manager seat is shown what the server answers it (decision
// 110), and the newsletter's sends from its list while the server refuses it. Calls are answered through the mocked
// '@/lib/api'; the Not delivered list's own through a stand-in for fetch. Every name, subject and address here is made up.
import { ApiError } from '@/lib/http'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { AuthContext } from '@/contexts/auth-context'
import { MediaManagerAnswerContext } from '@/areas/admin/mediaManagerAnswer'
import { NEWSLETTER_LIST_ID } from '@domain/mail/lists'

const flags = vi.hoisted(() => ({ mailTools: false, mailTournaments: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      mailLists: true,
      mailOnePage: true,
      // Shipped on; this file reads the Requests tab as the pointer it is with the tab's own switch off (test/unit/mail-requests-tab.test.tsx reads it on).
      mailRequestsTab: false,
      get mailTools() { return flags.mailTools },
      get mailTournaments() { return flags.mailTournaments },
    },
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'sample-session-token' } } }) } },
}))
const api = vi.hoisted(() => ({
  getCampaigns: vi.fn(),
  getNewsletter: vi.fn(),
  stopNewsletter: vi.fn(),
  changeCampaignSchedule: vi.fn(),
  stopCampaignSchedule: vi.fn(),
}))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getCampaigns: api.getCampaigns,
  getNewsletter: api.getNewsletter,
  stopNewsletter: api.stopNewsletter,
  changeCampaignSchedule: api.changeCampaignSchedule,
  stopCampaignSchedule: api.stopCampaignSchedule,
}))

const { MailPage } = await import('@/areas/admin/mail/MailPage')

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 30)))

const NEWSLETTER_SENDING = {
  id: 'send-newsletter', subject: 'Sample December newsletter', totalRecipients: 1200, sentCount: 400, failedCount: 0,
  skippedCount: 0, status: 'sending' as const, createdAt: '2026-12-03 15:00:00', completedAt: null,
}
const PEOPLE_SENT = {
  id: 'send-people', subject: 'Sample note to two players', total_recipients: 2, sent_count: 2, failed_count: 0,
  status: 'completed' as const, created_at: '2026-12-02 15:00:00', completed_at: '2026-12-02 15:01:00',
}
/** A letter to chosen people waiting for 7:00 PM Central on Tuesday, December 15, 2026, and one held. */
const PEOPLE_WAITING = {
  kind: 'schedule' as const, id: 'sched-sample', subject: 'Sample note for later', total_recipients: 3, sent_count: 0, failed_count: 0,
  status: 'scheduled' as const, created_at: '2026-12-04 16:00:00', completed_at: null, send_at: '2026-12-16 01:00:00', scheduled_by_name: 'Player One', held_reason: null,
}
const PEOPLE_HELD = {
  kind: 'schedule' as const, id: 'sched-held', subject: 'Sample held note', total_recipients: 2, sent_count: 0, failed_count: 0,
  status: 'held' as const, created_at: '2026-12-01 16:00:00', completed_at: '2026-12-02 01:00:00', send_at: '2026-12-02 01:00:00', scheduled_by_name: null,
  held_reason: 'Not sent: sending later was turned off before its time.',
}
const NEWSLETTER_AS_CAMPAIGN = {
  id: 'send-newsletter', subject: 'Sample December newsletter', total_recipients: 1200, sent_count: 400, failed_count: 0,
  status: 'sending' as const, created_at: '2026-12-03 15:00:00', completed_at: null,
}

type Who = 'admin' | 'president' | 'mediaManager' | 'observer' | 'member'

function draw(who: Who, path = '/admin/mail') {
  const role = who === 'admin' ? 'lca_admin' : who === 'observer' ? 'lca_observer' : who === 'mediaManager' ? 'lca_officer' : 'member'
  const seats = who === 'president' ? [{ slug: 'president' }] : []
  const auth = { role, seats, assuranceLevel: 'aal2', member: { id: 'member-sample' }, user: { id: 'member-sample' } } as unknown as AuthContextValue
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthContext.Provider value={auth}>
        <MediaManagerAnswerContext.Provider value={{ asking: false, mediaManager: who === 'mediaManager', secondFactor: true }}>
          <Routes>
            <Route path="/admin/mail" element={<MailPage />} />
            <Route path="/admin" element={<p>Admin panel</p>} />
          </Routes>
        </MediaManagerAnswerContext.Provider>
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

let asked: string[] = []
beforeEach(() => {
  flags.mailTools = false
  flags.mailTournaments = false
  api.getCampaigns.mockReset().mockResolvedValue([PEOPLE_SENT, NEWSLETTER_AS_CAMPAIGN])
  api.getNewsletter.mockReset().mockResolvedValue({
    list: { id: NEWSLETTER_LIST_ID, name: 'LCA newsletter' },
    from: 'Sample Sender <newsletter@example.org>',
    sendsThrough: 'ses',
    summary: { addresses: 12, turnedOff: 1, stoppedAll: 1, doNotSend: 1, willGet: 9, recent: [NEWSLETTER_SENDING], waits: null },
  })
  api.stopNewsletter.mockReset().mockResolvedValue({ stopped: 800 })
  api.changeCampaignSchedule.mockReset()
  api.stopCampaignSchedule.mockReset()
  asked = []
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    asked.push(url)
    if (url === '/api/admin/mail/not-delivered') {
      return new Response(JSON.stringify({ since: '2026-11-28 03:29:00', addresses: [], more: false, bounceRate: { bounces: 0, sent: 40, percent: 0 } }), { status: 200 })
    }
    return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the tabs', () => {
  it('opens on Write, with the three tabs as links that keep the tab in the address', async () => {
    draw('admin')
    await settle()
    const tabs = within(screen.getByRole('navigation', { name: 'Email' })).getAllByRole('link')
    expect(tabs.map((t) => t.textContent)).toEqual(['Write', 'Requests', 'Sent'])
    expect(tabs.map((t) => t.getAttribute('href'))).toEqual(['/admin/mail', '/admin/mail?tab=requests', '/admin/mail?tab=sent'])
    expect(tabs[0].getAttribute('aria-current')).toBe('page')
    expect(tabs[1].getAttribute('aria-current')).toBeNull()
    for (const tab of tabs) expect(tab.className).toContain('min-h-11')
    expect(screen.getByRole('heading', { level: 1, name: 'Email' })).toBeTruthy()
  })

  it('opens the tab the address names', async () => {
    draw('admin', '/admin/mail?tab=requests')
    await settle()
    expect(screen.getByRole('link', { name: 'Requests' }).getAttribute('aria-current')).toBe('page')
    // With mailAsk on, the requests are with the tournament advertisement, and the tab links there.
    expect(screen.getByText(/Club requests are with the tournament advertisement\./)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'See the requests' }).getAttribute('href')).toBe('/admin/mail/newsletter?kind=tournament')
    // Neither Write's cards nor Sent's calls.
    expect(screen.queryByRole('heading', { name: 'What are you sending?' })).toBeNull()
    expect(api.getCampaigns).not.toHaveBeenCalled()
  })
})

describe('Write', () => {
  it('offers an LCA admin the newsletter and a letter to chosen people, each with Start', async () => {
    draw('admin')
    await settle()
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['The newsletter', 'A letter to chosen people'])
    expect(screen.getByRole('link', { name: 'Start: The newsletter' }).getAttribute('href')).toBe('/admin/mail/newsletter')
    expect(screen.getByRole('link', { name: 'Start: A letter to chosen people' }).getAttribute('href')).toBe('/admin/mail?tab=write&kind=people')
  })

  it('offers the advertisement too while tournament announcements are on', async () => {
    flags.mailTournaments = true
    draw('president')
    await settle()
    expect(screen.getByRole('link', { name: 'Start: A tournament advertisement' }).getAttribute('href')).toBe('/admin/mail/newsletter?kind=tournament')
  })

  it('names under the title exactly the kinds of email offered', async () => {
    draw('admin')
    await settle()
    expect(screen.getByText('Write the newsletter or a letter to chosen people, and see what was sent.')).toBeTruthy()
  })

  it('offers the Media manager seat a letter to chosen people too, since decision 110', async () => {
    draw('mediaManager')
    await settle()
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['The newsletter', 'A letter to chosen people'])
    expect(screen.getByRole('link', { name: 'Start: A letter to chosen people' }).getAttribute('href')).toBe('/admin/mail?tab=write&kind=people')
  })
})

describe('Sent', () => {
  it('lists every send for an LCA admin, with its state in words, and Stop only on the newsletter that is sending', async () => {
    draw('admin', '/admin/mail?tab=sent')
    await settle()
    const rows = screen.getAllByRole('listitem').filter((li) => li.closest('ul')?.previousElementSibling !== null)
    const sendRows = rows.filter((li) => /Sample/.test(li.textContent ?? ''))
    expect(sendRows.map((li) => within(li).getByText(/^Sample/).textContent)).toEqual(['Sample December newsletter', 'Sample note to two players'])
    expect(within(sendRows[0]).getByText('Sending')).toBeTruthy()
    expect(within(sendRows[0]).getByText('400 of 1,200 sent.')).toBeTruthy()
    expect(within(sendRows[1]).getByText('Sent')).toBeTruthy()
    expect(within(sendRows[1]).queryByRole('button')).toBeNull()
    // A weekday on every date.
    expect(within(sendRows[0]).getByText(/^Thu, Dec 3, 2026 at /)).toBeTruthy()
    expect(within(sendRows[0]).getByRole('button', { name: 'Stop sending: Sample December newsletter' })).toBeTruthy()
  })

  it('stops the newsletter after one question, and says how many were not sent it', async () => {
    vi.stubGlobal('confirm', vi.fn(() => true))
    draw('admin', '/admin/mail?tab=sent')
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Stop sending: Sample December newsletter' }))
    await settle()
    expect(api.stopNewsletter).toHaveBeenCalledWith('newsletter')
    expect(screen.getByText('Stopped. 800 people were not sent it.')).toBeTruthy()
  })

  it('stops nothing when the row is no longer the one sending, and says so', async () => {
    vi.stubGlobal('confirm', vi.fn(() => true))
    draw('admin', '/admin/mail?tab=sent')
    await settle()
    // Before Stop, the newsletter finished.
    api.getNewsletter.mockResolvedValue({
      list: { id: NEWSLETTER_LIST_ID, name: 'LCA newsletter' }, from: '', sendsThrough: 'ses',
      summary: { addresses: 12, turnedOff: 1, stoppedAll: 1, doNotSend: 1, willGet: 9, recent: [{ ...NEWSLETTER_SENDING, status: 'completed', sentCount: 1200 }], waits: null },
    })
    api.getCampaigns.mockResolvedValue([PEOPLE_SENT, { ...NEWSLETTER_AS_CAMPAIGN, status: 'completed', sent_count: 1200 }])
    fireEvent.click(screen.getByRole('button', { name: 'Stop sending: Sample December newsletter' }))
    await settle()
    expect(api.stopNewsletter).not.toHaveBeenCalled()
    expect(screen.getByText('"Sample December newsletter" is no longer sending. Nothing was stopped.')).toBeTruthy()
  })

  it('names the send in the question Stop asks', async () => {
    const confirm = vi.fn(() => false)
    vi.stubGlobal('confirm', confirm)
    draw('admin', '/admin/mail?tab=sent')
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Stop sending: Sample December newsletter' }))
    expect(confirm).toHaveBeenCalledWith('Stop the newsletter "Sample December newsletter"? People not reached yet will not get it.')
  })

  it('stops nothing when the question is answered no', async () => {
    vi.stubGlobal('confirm', vi.fn(() => false))
    draw('admin', '/admin/mail?tab=sent')
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Stop sending: Sample December newsletter' }))
    await settle()
    expect(api.stopNewsletter).not.toHaveBeenCalled()
  })

  it('shows the Media manager seat what the server answers it, as the server filters it (decision 110)', async () => {
    // The server's answer for the seat: the newsletter's send and the seat's own letter, never anyone else's.
    api.getCampaigns.mockResolvedValue([NEWSLETTER_AS_CAMPAIGN, { ...PEOPLE_SENT, id: 'send-own', subject: 'Sample note of the seat\'s own' }])
    draw('mediaManager', '/admin/mail?tab=sent')
    await settle()
    expect(api.getCampaigns).toHaveBeenCalled()
    expect(screen.getByText('Sample December newsletter')).toBeTruthy()
    expect(screen.getByText('Sample note of the seat\'s own')).toBeTruthy()
    expect(screen.queryByText('Sample note to two players')).toBeNull()
    expect(screen.getByText('Recent newsletters, tournament advertisements and your letters to chosen people, newest first.')).toBeTruthy()
  })

  it('shows the Media manager seat the newsletter sends from its list while the server refuses it every send', async () => {
    api.getCampaigns.mockRejectedValue(new ApiError('Only LCA admins and the president can send group email.', 403))
    draw('mediaManager', '/admin/mail?tab=sent')
    await settle()
    expect(screen.getByText('Sample December newsletter')).toBeTruthy()
    expect(screen.queryByText('Sample note to two players')).toBeNull()
    expect(screen.queryByText('The list could not be loaded.')).toBeNull()
    // Its own letters are not named while the server has not answered them.
    expect(screen.getByText('Recent newsletters and tournament advertisements, newest first.')).toBeTruthy()
  })

  it('says a state it does not know plainly, never as sending, and offers nothing to press', async () => {
    api.getCampaigns.mockResolvedValue([{ ...PEOPLE_SENT, id: 'send-odd', subject: 'Sample note in a new state', status: 'paused' }])
    draw('admin', '/admin/mail?tab=sent')
    await settle()
    const row = screen.getByText('Sample note in a new state').closest('li') as HTMLElement
    expect(within(row).getByText('State not known')).toBeTruthy()
    expect(within(row).queryByText('Sending')).toBeNull()
    expect(within(row).queryByRole('button')).toBeNull()
  })

  it('shows a letter waiting for its time as Scheduled, with the clock, its time in words, Change the time and Stop it', async () => {
    api.getCampaigns.mockResolvedValue([PEOPLE_WAITING, PEOPLE_SENT, PEOPLE_HELD])
    draw('admin', '/admin/mail?tab=sent')
    await settle()
    const row = screen.getByText('Sample note for later').closest('li') as HTMLElement
    expect(within(row).getByText('Scheduled')).toBeTruthy()
    expect(within(row).getByText('Scheduled for Tuesday, December 15, 2026 at 7:00 PM')).toBeTruthy()
    expect(within(row).getByText('To 3 people.')).toBeTruthy()
    // The state is said in words beside a mark, never by colour alone.
    expect(within(row).getByText('Scheduled').closest('span')?.querySelector('svg')).toBeTruthy()
    expect(within(row).getByRole('button', { name: 'Change the time: Sample note for later' })).toBeTruthy()
    expect(within(row).getByRole('button', { name: 'Stop it: Sample note for later' })).toBeTruthy()
    expect(within(row).queryByRole('button', { name: /Stop sending/ })).toBeNull()
  })

  it('shows a held letter as Not sent, with the reason in the server\'s words, and nothing to press', async () => {
    api.getCampaigns.mockResolvedValue([PEOPLE_WAITING, PEOPLE_SENT, PEOPLE_HELD])
    draw('admin', '/admin/mail?tab=sent')
    await settle()
    const row = screen.getByText('Sample held note').closest('li') as HTMLElement
    expect(within(row).getByText('Not sent')).toBeTruthy()
    expect(within(row).getByText('Not sent: sending later was turned off before its time.')).toBeTruthy()
    expect(within(row).queryByRole('button')).toBeNull()
  })

  it('stops a waiting letter from its row after one question, and reads the list again', async () => {
    api.getCampaigns.mockResolvedValue([PEOPLE_WAITING])
    api.stopCampaignSchedule.mockResolvedValue({ scheduleId: 'sched-sample', status: 'stopped', heldReason: 'Not sent: the send was stopped.', notSent: 3 })
    draw('admin', '/admin/mail?tab=sent')
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Stop it: Sample note for later' }))
    expect(screen.getByRole('alertdialog', { name: 'Stop it?' })).toBeTruthy()
    api.getCampaigns.mockResolvedValue([])
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Stop it' }))
    await settle()
    expect(api.stopCampaignSchedule).toHaveBeenCalledWith('sched-sample')
    expect(screen.getByText('"Sample note for later": Not sent: the send was stopped.')).toBeTruthy()
    // The row and its buttons are gone, so the focus is on the line that says what happened.
    expect(document.activeElement).toBe(screen.getByText('"Sample note for later": Not sent: the send was stopped.'))
  })

  it('says the server\'s words when a waiting letter cannot be stopped', async () => {
    api.getCampaigns.mockResolvedValue([PEOPLE_WAITING])
    api.stopCampaignSchedule.mockRejectedValue(new ApiError('This email is no longer waiting for its time, so there was nothing to stop.', 409))
    draw('admin', '/admin/mail?tab=sent')
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Stop it: Sample note for later' }))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Stop it' }))
    await settle()
    expect(screen.getByText('This email is no longer waiting for its time, so there was nothing to stop.')).toBeTruthy()
  })

  it('says its own words, not the browser\'s, when a stop gets no answer', async () => {
    api.getCampaigns.mockResolvedValue([PEOPLE_WAITING])
    api.stopCampaignSchedule.mockRejectedValue(new TypeError('Failed to fetch'))
    draw('admin', '/admin/mail?tab=sent')
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Stop it: Sample note for later' }))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Stop it' }))
    await settle()
    expect(document.body.textContent).not.toContain('Failed to fetch')
    expect(screen.getByText('It could not be stopped. Try again.')).toBeTruthy()
  })

  it('keeps the list drawn when a later read fails, and says it could not be loaded only with nothing to show', async () => {
    api.getCampaigns.mockResolvedValue([PEOPLE_WAITING])
    api.stopCampaignSchedule.mockResolvedValue({ scheduleId: 'sched-sample', status: 'stopped', heldReason: 'Not sent: the send was stopped.', notSent: 3 })
    draw('admin', '/admin/mail?tab=sent')
    await settle()
    // The read made after the stop fails: the list read before stays, and nothing says it could not be loaded.
    api.getCampaigns.mockRejectedValue(new Error('offline'))
    fireEvent.click(screen.getByRole('button', { name: 'Stop it: Sample note for later' }))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Stop it' }))
    await settle()
    expect(screen.queryByText('The list could not be loaded.')).toBeNull()
    expect(screen.getByText('Sample note for later')).toBeTruthy()
  })

  it('says so when nothing was sent', async () => {
    api.getCampaigns.mockResolvedValue([])
    api.getNewsletter.mockResolvedValue({
      list: { id: NEWSLETTER_LIST_ID, name: 'LCA newsletter' }, from: '', sendsThrough: 'ses',
      summary: { addresses: 0, turnedOff: 0, stoppedAll: 0, doNotSend: 0, willGet: 0, recent: [], waits: null },
    })
    draw('admin', '/admin/mail?tab=sent')
    await settle()
    expect(screen.getByText('Nothing has been sent yet.')).toBeTruthy()
  })

  it('offers Try again when the list cannot be loaded', async () => {
    api.getCampaigns.mockRejectedValueOnce(new Error('offline'))
    draw('admin', '/admin/mail?tab=sent')
    await settle()
    expect(screen.getByText('The list could not be loaded.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await settle()
    expect(screen.getByText('Sample December newsletter')).toBeTruthy()
  })

  it('draws the Not delivered list only while mailTools is on', async () => {
    draw('admin', '/admin/mail?tab=sent')
    await settle()
    expect(asked).not.toContain('/api/admin/mail/not-delivered')
    cleanup()
    flags.mailTools = true
    draw('admin', '/admin/mail?tab=sent')
    await settle()
    expect(asked).toContain('/api/admin/mail/not-delivered')
  })
})

describe('who is let in', () => {
  it('tells an LCA Observer who sends no email who the page is for', async () => {
    draw('observer')
    await settle()
    expect(screen.getByText('The Email page is for LCA admins and the holders of the President and Media manager seats.')).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: 'Email' })).toBeNull()
  })

  it('sends anyone else to Admin', async () => {
    draw('member')
    await settle()
    expect(screen.getByText('Admin panel')).toBeTruthy()
  })
})
