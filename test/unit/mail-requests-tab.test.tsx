// @vitest-environment jsdom
//
// The Email page's Requests tab (src/areas/admin/mail/RequestsList.tsx), drawn while mailAsk and mailRequestsTab are
// both on: each open club request, oldest first, with its event, days and club, who asked and on which day, its
// subject and where it stands; Start the advertisement from it, or Decline it with one of the fixed reasons; the tab
// counts what waits. With either switch off the tab keeps its line and asks for nothing. Every name here is made up.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { AuthContext } from '@/contexts/auth-context'
import { MediaManagerAnswerContext } from '@/areas/admin/mediaManagerAnswer'
import { DECLINE_REASONS } from '@domain/mail/announceRequests'

const flags = vi.hoisted(() => ({ mailAsk: true, mailRequestsTab: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      mailLists: true,
      mailOnePage: true,
      get mailAsk() { return flags.mailAsk },
      get mailRequestsTab() { return flags.mailRequestsTab },
    },
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'sample-session-token' } } }) } },
}))
const api = vi.hoisted(() => ({
  getOpenAnnounceRequests: vi.fn(),
  declineAnnounceRequest: vi.fn(),
  startNewsletterIssue: vi.fn(),
}))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  ...api,
}))

const { MailPage } = await import('@/areas/admin/mail/MailPage')

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 30)))

const ASKED = {
  id: 'request-one', version: 2, eventKind: 'tournament' as const, eventId: 'event-one', eventName: 'Sample Winter Open',
  startDate: '2027-01-09', endDate: '2027-01-10', clubName: 'Sample Chess Club', askedBy: 'Player One',
  askedAt: '2026-12-07 18:00:00', subject: 'Play in the Sample Winter Open', status: 'asked' as const, startedBy: null, startFault: null,
}
const WRITTEN = {
  ...ASKED, id: 'request-two', version: 1, eventName: 'Sample Spring Swiss', startDate: '2027-03-06', endDate: null,
  askedBy: 'Player Two', askedAt: '2026-12-08 18:00:00', subject: 'The Sample Spring Swiss', status: 'being_written' as const, startedBy: 'Player Three',
}

function Where() {
  const { pathname, search } = useLocation()
  return <output data-testid="where">{pathname + search}</output>
}

function draw(path = '/admin/mail?tab=requests') {
  const auth = { role: 'lca_admin', seats: [], assuranceLevel: 'aal2', member: { id: 'member-sample' }, user: { id: 'member-sample' } } as unknown as AuthContextValue
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthContext.Provider value={auth}>
        <MediaManagerAnswerContext.Provider value={{ asking: false, mediaManager: false, secondFactor: true }}>
          <Routes>
            <Route path="/admin/mail" element={<MailPage />} />
            <Route path="/admin/mail/newsletter" element={<p>The advertisement</p>} />
          </Routes>
          <Where />
        </MediaManagerAnswerContext.Provider>
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  flags.mailAsk = true
  flags.mailRequestsTab = true
  api.getOpenAnnounceRequests.mockReset().mockResolvedValue({ mode: 'open', requests: [ASKED, WRITTEN] })
  api.declineAnnounceRequest.mockReset().mockResolvedValue({ id: 'request-one', status: 'declined', closedReason: DECLINE_REASONS[1] })
  api.startNewsletterIssue.mockReset().mockResolvedValue({ started: {} })
})
afterEach(() => cleanup())

const card = (name: string) => screen.getByRole('heading', { level: 3, name }).closest('li') as HTMLElement

describe('the Requests tab', () => {
  it('lists each open request, oldest first, with its days and the day it was asked, each with a weekday', async () => {
    draw()
    await settle()
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Sample Winter Open', 'Sample Spring Swiss'])
    const one = card('Sample Winter Open')
    expect(within(one).getByText('Saturday, January 9, 2027 to Sunday, January 10, 2027. Sample Chess Club')).toBeTruthy()
    expect(within(one).getByText('Asked on Monday, December 7, 2026 by Player One.')).toBeTruthy()
    expect(within(one).getByText('Subject: Play in the Sample Winter Open')).toBeTruthy()
    expect(within(one).getByText('Waiting for an LCA sender.')).toBeTruthy()
    expect(within(card('Sample Spring Swiss')).getByText('Being written by Player Three.')).toBeTruthy()
  })

  it('counts what waits on the tab, in words for a screen reader too', async () => {
    draw('/admin/mail')
    await settle()
    const tab = screen.getAllByRole('link').find((l) => l.getAttribute('href') === '/admin/mail?tab=requests')!
    expect(tab.textContent?.replace(/\s+/g, ' ').trim()).toBe('Requests 2 waiting')
  })

  it('starts the advertisement from the request it read, and opens it to be checked and sent', async () => {
    draw()
    await settle()
    fireEvent.click(within(card('Sample Winter Open')).getByRole('button', { name: 'Start the advertisement: Sample Winter Open' }))
    await settle()
    expect(api.startNewsletterIssue).toHaveBeenCalledWith(expect.objectContaining({ from: { requestId: 'request-one', version: 2 } }), 'tournament')
    expect(screen.getByTestId('where').textContent).toBe('/admin/mail/newsletter?kind=tournament')
  })

  it('says why a start was refused, and stays', async () => {
    api.startNewsletterIssue.mockResolvedValue({ refused: { error: 'Another advertisement is being written.', reason: 'changed', changedBy: null, changedAt: '' } })
    draw()
    await settle()
    fireEvent.click(within(card('Sample Winter Open')).getByRole('button', { name: 'Start the advertisement: Sample Winter Open' }))
    await settle()
    expect(screen.getByText('Another advertisement is being written.')).toBeTruthy()
    expect(screen.getByTestId('where').textContent).toBe('/admin/mail?tab=requests')
  })

  it('opens the advertisement of a request already being written', async () => {
    draw()
    await settle()
    fireEvent.click(within(card('Sample Spring Swiss')).getByRole('button', { name: 'Open the advertisement: Sample Spring Swiss' }))
    expect(screen.getByTestId('where').textContent).toBe('/admin/mail/newsletter?kind=tournament')
    expect(api.startNewsletterIssue).not.toHaveBeenCalled()
  })

  it('cannot start a request the server says cannot be started now, and says why', async () => {
    api.getOpenAnnounceRequests.mockResolvedValue({ mode: 'open', requests: [{ ...ASKED, startFault: 'The event is over.' }] })
    draw()
    await settle()
    const one = card('Sample Winter Open')
    expect(within(one).getByText('The event is over.')).toBeTruthy()
    expect((within(one).getByRole('button', { name: 'Start the advertisement: Sample Winter Open' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('declines only once a reason is chosen, with that reason, and says so', async () => {
    draw()
    await settle()
    const one = card('Sample Winter Open')
    fireEvent.click(within(one).getByRole('button', { name: 'Decline: Sample Winter Open' }))
    const go = within(one).getByRole('button', { name: 'Decline the request' }) as HTMLButtonElement
    expect(go.disabled).toBe(true)
    expect(within(one).getAllByRole('radio').map((r) => (r as HTMLInputElement).value)).toEqual([...DECLINE_REASONS])
    fireEvent.click(within(one).getByRole('radio', { name: DECLINE_REASONS[1] }))
    api.getOpenAnnounceRequests.mockResolvedValue({ mode: 'open', requests: [WRITTEN] })
    fireEvent.click(go)
    await settle()
    expect(api.declineAnnounceRequest).toHaveBeenCalledWith('request-one', DECLINE_REASONS[1])
    expect(screen.getByText('Declined the request for Sample Winter Open. The asker is told why.')).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 3, name: 'Sample Winter Open' })).toBeNull()
  })

  it('keeps the request when Keep it is pressed', async () => {
    draw()
    await settle()
    const one = card('Sample Winter Open')
    fireEvent.click(within(one).getByRole('button', { name: 'Decline: Sample Winter Open' }))
    fireEvent.click(within(one).getByRole('button', { name: 'Keep it' }))
    expect(api.declineAnnounceRequest).not.toHaveBeenCalled()
    expect(within(one).getByRole('button', { name: 'Decline: Sample Winter Open' })).toBeTruthy()
  })

  it('says so when nothing waits', async () => {
    api.getOpenAnnounceRequests.mockResolvedValue({ mode: 'open', requests: [] })
    draw()
    await settle()
    expect(screen.getByText('No club request is waiting.')).toBeTruthy()
  })

  it.each([['mailAsk'], ['mailRequestsTab']] as const)('asks for nothing and keeps its line with %s off', async (off) => {
    flags[off] = false
    draw()
    await settle()
    expect(api.getOpenAnnounceRequests).not.toHaveBeenCalled()
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull()
  })
})
