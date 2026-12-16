// @vitest-environment jsdom
//
// A letter to chosen people on the one Email page's Write tab (src/areas/admin/mail/PeopleLetter.tsx), drawn as the
// route draws it while mailOnePage is on, at ?tab=write&kind=people: who gets it, Review and send's one question, Send
// now (POST /api/admin/campaigns), "Schedule it" with sendAt, then "Change the time" and "Stop it" (PUT and DELETE
// .../schedule), one schedule at a time, the server's refusals in its own words, the test to the person's own address,
// the draft this tab keeps for each account, and the Media manager seat's letter, members by name with no typed
// addresses (decision 110). The window is a computer's, 1280 pixels, unless
// a test says otherwise, through a stand-in for matchMedia, which jsdom lacks. The letter's editor is a plain box here;
// the editor itself is tested with the Newsletter page, and its look on this page in mail-people-letter-look.test.tsx.
// Calls are answered through the mocked '@/lib/api'. Every name and address here is made up.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { AuthContext } from '@/contexts/auth-context'
import { MediaManagerAnswerContext } from '@/areas/admin/mediaManagerAnswer'
import { ApiError } from '@/lib/http'
import { NEWSLETTER_LIST_ID } from '@domain/mail/lists'
import { CHANGE_LOST, STOP_NOT_SCHEDULED } from '../../functions/api/admin/campaigns/[id]/schedule'
import { LATER_SWITCHED_OFF } from '../../functions/api/admin/campaigns'

const flags = vi.hoisted(() => ({ mailLater: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, mailLists: true, mailOnePage: true, get mailLater() { return flags.mailLater } } }
})
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'sample-session-token' } } }) } },
}))
const api = vi.hoisted(() => ({
  searchMailPeople: vi.fn(),
  createCampaign: vi.fn(),
  sendTestCampaignEmail: vi.fn(),
  changeCampaignSchedule: vi.fn(),
  stopCampaignSchedule: vi.fn(),
  getCampaigns: vi.fn(),
  getNewsletter: vi.fn(),
}))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
// The letter, as a plain box that hands its words on as the editor does.
vi.mock('@/areas/admin/newsletter/LetterEditor', async () => {
  const { createElement } = await import('react')
  return {
    LetterEditor: ({ onChange, plain, initialHtml }: { onChange: (html: string) => void; plain?: { heading: string }; initialHtml: string }) =>
      createElement('label', null, `The letter, under ${plain ? 'the plain band' : 'the newsletter band'}`,
        createElement('textarea', {
          'aria-label': 'The letter',
          defaultValue: initialHtml.replace(/<[^>]*>/g, ''),
          onChange: (e: { target: { value: string } }) => onChange(e.target.value ? `<p>${e.target.value}</p>` : '<p></p>'),
        })),
  }
})

const { MailPage } = await import('@/areas/admin/mail/MailPage')

const settle = (ms = 30) => act(async () => new Promise((resolve) => setTimeout(resolve, ms)))

/** Friday, December 4, 2026, 4:00 PM Central. */
const NOW = Date.parse('2026-12-04T22:00:00Z')

/** The members the server's names-only search finds, by name alone; it answers ids and names, never an address. */
const MEMBERS = [
  { id: 'member-two', full_name: 'Player Two', email: 'player.two@example.org' },
  { id: 'member-three', full_name: 'Player Three', email: 'player.three@example.org' },
]

type Who = 'admin' | 'president' | 'mediaManager' | 'officer'

function Where() {
  const at = useLocation()
  return <p data-testid="where">{`${at.pathname}${at.search}`}</p>
}

function windowAt(px: number) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: (() => {
      const line = /^\(min-width: (\d+)px\)$/.exec(query)
      return line !== null && px >= Number(line[1])
    })(),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

function draw(who: Who, path = '/admin/mail?tab=write&kind=people', memberId = 'member-sample') {
  const role = who === 'admin' ? 'lca_admin' : who === 'president' ? 'member' : 'lca_officer'
  const seats = who === 'president' ? [{ slug: 'president' }] : []
  const auth = {
    role, seats, assuranceLevel: 'aal2',
    member: { id: memberId, email: 'sender@example.org' }, user: { id: memberId, email: 'sender@example.org' },
  } as unknown as AuthContextValue
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthContext.Provider value={auth}>
        <MediaManagerAnswerContext.Provider value={{ asking: false, mediaManager: who === 'mediaManager', secondFactor: true }}>
          <Routes>
            <Route path="/admin/mail" element={<><MailPage /><Where /></>} />
            <Route path="/admin" element={<p>Admin panel</p>} />
          </Routes>
        </MediaManagerAnswerContext.Provider>
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

/** The bar's gold step, named with its number in the bar. */
const reviewAndSend = () => screen.getByRole('button', { name: /Review and send$/ })

async function writeLetter(subject = 'Sample note to the team') {
  fireEvent.change(screen.getByRole('textbox', { name: 'Subject' }), { target: { value: subject } })
  fireEvent.change(screen.getByRole('textbox', { name: 'The letter' }), { target: { value: 'Sample words.' } })
}

async function pickPlayerTwo() {
  fireEvent.change(screen.getByLabelText(/^Add a member by name/), { target: { value: 'Player T' } })
  fireEvent.click(await screen.findByRole('button', { name: /Player Two/ }))
}

async function scheduleAt(day: string, time: string) {
  fireEvent.click(reviewAndSend())
  fireEvent.click(screen.getByRole('button', { name: 'Schedule it' }))
  fireEvent.change(screen.getByLabelText('Day'), { target: { value: day } })
  fireEvent.change(screen.getByLabelText('Time'), { target: { value: time } })
}

beforeEach(() => {
  window.sessionStorage.clear()
  flags.mailLater = true
  windowAt(1280)
  vi.spyOn(Date, 'now').mockReturnValue(NOW)
  api.searchMailPeople.mockReset().mockImplementation(async (words: string) => ({
    people: words.includes('@') ? [] : MEMBERS.filter((m) => m.full_name.toLowerCase().includes(words.toLowerCase())).map((m) => ({ id: m.id, name: m.full_name })),
    more: false,
  }))
  api.createCampaign.mockReset()
  api.sendTestCampaignEmail.mockReset().mockResolvedValue({ sent: true })
  api.changeCampaignSchedule.mockReset()
  api.stopCampaignSchedule.mockReset()
  api.getCampaigns.mockReset().mockResolvedValue([])
  api.getNewsletter.mockReset().mockResolvedValue({
    list: { id: NEWSLETTER_LIST_ID, name: 'LCA newsletter' }, from: '', sendsThrough: 'ses',
    summary: { addresses: 0, turnedOff: 0, stoppedAll: 0, doNotSend: 0, willGet: 0, recent: [], waits: null },
  })
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })))
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('the letter on Write, kept in the address', () => {
  it('draws the letter for ?kind=people, on the Write tab, with To, Subject, the letter, the email and the bar', async () => {
    draw('admin')
    await settle()
    expect(screen.getByRole('heading', { level: 2, name: 'A letter to chosen people' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Write' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('heading', { level: 3, name: 'To' })).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Subject' })).toBeTruthy()
    expect(screen.getByText('The letter, under the plain band')).toBeTruthy()
    // No From: the letter goes from the site's own address, as Group email's always has.
    expect(screen.queryByText('From')).toBeNull()
    expect(screen.getByRole('heading', { name: 'What they will get' })).toBeTruthy()
    // The bar: no template to pick for this kind, the test, and Review and send.
    const bar = screen.getByRole('region', { name: 'Pick, check and send' })
    expect(within(bar).queryByRole('button', { name: /Pick a template/ })).toBeNull()
    expect(within(bar).getByRole('button', { name: /Send a test to me$/ })).toBeTruthy()
    expect(within(bar).getByRole('button', { name: /Review and send$/ })).toBeTruthy()
    // The way back to the cards.
    expect(screen.getByRole('link', { name: 'Choose another kind of email' }).getAttribute('href')).toBe('/admin/mail')
  })

  it('draws the cards for any other kind, and the letter only on Write', async () => {
    draw('admin', '/admin/mail?tab=write&kind=newsletter')
    await settle()
    expect(screen.getByRole('heading', { name: 'What are you sending?' })).toBeTruthy()
    cleanup()
    draw('admin', '/admin/mail?tab=sent&kind=people')
    await settle()
    expect(screen.queryByRole('heading', { name: 'A letter to chosen people' })).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: 'Sent' })).toBeTruthy()
  })

  it('opens from the Write card\'s Start', async () => {
    draw('admin', '/admin/mail')
    await settle()
    fireEvent.click(screen.getByRole('link', { name: 'Start: A letter to chosen people' }))
    await settle()
    expect(screen.getByTestId('where').textContent).toBe('/admin/mail?tab=write&kind=people')
    expect(screen.getByRole('heading', { level: 2, name: 'A letter to chosen people' })).toBeTruthy()
  })

  it('lets the President seat\'s holder in whatever their role, and sends anyone else to Admin', async () => {
    draw('president')
    await settle()
    expect(screen.getByRole('heading', { level: 2, name: 'A letter to chosen people' })).toBeTruthy()
    cleanup()
    draw('officer')
    await settle()
    expect(screen.getByText('Admin panel')).toBeTruthy()
  })

  it('on a phone, puts "See the email" in the bar, and the test and Review and send in the email\'s sheet', async () => {
    windowAt(390)
    draw('admin')
    await settle()
    const bar = screen.getByRole('region', { name: 'Pick, check and send' })
    expect(within(bar).getAllByRole('button').map((b) => b.textContent)).toEqual(['See the email'])
    fireEvent.click(within(bar).getByRole('button', { name: 'See the email' }))
    await settle()
    const sheet = screen.getByRole('dialog', { name: 'What they will get' })
    expect(within(sheet).getByRole('button', { name: 'Send a test to me' })).toBeTruthy()
    expect(within(sheet).getByRole('button', { name: 'Review and send' })).toBeTruthy()
  })
})

describe('To: the people picker', () => {
  it('adds members by name and typed addresses, says how many, and takes each off with Remove', async () => {
    draw('admin')
    await settle()
    const to = screen.getByRole('heading', { level: 3, name: 'To' }).closest('[data-slot="people-to"]') as HTMLElement
    expect(within(to).getByText('Nobody yet')).toBeTruthy()
    await pickPlayerTwo()
    fireEvent.change(screen.getByLabelText('Add a member by name, or type email addresses'), { target: { value: 'guest@example.org' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add guest@example.org' }))
    // Who, in words, never an exact number: the page cannot tell whether a typed address is a member's.
    expect(within(to).getByText('1 member picked by name and 1 typed address')).toBeTruthy()
    expect(within(to).getByText('Anyone on the list twice gets it once.')).toBeTruthy()
    expect(within(to).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Player Two', 'guest@example.org (typed address)'])
    // Each control in the row is at least 44 pixels.
    for (const button of within(to).getAllByRole('button', { name: /^Remove/ })) expect(button.className).toContain('size-11')
    fireEvent.click(screen.getByRole('button', { name: 'Remove Player Two' }))
    expect(within(to).getByText('1 typed address')).toBeTruthy()
  })

  it('gives the Media manager seat members by name alone: no typed addresses field, and an address typed adds nothing', async () => {
    draw('mediaManager')
    await settle()
    expect(screen.getByRole('heading', { level: 2, name: 'A letter to chosen people' })).toBeTruthy()
    expect(screen.getByLabelText('Add a member by name')).toBeTruthy()
    expect(screen.queryByLabelText(/type email addresses/)).toBeNull()
    expect(screen.queryByText(/type their email addresses/)).toBeNull()
    fireEvent.change(screen.getByLabelText('Add a member by name'), { target: { value: 'guest@example.org' } })
    expect(screen.queryByRole('button', { name: /Add guest@example.org/ })).toBeNull()
    fireEvent.keyDown(screen.getByLabelText('Add a member by name'), { key: 'Enter' })
    expect(screen.getByText('Nobody yet')).toBeTruthy()
    // A member is still found by name, never by address.
    fireEvent.change(screen.getByLabelText('Add a member by name'), { target: { value: 'player.two@' } })
    await settle(300)
    expect(screen.queryByRole('button', { name: /Player Two/ })).toBeNull()
    // Words with an @ are never sent: nobody is found by an address.
    expect(api.searchMailPeople.mock.calls.map((call) => call[0])).not.toContain('player.two@')
    expect(screen.getByText('No members match "player.two@".')).toBeTruthy()
    await pickPlayerTwo()
    await writeLetter()
    fireEvent.click(reviewAndSend())
    api.createCampaign.mockResolvedValue({ campaignId: 'campaign-sample', totalRecipients: 1, status: 'sending' })
    fireEvent.click(screen.getByRole('button', { name: 'Send to 1 person' }))
    await settle()
    expect(api.createCampaign).toHaveBeenCalledWith(expect.objectContaining({ includeMemberIds: ['member-two'] }))
    // The seat sends no typed addresses: the key is left out, never sent empty.
    expect(api.createCampaign.mock.calls[0][0]).not.toHaveProperty('extraEmails')
  })

  it('says so where the search answers, in the server\'s words, when the search is refused', async () => {
    api.searchMailPeople.mockRejectedValue(new ApiError('Forbidden', 403))
    draw('admin')
    await settle()
    fireEvent.change(screen.getByLabelText('Add a member by name, or type email addresses'), { target: { value: 'Player' } })
    expect((await screen.findByRole('alert')).textContent).toBe('The member list could not be searched. Forbidden')
  })
})

describe('Review and send', () => {
  it('says what is missing, in words, and asks nothing', async () => {
    draw('admin')
    await settle()
    fireEvent.click(reviewAndSend())
    expect(screen.getByText('Add a subject and write the letter before sending.')).toBeTruthy()
    await writeLetter()
    fireEvent.click(reviewAndSend())
    expect(screen.getByText('Add at least one person in To before sending.')).toBeTruthy()
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('asks one plain question with who gets it, then sends now and opens Sent', async () => {
    api.createCampaign.mockResolvedValue({ campaignId: 'campaign-sample', totalRecipients: 2, status: 'sending' })
    draw('admin')
    await settle()
    await pickPlayerTwo()
    fireEvent.change(screen.getByLabelText('Add a member by name, or type email addresses'), { target: { value: 'guest@example.org' } })
    fireEvent.keyDown(screen.getByLabelText('Add a member by name, or type email addresses'), { key: 'Enter' })
    await writeLetter()
    fireEvent.click(reviewAndSend())
    // With a typed address the number is not known exactly, so the question names who, not how many.
    const question = screen.getByRole('alertdialog', { name: 'Send to the people in To?' })
    expect(within(question).getByText('“Sample note to the team” goes to the people in To. A sent email cannot be taken back.')).toBeTruthy()
    expect(within(question).getByText('1 member picked by name and 1 typed address. Anyone on the list twice gets it once.')).toBeTruthy()
    fireEvent.click(within(question).getByRole('button', { name: 'Send to the people in To' }))
    await settle()
    expect(api.createCampaign).toHaveBeenCalledWith({
      subject: 'Sample note to the team',
      bodyHtml: '<p>Sample words.</p>',
      includeMemberIds: ['member-two'],
      onlySelected: true,
      extraEmails: ['guest@example.org'],
    })
    expect(screen.getByTestId('where').textContent).toBe('/admin/mail?tab=sent')
  })

  it('sends nothing on Not now, and Change goes back to To', async () => {
    draw('admin')
    await settle()
    await pickPlayerTwo()
    await writeLetter()
    fireEvent.click(reviewAndSend())
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    await settle()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    fireEvent.click(reviewAndSend())
    fireEvent.click(screen.getByRole('button', { name: 'Change' }))
    await settle()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(document.activeElement).toBe(screen.getByLabelText('Add a member by name, or type email addresses'))
    expect(api.createCampaign).not.toHaveBeenCalled()
  })

  it('says the server\'s refusal in its own words on the bar', async () => {
    api.createCampaign.mockRejectedValue(new ApiError('Add at least one person to send to', 400))
    draw('admin')
    await settle()
    await pickPlayerTwo()
    await writeLetter()
    fireEvent.click(reviewAndSend())
    fireEvent.click(screen.getByRole('button', { name: 'Send to 1 person' }))
    await settle()
    expect(screen.getByText('Add at least one person to send to')).toBeTruthy()
    expect(screen.getByTestId('where').textContent).toBe('/admin/mail?tab=write&kind=people')
  })

  it('has no Schedule it while sending later is switched off', async () => {
    flags.mailLater = false
    draw('admin')
    await settle()
    await pickPlayerTwo()
    await writeLetter()
    fireEvent.click(reviewAndSend())
    expect(screen.queryByRole('button', { name: 'Schedule it' })).toBeNull()
  })
})

describe('Send a test to me', () => {
  it('sends a test of the letter to the person\'s own address, and says so', async () => {
    draw('admin')
    await settle()
    await writeLetter()
    fireEvent.click(screen.getByRole('button', { name: /Send a test to me$/ }))
    await settle()
    expect(api.sendTestCampaignEmail).toHaveBeenCalledWith({ email: 'sender@example.org', subject: 'Sample note to the team', bodyHtml: '<p>Sample words.</p>' })
    expect(screen.getByText('Test sent to sender@example.org.')).toBeTruthy()
  })

  it('says the server\'s refusal, and what is missing before it asks', async () => {
    draw('admin')
    await settle()
    fireEvent.click(screen.getByRole('button', { name: /Send a test to me$/ }))
    expect(screen.getByText('Add a subject and write the letter before sending a test.')).toBeTruthy()
    api.sendTestCampaignEmail.mockRejectedValue(new ApiError('Failed to send test email: sample failure', 424))
    await writeLetter()
    fireEvent.click(screen.getByRole('button', { name: /Send a test to me$/ }))
    await settle()
    expect(screen.getByText('Failed to send test email: sample failure')).toBeTruthy()
  })
})

describe('Schedule it, Change the time and Stop it', () => {
  const SCHEDULED = { scheduleId: 'sched-sample', totalRecipients: 1, status: 'scheduled', sendAt: '2026-12-16 01:00:00' }

  async function scheduled() {
    api.createCampaign.mockResolvedValue(SCHEDULED)
    draw('admin')
    await settle()
    await pickPlayerTwo()
    await writeLetter()
    await scheduleAt('2026-12-15', '19:00')
    fireEvent.click(screen.getByRole('button', { name: 'Schedule for Tuesday, December 15 at 7:00 PM' }))
    await settle()
  }

  it('sends the picked Central day and time as sendAt, then says when it goes, with the focus on what the page now says', async () => {
    await scheduled()
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: 'A letter to chosen people' }))
    // The time is said in a polite region, so a changed time is read out.
    expect(screen.getByText('Scheduled for Tuesday, December 15, 2026 at 7:00 PM').closest('[role="status"]')).toBeTruthy()
    expect(api.createCampaign).toHaveBeenCalledWith(expect.objectContaining({ sendAt: '2026-12-16 01:00:00', includeMemberIds: ['member-two'] }))
    expect(screen.getByText('Scheduled for Tuesday, December 15, 2026 at 7:00 PM')).toBeTruthy()
    expect(screen.getByText('It goes to 1 person. The time is Central time.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Change the time: Sample note to the team' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Stop it: Sample note to the team' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'See it in Sent' }).getAttribute('href')).toBe('/admin/mail?tab=sent')
  })

  it('schedules once however often "Schedule for" is pressed while the first is on its way, and nothing closes the question meanwhile', async () => {
    let answer: (value: unknown) => void = () => {}
    api.createCampaign.mockImplementation(() => new Promise((resolve) => { answer = resolve }))
    draw('admin')
    await settle()
    await pickPlayerTwo()
    await writeLetter()
    await scheduleAt('2026-12-15', '19:00')
    const button = screen.getByRole('button', { name: 'Schedule for Tuesday, December 15 at 7:00 PM' })
    fireEvent.click(button)
    fireEvent.click(button)
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Scheduling...' }))
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' })
    await settle()
    expect(screen.getByRole('alertdialog')).toBeTruthy()
    expect(api.createCampaign).toHaveBeenCalledTimes(1)
    await act(async () => answer(SCHEDULED))
    await settle()
    expect(screen.getByText('Scheduled for Tuesday, December 15, 2026 at 7:00 PM')).toBeTruthy()
  })

  it('says a refusal that comes after a slow schedule, and the question stays open for another try', async () => {
    let refuse: (err: unknown) => void = () => {}
    api.createCampaign.mockImplementation(() => new Promise((_resolve, reject) => { refuse = reject }))
    draw('admin')
    await settle()
    await pickPlayerTwo()
    await writeLetter()
    await scheduleAt('2026-12-15', '19:00')
    fireEvent.click(screen.getByRole('button', { name: 'Schedule for Tuesday, December 15 at 7:00 PM' }))
    await settle()
    await act(async () => refuse(new ApiError(LATER_SWITCHED_OFF, 400)))
    await settle()
    expect(within(screen.getByRole('alertdialog')).getByRole('alert').textContent).toBe(LATER_SWITCHED_OFF)
    expect(screen.getByRole('button', { name: 'Schedule for Tuesday, December 15 at 7:00 PM' })).toBeTruthy()
  })

  it('opens Sent when the answer is not a letter waiting for its time', async () => {
    api.createCampaign.mockResolvedValue({ campaignId: 'campaign-sample', totalRecipients: 1, status: 'sending' })
    draw('admin')
    await settle()
    await pickPlayerTwo()
    await writeLetter()
    await scheduleAt('2026-12-15', '19:00')
    fireEvent.click(screen.getByRole('button', { name: 'Schedule for Tuesday, December 15 at 7:00 PM' }))
    await settle()
    expect(screen.getByTestId('where').textContent).toBe('/admin/mail?tab=sent')
  })

  it('refuses a time too soon in the server\'s own words, before anything is sent', async () => {
    draw('admin')
    await settle()
    await pickPlayerTwo()
    await writeLetter()
    await scheduleAt('2026-12-04', '16:05')
    fireEvent.click(screen.getByRole('button', { name: 'Schedule for Friday, December 4 at 4:05 PM' }))
    await settle()
    expect(screen.getByRole('alert').textContent).toBe('Friday, December 4, 2026 at 4:05 PM is too soon. Pick a time more than 10 minutes from now.')
    expect(api.createCampaign).not.toHaveBeenCalled()
  })

  it('says the server\'s refusal of a schedule inside the question', async () => {
    api.createCampaign.mockRejectedValue(new ApiError(LATER_SWITCHED_OFF, 400))
    draw('admin')
    await settle()
    await pickPlayerTwo()
    await writeLetter()
    await scheduleAt('2026-12-15', '19:00')
    fireEvent.click(screen.getByRole('button', { name: 'Schedule for Tuesday, December 15 at 7:00 PM' }))
    await settle()
    expect(within(screen.getByRole('alertdialog')).getByRole('alert').textContent).toBe(LATER_SWITCHED_OFF)
  })

  it('changes the time with PUT, and shows the new one', async () => {
    await scheduled()
    api.changeCampaignSchedule.mockResolvedValue({
      scheduleId: 'sched-sample', status: 'scheduled', changed: true,
      schedule: { sendAt: '2026-12-16 02:00:00', scheduledBy: 'Player One', scheduledAt: '2026-12-04 22:00:00' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Change the time: Sample note to the team' }))
    const dialog = screen.getByRole('dialog', { name: 'Change the time' })
    // Filled with the letter's own Central day and time.
    expect((within(dialog).getByLabelText('Day') as HTMLInputElement).value).toBe('2026-12-15')
    expect((within(dialog).getByLabelText('Time') as HTMLInputElement).value).toBe('19:00')
    fireEvent.change(within(dialog).getByLabelText('Time'), { target: { value: '20:00' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change to Tuesday, December 15 at 8:00 PM' }))
    await settle()
    expect(api.changeCampaignSchedule).toHaveBeenCalledWith('sched-sample', '2026-12-16 02:00:00')
    expect(screen.getByText('Scheduled for Tuesday, December 15, 2026 at 8:00 PM')).toBeTruthy()
  })

  it('says the server\'s refusal of a change in its own words, inside the window', async () => {
    await scheduled()
    api.changeCampaignSchedule.mockRejectedValue(new ApiError(CHANGE_LOST, 409))
    fireEvent.click(screen.getByRole('button', { name: 'Change the time: Sample note to the team' }))
    const dialog = screen.getByRole('dialog', { name: 'Change the time' })
    fireEvent.change(within(dialog).getByLabelText('Time'), { target: { value: '20:00' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change to Tuesday, December 15 at 8:00 PM' }))
    await settle()
    expect(within(dialog).getByRole('alert').textContent).toBe(CHANGE_LOST)
    expect(screen.getByText('Scheduled for Tuesday, December 15, 2026 at 7:00 PM')).toBeTruthy()
  })

  it('stops it with DELETE after one question, and says so in the server\'s words', async () => {
    await scheduled()
    api.stopCampaignSchedule.mockResolvedValue({ scheduleId: 'sched-sample', status: 'stopped', heldReason: 'Not sent: the send was stopped.', notSent: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Stop it: Sample note to the team' }))
    const question = screen.getByRole('alertdialog', { name: 'Stop it?' })
    expect(within(question).getByText('“Sample note to the team” will not be sent. This cannot be undone.')).toBeTruthy()
    fireEvent.click(within(question).getByRole('button', { name: 'Stop it' }))
    await settle()
    expect(api.stopCampaignSchedule).toHaveBeenCalledWith('sched-sample')
    expect(screen.getByText('Not sent: the send was stopped.')).toBeTruthy()
    // The buttons are gone, so the focus is on the words that say so.
    expect(document.activeElement).toBe(screen.getByText('Not sent: the send was stopped.').closest('[role="status"]'))
    expect(screen.queryByRole('button', { name: /Change the time/ })).toBeNull()
    // And a new letter starts from an empty page.
    fireEvent.click(screen.getByRole('button', { name: 'Write another letter' }))
    expect((screen.getByRole('textbox', { name: 'Subject' }) as HTMLInputElement).value).toBe('')
    expect(screen.getByText('Nobody yet')).toBeTruthy()
  })

  it('says the server\'s refusal of a stop in its own words', async () => {
    await scheduled()
    api.stopCampaignSchedule.mockRejectedValue(new ApiError(STOP_NOT_SCHEDULED, 409))
    fireEvent.click(screen.getByRole('button', { name: 'Stop it: Sample note to the team' }))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Stop it' }))
    await settle()
    expect(screen.getByText(STOP_NOT_SCHEDULED)).toBeTruthy()
    expect(screen.getByText('Scheduled for Tuesday, December 15, 2026 at 7:00 PM')).toBeTruthy()
  })
})

describe('the draft this tab keeps', () => {
  const KEY = 'lca-people-letter-draft:member-sample'

  it('brings back the subject, the letter and the people picked on coming back, for the same account alone', async () => {
    draw('admin')
    await settle()
    await pickPlayerTwo()
    fireEvent.change(screen.getByLabelText('Add a member by name, or type email addresses'), { target: { value: 'guest@example.org' } })
    fireEvent.keyDown(screen.getByLabelText('Add a member by name, or type email addresses'), { key: 'Enter' })
    await writeLetter()
    await settle()
    cleanup()
    draw('admin')
    await settle()
    expect((screen.getByRole('textbox', { name: 'Subject' }) as HTMLInputElement).value).toBe('Sample note to the team')
    expect((screen.getByRole('textbox', { name: 'The letter' }) as HTMLTextAreaElement).value).toBe('Sample words.')
    const to = document.querySelector('[data-slot="people-to"]') as HTMLElement
    expect(within(to).getByText('1 member picked by name and 1 typed address')).toBeTruthy()
    // At the side, the same in words, with no number claimed.
    expect(document.querySelector('[data-slot="who-card"]')?.textContent).toBe('1 member picked by name and 1 typed addressAnyone on the list twice gets it once.')
    cleanup()
    // Another account signed in on this tab starts from an empty page.
    draw('admin', undefined, 'member-other')
    await settle()
    expect((screen.getByRole('textbox', { name: 'Subject' }) as HTMLInputElement).value).toBe('')
    expect(screen.getByText('Nobody yet')).toBeTruthy()
  })

  it('brings back no typed addresses for the Media manager seat', async () => {
    window.sessionStorage.setItem(KEY, JSON.stringify({ subject: 'Sample', bodyHtml: '<p>Words</p>', picked: [], typed: ['guest@example.org'] }))
    draw('mediaManager')
    await settle()
    expect((screen.getByRole('textbox', { name: 'Subject' }) as HTMLInputElement).value).toBe('Sample')
    expect(screen.getByText('Nobody yet')).toBeTruthy()
  })

  it('takes the draft away once the letter is sent, and once it is scheduled', async () => {
    api.createCampaign.mockResolvedValue({ campaignId: 'campaign-sample', totalRecipients: 1, status: 'sending' })
    draw('admin')
    await settle()
    await pickPlayerTwo()
    await writeLetter()
    await settle()
    expect(window.sessionStorage.getItem(KEY)).not.toBeNull()
    fireEvent.click(reviewAndSend())
    fireEvent.click(screen.getByRole('button', { name: 'Send to 1 person' }))
    await settle()
    expect(window.sessionStorage.getItem(KEY)).toBeNull()
    cleanup()
    api.createCampaign.mockResolvedValue({ scheduleId: 'sched-sample', totalRecipients: 1, status: 'scheduled', sendAt: '2026-12-16 01:00:00' })
    draw('admin')
    await settle()
    await pickPlayerTwo()
    await writeLetter()
    await settle()
    await scheduleAt('2026-12-15', '19:00')
    fireEvent.click(screen.getByRole('button', { name: 'Schedule for Tuesday, December 15 at 7:00 PM' }))
    await settle()
    expect(window.sessionStorage.getItem(KEY)).toBeNull()
  })

  it('keeps the draft when the send is refused', async () => {
    api.createCampaign.mockRejectedValue(new ApiError('Add at least one person to send to', 400))
    draw('admin')
    await settle()
    await pickPlayerTwo()
    await writeLetter()
    fireEvent.click(reviewAndSend())
    fireEvent.click(screen.getByRole('button', { name: 'Send to 1 person' }))
    await settle()
    expect(JSON.parse(window.sessionStorage.getItem(KEY) ?? '{}').subject).toBe('Sample note to the team')
  })

  it('works the same when storage throws or holds something that is not a draft', async () => {
    window.sessionStorage.setItem(KEY, 'not a draft')
    draw('admin')
    await settle()
    expect((screen.getByRole('textbox', { name: 'Subject' }) as HTMLInputElement).value).toBe('')
    cleanup()
    const refuse = () => { throw new Error('Storage is refused') }
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse)
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(refuse)
    api.createCampaign.mockResolvedValue({ campaignId: 'campaign-sample', totalRecipients: 1, status: 'sending' })
    draw('admin')
    await settle()
    await pickPlayerTwo()
    await writeLetter()
    await settle()
    fireEvent.click(reviewAndSend())
    fireEvent.click(screen.getByRole('button', { name: 'Send to 1 person' }))
    await settle()
    expect(api.createCampaign).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('where').textContent).toBe('/admin/mail?tab=sent')
  })
})

describe('Help', () => {
  it('walks through the letter, with a card of its own on To, and typed addresses only for those who may add them', async () => {
    draw('admin')
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Help' }))
    await settle()
    const card = () => screen.getByRole('dialog', { name: /^Help, step/ })
    expect(within(card()).getByRole('heading', { name: 'To' })).toBeTruthy()
    expect(within(card()).getByText('To reach someone without an account, type or paste their email address, then press Add.')).toBeTruthy()
    const titles: string[] = []
    for (;;) {
      titles.push(within(card()).getByRole('heading').textContent ?? '')
      const next = within(card()).getByRole('button', { name: /^(Next|Done)$/ })
      if (next.textContent === 'Done') break
      fireEvent.click(next)
    }
    expect(titles).toEqual(['To', 'Subject', 'The letter', 'What they will get', 'Send a test to me', 'Send it later'])
    cleanup()
    draw('mediaManager')
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Help' }))
    await settle()
    expect(within(card()).queryByText(/type or paste their email address/)).toBeNull()
  })
})
