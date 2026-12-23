// @vitest-environment jsdom
//
// Group email with the LCA newsletter list (WS16 step 5), drawn in jsdom with
// the site's calls mocked through '@/lib/api' and mailLists flipped inside
// this one file through a getter on the mocked FEATURES, so both sides are
// drawn from the same code. With the switch off the page is today's Specific
// people, its one tab since decision 107 offers no member groups: no
// newsletter word anywhere, no key read or written in the browser, and its
// markup the same as today's page on Specific people,
// test/unit/fixtures/admin-email-today.tsx (src/pages/AdminEmailPage.tsx at
// 4b9d780), drawn beside it state by state, but for the Groups of members
// tab, the subtitle, the empty list's words and the preview's logo, now the
// small copy the sent email draws (peopleOnly).
// With the switch on the page opens on the newsletter tab beside Specific
// people, with no Groups of members and none of its controls; the count line,
// the sender and Who gets it, closed at first; Help, open by itself on the
// first visit and closed on the next, holding the sentences that only
// explain; the send button off while Resend sends with the two sentences
// beside it; the one confirm step with the count, a refusal in the server's
// words; the stop and its words; the recent sends and why one waits; each
// row's time, in the newsletter's sends and in the history, as the site
// writes a stored time, and today's words with the switch off; the
// newsletter's test send, through Amazon SES only for an LCA admin who ticks
// the box; and the preview's footer from domain/mail/footer.ts with no
// postal address. And the calls the page makes, and the audit log's label
// for a stopped newsletter. Since checkpoint M's review the tab's sizes are
// read from the classes it wears, compiled by Tailwind with the site's tokens
// (test/unit/helpers/tailwindPx.ts): the words at 14px, the openers 44px tall,
// and the buttons 44px tall under 40rem. Before the switch-on, the tab's last
// rough spots: a large row's two lines as whole pieces in a wrapping row whose
// separators never start or end a line (F1); the subject box, the editor's
// toolbar and the Amazon SES tick 44px tall on a phone, through choices the
// tab alone passes (F2); and the opened "Who gets it" as plain words (F4),
// each with mailLists off held beside today's page. Every name, subject, club
// and address here is made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MemberRole } from '@/areas/admin/roles'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { AuthContext } from '@/contexts/auth-context'
import type { ApiAuditEntry, ApiCampaign, ApiClubListItem, ApiNewsletter } from '@/lib/api'
import { ApiError } from '@/lib/http'
import { EVENT_MAIL_STILL_COMES, LIST_FOOTER_WORDS, PREFERENCES_LABEL } from '@domain/mail/footer'
import { NEWSLETTER_LIST_ID } from '@domain/mail/lists'
import { builder, setBy, sizeClassOf, spaceBelowChildren } from './helpers/tailwindPx'

const flags = vi.hoisted(() => ({ mailLists: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      // mailOnePage and mailRequestsTab ship on; this file holds the pages and header as they are with them off.
      mailOnePage: false,
      mailRequestsTab: false,
      get mailLists() {
        return flags.mailLists
      },
      // Held off here since the switch-on of the mail tools: test/unit/fixtures/admin-email-today.tsx is Group email from
      // before the Not delivered list, which the switch draws under the page; the list itself is in
      // test/unit/not-delivered-panel.test.tsx.
      mailTools: false,
    },
  }
})
const session = vi.hoisted(() => ({ token: 'sample-session-token' as string | null }))
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: session.token ? { access_token: session.token } : null } }) } },
}))
const api = vi.hoisted(() => ({
  getClubs: vi.fn(),
  adminGetMembers: vi.fn(),
  adminFindMembers: vi.fn(),
  getCampaigns: vi.fn(),
  createCampaign: vi.fn(),
  sendTestCampaignEmail: vi.fn(),
  getNewsletter: vi.fn(),
  sendNewsletter: vi.fn(),
  sendNewsletterTest: vi.fn(),
  stopNewsletter: vi.fn(),
  adminGetAuditLog: vi.fn(),
}))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
// The real editor needs a browser's layout; a text box stands in for it on both pages alike. It shows the one choice the
// newsletter tab passes, tallOnPhone, as an attribute only when it is set, so a page that passes none draws as before.
vi.mock('@/areas/governance/components/RichTextEditor', async () => {
  const { createElement } = await import('react')
  return {
    RichTextEditor: ({ content, onChange, tallOnPhone }: { content: string; onChange: (html: string) => void; tallOnPhone?: boolean }) =>
      createElement('textarea', {
        'aria-label': 'Message', value: content, onChange: (e: { target: { value: string } }) => onChange(e.target.value),
        'data-tall-on-phone': tallOnPhone ? 'true' : undefined,
      }),
  }
})

const { AdminEmailPage } = await import('@/pages/AdminEmailPage')
const { AdminEmailPageToday } = await import('./fixtures/admin-email-today')
const { AuditLogPanel } = await import('@/areas/admin/components/AuditLogPanel')

/** The words the page writes with mailLists on, as the step's entry and its launch note give them. */
const WORDS = {
  tab: 'The LCA newsletter list',
  subtitle: 'Send the LCA newsletter, or a note to specific people.',
  guardrails: "Name the newsletter in the subject, put member news first, and paste links by hand, a tournament's King Registration link included. A renewal reminder is a separate email.",
  bothLinks: 'Each email carries an unsubscribe link and an email preferences link.',
  specificPeople: "For a note about a person's own membership, entry or request. News goes to the LCA newsletter list, which honors each person's choices.",
  // Since checkpoint M's review the server's own words, WAITS_FOR_SES, with no "now" of the page's own.
  waitsForSes: 'The newsletter goes out through Amazon SES, which this site does not send through yet. You can write it and send yourself a test.',
  send: 'Send to the LCA newsletter list',
  sesBox: 'Send the test through Amazon SES',
}
const TODAY_SUBTITLE = `Send an email to members ${String.fromCharCode(0x2014)} everyone, or a targeted group by role, club, or membership status.`
/** The subtitle with mailLists off since decision 107, when Group email offers no member groups. */
const PEOPLE_SUBTITLE = 'Send an email to specific people: members by name, or any email address.'
const TODAY_NOBODY = `Nobody yet ${String.fromCharCode(0x2014)} search for a member or type an email address below.`
const PEOPLE_NOBODY = 'Nobody yet. Search for a member or type an email address below.'
const HELP_KEY = 'lca-newsletter-help'

const CLUBS = [{ id: 'club-sample', name: 'Example Chess Club', city: 'Sample City', meeting_schedule: 'Tuesdays', color: null, image_url: null, region: null }] as ApiClubListItem[]
const MEMBERS = [
  { id: 'member-1', email: 'player.one@example.org', full_name: 'Player One', uscf_id: null, membership_status: 'active', membership_expiry: null },
  { id: 'member-2', email: 'player.two@example.org', full_name: 'Player Two', uscf_id: null, membership_status: 'active', membership_expiry: null },
]
const CAMPAIGNS: ApiCampaign[] = [
  { id: 'campaign-sample', subject: 'Sample group message', total_recipients: 2, sent_count: 2, failed_count: 0, status: 'completed', created_at: '2026-11-02 15:00:00', completed_at: '2026-11-02 15:01:00' },
]
type Send = ApiNewsletter['summary']['recent'][number]
const SENT: Send = { id: 'campaign-newsletter-1', subject: 'Sample newsletter one', totalRecipients: 9, sentCount: 9, failedCount: 0, skippedCount: 0, status: 'completed', createdAt: '2026-11-03 15:00:00', completedAt: '2026-11-03 15:05:00' }
const SENDING: Send = { ...SENT, id: 'campaign-newsletter-2', subject: 'Sample newsletter two', sentCount: 3, status: 'sending', completedAt: null }

/** The newsletter's answer, with a made-up From line, so what the page shows is the server's. */
function newsletter(over: { sendsThrough?: string; recent?: Send[]; waits?: string | null } = {}): ApiNewsletter {
  return {
    list: { id: NEWSLETTER_LIST_ID, name: 'LCA newsletter' },
    from: 'Sample Sender <newsletter@example.org>',
    sendsThrough: over.sendsThrough ?? 'resend',
    summary: { addresses: 157, turnedOff: 2, stoppedAll: 1, doNotSend: 1, willGet: 153, recent: over.recent ?? [SENT], waits: over.waits ?? null },
  }
}

/** A page inside a router and a signed-in person of this role. */
function draw(page: ReactElement, role: MemberRole = 'lca_admin') {
  return render(
    <MemoryRouter>
      <AuthContext.Provider value={{ role } as unknown as AuthContextValue}>{page}</AuthContext.Provider>
    </MemoryRouter>,
  )
}

/** Markup with React's generated ids read in the order they appear, so two drawings compare whatever ids came before. */
function normalised(html: string): string {
  const seen = new Map<string, string>()
  return html.replace(/(?::|«|_)r[0-9a-z]+(?::|»|_)/g, (id) => {
    if (!seen.has(id)) seen.set(id, `generated-${seen.size}`)
    return seen.get(id)!
  })
}

/**
 * Today's page as this one draws it with mailLists off since decision 107, which offers no member groups: Specific
 * people is its one tab, so today's Groups of members tab goes, and the subtitle and the empty list say so. The
 * preview's logo is the 280-pixel copy the sent email draws, not the 2.4 MB original, at the same 120 pixels.
 */
function peopleOnly(html: string): string {
  return html
    .replaceAll('src="/lca-logo.jpg"', 'src="/email-logo.jpg"')
    .replace(/<button[^>]*role="tab"[^>]*>Groups of members<\/button>/, '')
    .replace(TODAY_SUBTITLE, PEOPLE_SUBTITLE)
    .replace(TODAY_NOBODY, PEOPLE_NOBODY)
}

/** Group email's Stop reports into an empty status line over the history, which today's page from before it does not have;
 * only that element is taken out. The Stop itself is in test/unit/admin-email-stop.test.tsx. */
function withoutStopLine(html: string): string {
  return html.replace('<div tabindex="-1" role="status" class="mb-3 rounded-sm text-sm text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus"></div>', '')
}

/** Today's Specific people flow, as a person meets it, with the markup after each step; today's page opens on Groups of members. */
async function statesOf(Page: typeof AdminEmailPage, embedded: boolean): Promise<string[]> {
  const { container } = draw(<Page embedded={embedded} />)
  const states: string[] = []
  await screen.findByText('Sample group message')
  fireEvent.click(screen.getByRole('tab', { name: 'Specific people' }))
  states.push(normalised(container.innerHTML))
  fireEvent.click(screen.getByRole('button', { name: 'Preview email' }))
  fireEvent.change(screen.getByPlaceholderText('e.g. Fall tournament registration is open'), { target: { value: 'Sample newsletter one' } })
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: '<p>Example words for a sample message.</p>' } })
  fireEvent.change(screen.getByPlaceholderText('you@example.com'), { target: { value: 'sender@example.org' } })
  states.push(normalised(container.innerHTML))
  fireEvent.click(screen.getByRole('button', { name: 'Choose people' }))
  await screen.findByText(/Nobody yet/)
  states.push(normalised(container.innerHTML))
  cleanup()
  return states
}

/** Every element whose own text holds these words. */
const holders = (words: string) => [...document.querySelectorAll('*')].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').includes(words)))
/** A span whose words, read whole with what sits in it, are these: a piece of a row's line, its separator in a span of its own. */
const piece = (words: string) => (_: string, el: Element | null) => el?.tagName === 'SPAN' && el.textContent === words

beforeEach(() => {
  for (const mock of Object.values(api)) mock.mockReset()
  api.getClubs.mockResolvedValue(CLUBS)
  api.adminGetMembers.mockResolvedValue(MEMBERS)
  // The live page asks the server for members (the paging plan's second part); this answers as the server does.
  api.adminFindMembers.mockImplementation(async ({ q, emails }: { q?: string; emails?: string[] }) => {
    const wanted = new Set((emails ?? []).map((e) => e.toLowerCase()))
    const found = MEMBERS.filter((m) => emails
      ? wanted.has(m.email.toLowerCase())
      : m.full_name.toLowerCase().includes(q ?? '') || m.email.toLowerCase().includes(q ?? ''))
    return { members: found, total: found.length, all: MEMBERS.length, unclaimed: 0, nextOffset: null }
  })
  api.getCampaigns.mockResolvedValue(CAMPAIGNS)
  api.getNewsletter.mockResolvedValue(newsletter())
  api.adminGetAuditLog.mockResolvedValue([])
  window.localStorage.clear()
  session.token = 'sample-session-token'
})
afterEach(() => {
  cleanup()
  flags.mailLists = false
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Group email with mailLists off', () => {
  it('draws Specific people as its one tab, no member groups (decision 107) and no word of the newsletter anywhere, and asks nothing of it', async () => {
    draw(<AdminEmailPage embedded />)
    await screen.findByText('Sample group message')
    expect(within(screen.getByRole('tablist')).getAllByRole('tab').map((t) => t.textContent)).toEqual(['Specific people'])
    expect(screen.getByText(PEOPLE_SUBTITLE)).toBeTruthy()
    const text = document.body.textContent ?? ''
    for (const words of ['Groups of members', 'All roles', 'All clubs', 'Any status', 'Review recipients', 'Leave all three at their defaults to reach everyone.', TODAY_SUBTITLE]) {
      expect(text, words).not.toContain(words)
    }
    for (const words of [WORDS.tab, WORDS.subtitle, WORDS.guardrails, WORDS.bothLinks, WORDS.specificPeople, WORDS.waitsForSes, WORDS.send, 'Who gets it', 'Help', 'addresses will get it', 'Stop sending']) {
      expect(text, words).not.toContain(words)
    }
    expect(api.getNewsletter).not.toHaveBeenCalled()
  })

  it('reads and writes no key in the browser', async () => {
    const get = vi.spyOn(Storage.prototype, 'getItem')
    const set = vi.spyOn(Storage.prototype, 'setItem')
    draw(<AdminEmailPage embedded />)
    await screen.findByText('Sample group message')
    fireEvent.click(screen.getByRole('tab', { name: 'Specific people' }))
    expect(get).not.toHaveBeenCalled()
    expect(set).not.toHaveBeenCalled()
    expect(window.localStorage.getItem(HELP_KEY)).toBeNull()
  })

  it.each([true, false])('draws the same markup as today\'s Specific people, state by state, but for its one tab and its words, embedded %s', async (embedded) => {
    const today = await statesOf(AdminEmailPageToday, embedded)
    const now = await statesOf(AdminEmailPage, embedded)
    expect(now).toHaveLength(3)
    expect(now.map(withoutStopLine)).toEqual(today.map(peopleOnly))
  })
})

describe('Group email with mailLists on: the tabs', () => {
  beforeEach(() => {
    flags.mailLists = true
  })

  it('opens on the newsletter tab beside Specific people, with no Groups of members, no role, club or status menu and no Review recipients, on first render and after each tab change', async () => {
    draw(<AdminEmailPage embedded />)
    await screen.findByText('153 addresses will get it.')
    const tabs = () => within(screen.getByRole('tablist')).getAllByRole('tab')
    expect(tabs().map((t) => t.textContent)).toEqual([WORDS.tab, 'Specific people'])
    expect(tabs()[0].getAttribute('aria-selected')).toBe('true')
    const noGroups = () => {
      for (const words of ['Groups of members', 'All roles', 'All clubs', 'Any status', 'Review recipients', 'Leave all three at their defaults to reach everyone.']) {
        expect(document.body.textContent, words).not.toContain(words)
      }
    }
    noGroups()
    fireEvent.click(screen.getByRole('tab', { name: 'Specific people' }))
    noGroups()
    expect(screen.getByRole('button', { name: 'Choose people' })).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: WORDS.tab }))
    noGroups()
    await waitFor(() => expect(api.getNewsletter).toHaveBeenCalledTimes(2))
  })

  it('gives the subtitle its new words, embedded and as a page, and today\'s words with the switch off', async () => {
    draw(<AdminEmailPage embedded />)
    expect(screen.getByText(WORDS.subtitle)).toBeTruthy()
    cleanup()
    draw(<AdminEmailPage />)
    expect(screen.getByText(WORDS.subtitle)).toBeTruthy()
    expect(document.body.textContent).not.toContain(TODAY_SUBTITLE)
    cleanup()
    flags.mailLists = false
    draw(<AdminEmailPage />)
    expect(screen.getByText(PEOPLE_SUBTITLE)).toBeTruthy()
    expect(document.body.textContent).not.toContain(TODAY_SUBTITLE)
  })

  it('has no filters, no review list, no search to add people and no typed-in addresses in the newsletter tab', async () => {
    draw(<AdminEmailPage embedded />)
    await screen.findByText('153 addresses will get it.')
    expect(screen.queryByPlaceholderText(/Add a member by name/)).toBeNull()
    expect(screen.queryByText(/This will email/)).toBeNull()
    expect(screen.queryByRole('button', { name: /Remove/ })).toBeNull()
    expect(screen.queryByText(/No account/)).toBeNull()
  })
})

describe('Group email with mailLists on: what the newsletter tab says', () => {
  beforeEach(() => {
    flags.mailLists = true
  })

  it('gives the count as one short line and the sender from the answer, with Who gets it closed until it is pressed', async () => {
    draw(<AdminEmailPage embedded />)
    expect(await screen.findByText('153 addresses will get it.')).toBeTruthy()
    expect(screen.getByText('It goes from Sample Sender <newsletter@example.org>.')).toBeTruthy()
    const who = screen.getByRole('button', { name: 'Who gets it' })
    expect(who.getAttribute('aria-expanded')).toBe('false')
    const region = document.getElementById(who.getAttribute('aria-controls') ?? '')!
    expect(region).toBeTruthy()
    expect(region.hidden).toBe(true)
    fireEvent.click(who)
    expect(who.getAttribute('aria-expanded')).toBe('true')
    expect(region.hidden).toBe(false)
    expect(region.textContent).toBe('Every address on an account with an active membership, once. Left out: 3 who turned the newsletter off and 1 that no longer receive mail.')
    fireEvent.click(who)
    expect(region.hidden).toBe(true)
  })

  it('opens Help by itself on the first visit, with the sentences that only explain inside it and nowhere else, and keeps it closed on the next visit until it is pressed', async () => {
    draw(<AdminEmailPage embedded />)
    await screen.findByText('153 addresses will get it.')
    const help = screen.getByRole('button', { name: 'Help' })
    expect(help.getAttribute('aria-expanded')).toBe('true')
    const region = document.getElementById(help.getAttribute('aria-controls') ?? '')!
    expect(region.tagName).toBe('SECTION')
    expect(region.hidden).toBe(false)
    expect(within(region).getByRole('heading', { name: 'Help' })).toBeTruthy()
    expect(region.getAttribute('role')).not.toBe('dialog')
    expect(region.contains(document.activeElement)).toBe(false)
    for (const words of [WORDS.guardrails, WORDS.bothLinks]) {
      expect(holders(words), words).toHaveLength(1)
      expect(region.contains(holders(words)[0]), words).toBe(true)
    }
    expect(window.localStorage.getItem(HELP_KEY)).not.toBeNull()
    // On Specific people, Help holds that tab's line, and the newsletter's lines are not drawn.
    fireEvent.click(screen.getByRole('tab', { name: 'Specific people' }))
    expect(holders(WORDS.specificPeople)).toHaveLength(1)
    expect(region.contains(holders(WORDS.specificPeople)[0])).toBe(true)
    expect(holders(WORDS.guardrails)).toEqual([])
    // Today's own line under Specific people stays where it is, outside Help.
    expect(region.textContent).not.toContain('Start from nobody')
    expect(screen.getByText(/^Start from nobody/)).toBeTruthy()
    cleanup()

    draw(<AdminEmailPage embedded />)
    await screen.findByText('153 addresses will get it.')
    const again = screen.getByRole('button', { name: 'Help' })
    expect(again.getAttribute('aria-expanded')).toBe('false')
    const closed = document.getElementById(again.getAttribute('aria-controls') ?? '')!
    expect(closed.hidden).toBe(true)
    fireEvent.click(again)
    expect(again.getAttribute('aria-expanded')).toBe('true')
    expect(closed.hidden).toBe(false)
    fireEvent.click(again)
    expect(closed.hidden).toBe(true)
  })

  it('starts Help closed and still works in a browser that refuses storage', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage refused')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage refused')
    })
    draw(<AdminEmailPage embedded />)
    await screen.findByText('153 addresses will get it.')
    const help = screen.getByRole('button', { name: 'Help' })
    expect(help.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(help)
    expect(help.getAttribute('aria-expanded')).toBe('true')
  })

  it('draws the send button off while Resend sends, with the two sentences beside it, word for word', async () => {
    draw(<AdminEmailPage embedded />)
    await screen.findByText('153 addresses will get it.')
    const send = screen.getByRole('button', { name: WORDS.send }) as HTMLButtonElement
    expect(send.disabled).toBe(true)
    expect(holders(WORDS.waitsForSes)).toHaveLength(1)
    expect(send.parentElement!.contains(holders(WORDS.waitsForSes)[0])).toBe(true)
  })

  it('draws the preview\'s footer with the reason and both labels from domain/mail/footer.ts, underlined, and no postal address; Specific people\'s preview has none', async () => {
    draw(<AdminEmailPage embedded />)
    await screen.findByText('153 addresses will get it.')
    fireEvent.click(screen.getByRole('button', { name: 'Preview email' }))
    const words = LIST_FOOTER_WORDS[NEWSLETTER_LIST_ID]
    expect(screen.getByText(words.reason)).toBeTruthy()
    for (const label of [words.unsubscribeLabel, PREFERENCES_LABEL]) expect(screen.getByText(label).style.textDecoration, label).toBe('underline')
    const preview = screen.getByText(words.reason).closest('.rounded-xl') as HTMLElement
    expect(preview.textContent).not.toMatch(/\bP\.?\s?O\.?\s+Box\b|\bSuite\s+\d|\b\d{5}(?:-\d{4})?\b/i)
    fireEvent.click(screen.getByRole('tab', { name: 'Specific people' }))
    expect(screen.queryByText(words.reason)).toBeNull()
    expect(screen.queryByText(PREFERENCES_LABEL)).toBeNull()
    expect(EVENT_MAIL_STILL_COMES).not.toBe('')
  })
})

describe('Group email with mailLists on: the send, the stop and the recent sends', () => {
  beforeEach(() => {
    flags.mailLists = true
  })

  async function written() {
    draw(<AdminEmailPage embedded />)
    await screen.findByText('153 addresses will get it.')
    fireEvent.change(screen.getByPlaceholderText('e.g. Fall tournament registration is open'), { target: { value: 'Sample newsletter three' } })
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: '<p>Example words for a sample newsletter.</p>' } })
  }

  it('asks with the count once Amazon SES sends, and calls sendNewsletter on the yes; a no sends nothing', async () => {
    api.getNewsletter.mockResolvedValue(newsletter({ sendsThrough: 'ses' }))
    api.sendNewsletter.mockResolvedValue({ campaignId: 'campaign-newsletter-3', totalRecipients: 153, status: 'sending' })
    const ask = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    await written()
    const send = screen.getByRole('button', { name: WORDS.send }) as HTMLButtonElement
    expect(send.disabled).toBe(false)
    expect(document.body.textContent).not.toContain(WORDS.waitsForSes)
    fireEvent.click(send)
    expect(ask).toHaveBeenLastCalledWith('Send to the LCA newsletter list (153 addresses)?')
    expect(api.sendNewsletter).not.toHaveBeenCalled()
    fireEvent.click(send)
    await waitFor(() => expect(api.sendNewsletter).toHaveBeenCalledWith({ subject: 'Sample newsletter three', bodyHtml: '<p>Example words for a sample newsletter.</p>' }))
    expect(api.createCampaign).not.toHaveBeenCalled()
  })

  it('shows a refusal in the server\'s own words in the page\'s error line, a status region in the page before its words', async () => {
    api.getNewsletter.mockResolvedValue(newsletter({ sendsThrough: 'ses' }))
    api.sendNewsletter.mockRejectedValue(new ApiError('The newsletter is already sending. Wait for it to finish.', 409))
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await written()
    const regions = screen.getAllByRole('status')
    fireEvent.click(screen.getByRole('button', { name: WORDS.send }))
    const refusal = await screen.findByText('The newsletter is already sending. Wait for it to finish.')
    expect(refusal.getAttribute('role')).toBe('status')
    expect(regions).toContain(refusal)
  })

  it('offers Stop sending while a newsletter is sending, asks, calls stopNewsletter and says how many were not sent it', async () => {
    api.getNewsletter.mockResolvedValue(newsletter({ recent: [SENDING, SENT] }))
    api.stopNewsletter.mockResolvedValue({ stopped: 6 })
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(true)
    draw(<AdminEmailPage embedded />)
    const stop = await screen.findByRole('button', { name: 'Stop sending' })
    const status = within(stop.parentElement!).getAllByRole('status')[0]
    expect(status.textContent).toBe('')
    fireEvent.click(stop)
    expect(ask).toHaveBeenCalledWith("Stop the newsletter? Addresses not yet reached won't get it.")
    await waitFor(() => expect(status.textContent).toBe('Stopped. 6 addresses were not sent it.'))
    expect(api.stopNewsletter).toHaveBeenCalledTimes(1)
  })

  it('calls nothing when the stop is declined, and shows a refused stop\'s words as the server gives them, with no "Stopped." beside them', async () => {
    api.getNewsletter.mockResolvedValue(newsletter({ recent: [SENDING] }))
    api.stopNewsletter.mockRejectedValue(new ApiError('No newsletter is sending.', 409))
    const ask = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    draw(<AdminEmailPage embedded />)
    const stop = await screen.findByRole('button', { name: 'Stop sending' })
    fireEvent.click(stop)
    expect(ask).toHaveBeenCalledTimes(1)
    expect(api.stopNewsletter).not.toHaveBeenCalled()
    fireEvent.click(stop)
    expect(await screen.findByText('No newsletter is sending.')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/Stopped\. \d+ addresses were not sent it\./)
    expect((stop as HTMLButtonElement).disabled).toBe(false)
  })

  it('writes the words a newsletter waits for only while it is sending', async () => {
    const waits = 'Not sent yet: list mail goes out through Amazon SES only.'
    api.getNewsletter.mockResolvedValue(newsletter({ recent: [SENT], waits }))
    draw(<AdminEmailPage embedded />)
    await screen.findByText('153 addresses will get it.')
    expect(holders(waits)).toEqual([])
  })

  it('draws no stop while nothing is sending', async () => {
    draw(<AdminEmailPage embedded />)
    await screen.findByText('153 addresses will get it.')
    expect(screen.queryByRole('button', { name: 'Stop sending' })).toBeNull()
  })

  it('draws the newsletter\'s recent sends in the history\'s rows, and the words a sending one waits for in the status region beside them', async () => {
    const waits = 'Not sent yet: list mail goes out through Amazon SES only.'
    api.getNewsletter.mockResolvedValue(newsletter({ recent: [SENDING, SENT], waits }))
    draw(<AdminEmailPage embedded />)
    // Since checkpoint M's review the words sit in the sending newsletter's own row, named by its subject.
    await screen.findByText('153 addresses will get it.')
    const history = screen.getByRole('heading', { name: 'Send history' }).parentElement!
    // Since checkpoint M's pictures (P2) the line is two sentences, and the row's status reads "Waiting" while it waits.
    const words = await within(history).findByText(`\u201c${SENDING.subject}\u201d is waiting. ${waits}`)
    expect(words.closest('[role="status"]')).toBeTruthy()
    expect(history.contains(words)).toBe(true)
    for (const subject of [SENDING.subject, SENT.subject]) expect(within(history).getByText(subject)).toBeTruthy()
    expect(within(history).getByText('Waiting')).toBeTruthy()
    expect(within(history).getByText('Completed')).toBeTruthy()
    // Group email's own history comes back with the Specific people tab.
    fireEvent.click(screen.getByRole('tab', { name: 'Specific people' }))
    expect(within(history).getByText('Sample group message')).toBeTruthy()
    expect(within(history).queryByText(new RegExp(waits))).toBeNull()
  })

  it('gives each row the time of its send as the site writes a stored time, in the recent sends and in the history alike, and today\'s words with the switch off', async () => {
    draw(<AdminEmailPage embedded />)
    // 3:00 PM in UTC, as the database wrote it, is 9:00 AM in Louisiana, the clocks having gone back on Sunday, November 1, 2026.
    // Since checkpoint M's review the count is in a span of its own, so the line is read whole.
    const line = (words: string) => (_: string, el: Element | null) => el?.tagName === 'P' && el.textContent === words
    expect(await screen.findByText(line('Tue, Nov 3, 2026 · 9:00 AM · 9 recipients'))).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Specific people' }))
    expect(await screen.findByText(line('Mon, Nov 2, 2026 · 9:00 AM · 2 recipients'))).toBeTruthy()
    cleanup()

    flags.mailLists = false
    const { container } = draw(<AdminEmailPage embedded />)
    await screen.findByText('Sample group message')
    expect(container.textContent).toContain(`${new Date(CAMPAIGNS[0].created_at).toLocaleString()} · 2 recipients`)
    expect(container.textContent).not.toContain('Mon, Nov 2, 2026')
  })

  it('reads the newsletter again every 3 seconds while one is sending, on the page\'s one timer', async () => {
    // Only the page's 3 second timer is held. Every other interval runs as usual, waitFor's own 50 ms check among them:
    // held too, waitFor looked again only when the page changed, so a timer set after the last change was never seen.
    const timers: Array<() => void> = []
    const realSetInterval = globalThis.setInterval
    vi.spyOn(globalThis, 'setInterval').mockImplementation(((callback: () => void, ms?: number) => {
      if (ms !== 3000) return realSetInterval(callback, ms)
      timers.push(callback)
      return realSetInterval(() => {}, 3_600_000)
    }) as unknown as typeof setInterval)
    api.getNewsletter.mockResolvedValue(newsletter({ recent: [SENDING] }))
    draw(<AdminEmailPage embedded />)
    await screen.findByText(SENDING.subject)
    await waitFor(() => expect(timers.length).toBeGreaterThan(0))
    const calls = api.getNewsletter.mock.calls.length
    timers.at(-1)!()
    await waitFor(() => expect(api.getNewsletter.mock.calls.length).toBe(calls + 1))
    expect(api.getCampaigns.mock.calls.length).toBeGreaterThan(1)
  })
})

describe('Group email with mailLists on: the test send', () => {
  beforeEach(() => {
    flags.mailLists = true
  })

  async function testWritten(role: MemberRole) {
    api.sendNewsletterTest.mockResolvedValue({ sent: true })
    api.sendTestCampaignEmail.mockResolvedValue({ sent: true })
    draw(<AdminEmailPage embedded />, role)
    await screen.findByText('153 addresses will get it.')
    fireEvent.change(screen.getByPlaceholderText('e.g. Fall tournament registration is open'), { target: { value: 'Sample newsletter three' } })
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: '<p>Example words.</p>' } })
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), { target: { value: 'sender@example.org' } })
  }

  it('sends the newsletter\'s own test from the test box, and through Amazon SES only when an LCA admin ticks the box', async () => {
    await testWritten('lca_admin')
    const box = screen.getByRole('checkbox', { name: WORDS.sesBox }) as HTMLInputElement
    expect(box.checked).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Send test' }))
    await screen.findByText('Test email sent to sender@example.org.')
    expect(api.sendNewsletterTest).toHaveBeenLastCalledWith({ to: 'sender@example.org', subject: 'Sample newsletter three', bodyHtml: '<p>Example words.</p>' })
    fireEvent.click(box)
    fireEvent.click(screen.getByRole('button', { name: 'Send test' }))
    await waitFor(() => expect(api.sendNewsletterTest).toHaveBeenLastCalledWith({ to: 'sender@example.org', subject: 'Sample newsletter three', bodyHtml: '<p>Example words.</p>', service: 'ses' }))
    expect(api.sendTestCampaignEmail).not.toHaveBeenCalled()
    // Specific people's test is today's.
    fireEvent.click(screen.getByRole('tab', { name: 'Specific people' }))
    expect(screen.queryByRole('checkbox', { name: WORDS.sesBox })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Send test' }))
    await waitFor(() => expect(api.sendTestCampaignEmail).toHaveBeenCalledWith({ email: 'sender@example.org', subject: 'Sample newsletter three', bodyHtml: '<p>Example words.</p>' }))
  })

  it('shows a failed test send\'s words as the server gives them, and sends no other test', async () => {
    api.sendNewsletterTest.mockRejectedValue(new ApiError('The test could not be sent.', 502))
    await testWritten('lca_admin')
    api.sendNewsletterTest.mockRejectedValue(new ApiError('The test could not be sent.', 502))
    fireEvent.click(screen.getByRole('button', { name: 'Send test' }))
    expect(await screen.findByText('The test could not be sent.')).toBeTruthy()
    expect(screen.queryByText(/^Test email sent to/)).toBeNull()
    expect(api.sendNewsletterTest).toHaveBeenCalledTimes(1)
    expect(api.sendTestCampaignEmail).not.toHaveBeenCalled()
  })

  it('draws no Amazon SES box for an LCA Observer who reaches the tab, nor for anyone once Amazon SES sends', async () => {
    await testWritten('lca_observer')
    expect(screen.queryByRole('checkbox', { name: WORDS.sesBox })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Send test' }))
    await waitFor(() => expect(api.sendNewsletterTest).toHaveBeenCalledWith({ to: 'sender@example.org', subject: 'Sample newsletter three', bodyHtml: '<p>Example words.</p>' }))
    cleanup()
    api.getNewsletter.mockResolvedValue(newsletter({ sendsThrough: 'ses' }))
    await testWritten('lca_admin')
    expect(screen.queryByRole('checkbox', { name: WORDS.sesBox })).toBeNull()
  })
})

describe('the newsletter\'s four calls', () => {
  const calls = vi.fn()
  const answer = (body: unknown, status = 200) => {
    calls.mockImplementation(async () => new Response(JSON.stringify(body), { status }))
    vi.stubGlobal('fetch', calls)
  }
  const sent = (i = 0) => {
    const [url, init] = calls.mock.calls[i] as [string, RequestInit | undefined]
    return { url, method: init?.method ?? 'GET', headers: (init?.headers ?? {}) as Record<string, string>, body: init?.body }
  }

  it('send the sign-in header to their paths, and read a refusal as the server\'s own words', async () => {
    const admin = await vi.importActual<typeof import('@/areas/admin/api')>('@/areas/admin/api')
    const bearer = { 'Content-Type': 'application/json', Authorization: 'Bearer sample-session-token' }
    answer(newsletter())
    expect(await admin.getNewsletter()).toEqual(newsletter())
    expect(sent()).toEqual({ url: '/api/admin/mail/newsletter', method: 'GET', headers: bearer, body: undefined })
    calls.mockClear()
    answer({ campaignId: 'campaign-newsletter-3', totalRecipients: 153, status: 'sending' }, 201)
    await admin.sendNewsletter({ subject: 'Sample newsletter three', bodyHtml: '<p>Example words.</p>' })
    expect(sent()).toEqual({ url: '/api/admin/mail/newsletter', method: 'POST', headers: bearer, body: '{"subject":"Sample newsletter three","bodyHtml":"<p>Example words.</p>"}' })
    calls.mockClear()
    answer({ sent: true })
    await admin.sendNewsletterTest({ to: 'sender@example.org', subject: 'Sample newsletter three', bodyHtml: '<p>Example words.</p>', service: 'ses' })
    expect(sent()).toEqual({ url: '/api/admin/mail/newsletter/test', method: 'POST', headers: bearer, body: '{"to":"sender@example.org","subject":"Sample newsletter three","bodyHtml":"<p>Example words.</p>","service":"ses"}' })
    calls.mockClear()
    answer({ stopped: 4 })
    expect(await admin.stopNewsletter()).toEqual({ stopped: 4 })
    expect(sent()).toEqual({ url: '/api/admin/mail/newsletter/stop', method: 'POST', headers: bearer, body: undefined })
    answer({ error: 'No newsletter is sending.' }, 409)
    await expect(admin.stopNewsletter()).rejects.toMatchObject({ message: 'No newsletter is sending.', status: 409 })
  })
})

describe('the audit log\'s label for a stopped newsletter', () => {
  it('reads "Stopped a newsletter", and the Group email filter asks for it beside a sent one', async () => {
    const entry: ApiAuditEntry = {
      id: 'audit-sample', actor_id: 'member-1', actor_email: 'player.one@example.org', action: 'group_email_stopped', target_member_id: null,
      target_label: 'Sample newsletter two', detail: JSON.stringify({ campaign_id: 'campaign-newsletter-2', stopped: 6 }), created_at: '2026-11-03 15:10:00',
    }
    api.adminGetAuditLog.mockResolvedValue([entry])
    render(<AuditLogPanel />)
    expect(await screen.findByText('Stopped a newsletter')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Group email' }))
    // Moved by Group email's own stop: the filter asks for 'group_email_send_stopped' too.
    await waitFor(() => expect(api.adminGetAuditLog).toHaveBeenLastCalledWith({ action: 'group_email_sent,group_email_stopped,group_email_send_stopped,newsletter_removed', limit: 200 }))
  })

  it('reads a past newsletter taken off the Newsletter page\'s list, deleted or only hidden, in words', async () => {
    const row = (removed: 'deleted' | 'hidden', id: string): ApiAuditEntry => ({
      id, actor_id: 'member-1', actor_email: 'player.one@example.org', action: 'newsletter_removed', target_member_id: null,
      target_label: `Sample letter ${removed}`, detail: JSON.stringify({ list: 'lca-newsletter', removed }), created_at: '2026-11-03 15:10:00',
    })
    api.adminGetAuditLog.mockResolvedValue([row('deleted', 'audit-sample-1'), row('hidden', 'audit-sample-2')])
    render(<AuditLogPanel />)
    expect(await screen.findAllByText('Removed a past newsletter')).toHaveLength(2)
    expect(screen.getByText(/· A letter never sent, deleted$/)).toBeTruthy()
    expect(screen.getByText(/· Taken off the list of last newsletters; the send is kept$/)).toBeTruthy()
  })
})

describe('Group email with mailLists on: checkpoint M\'s review (decision 52, part B, and the media manager\'s test)', () => {
  beforeEach(() => {
    flags.mailLists = true
  })

  /** The class an element and every element around it carry, read up to the page. */
  const classesUp = (el: Element | null): string => (el ? `${el.getAttribute('class') ?? ''} ${classesUp(el.parentElement)}` : '')
  const SMALL = /(?:^|\s)text-(?:xs|\[(?:9|10|11|12|13)px\])(?:\s|$)/

  it('draws the tab\'s words at 14px: the Help body, the count line, the sender, the notes under the form and the reason Send is off', async () => {
    draw(<AdminEmailPage embedded />)
    await screen.findByText('153 addresses will get it.')
    fireEvent.click(screen.getByRole('button', { name: 'Preview email' }))
    for (const words of [
      WORDS.guardrails, WORDS.bothLinks, ' addresses will get it.', 'It goes from ', WORDS.waitsForSes,
      'Send yourself a test before the real thing', 'Test emails are marked [TEST]', "This is how it will look in the recipient's inbox:", WORDS.sesBox,
    ]) {
      const [holder] = holders(words)
      expect(holder, words).toBeTruthy()
      const own = holder.getAttribute('class') ?? ''
      const nearest = own.match(/text-(?:sm|xs|base|\[\d+px\])/) ? own : classesUp(holder)
      expect(nearest, words).toMatch(/(?:^|\s)text-sm(?:\s|$)/)
      expect(own, words).not.toMatch(SMALL)
    }
  })

  it('makes the Help and Who gets it openers 44px tall, and on a phone the tab\'s buttons, Preview email, Send test and Send', async () => {
    api.getNewsletter.mockResolvedValue(newsletter({ recent: [SENDING, SENT] }))
    draw(<AdminEmailPage embedded />)
    await screen.findByText('153 addresses will get it.')
    for (const name of ['Help', 'Who gets it']) expect(screen.getByRole('button', { name }).getAttribute('class'), name).toMatch(/(?:^|\s)min-h-11(?:\s|$)/)
    const tall = [...screen.getAllByRole('tab'), ...['Preview email', 'Send test', WORDS.send, 'Stop sending'].map((name) => screen.getByRole('button', { name }))]
    for (const control of tall) expect(control.getAttribute('class'), control.textContent ?? '').toMatch(/(?:^|\s)max-sm:min-h-11(?:\s|$)/)
  })

  it('names the newsletter that waits by its subject beside its own counts, and gives the same words beside the Send button it holds back', async () => {
    const waits = 'Not sent yet: the mail key is missing on this deployment.'
    api.getNewsletter.mockResolvedValue(newsletter({ sendsThrough: 'ses', recent: [SENDING, SENT], waits }))
    draw(<AdminEmailPage embedded />)
    const line = `\u201c${SENDING.subject}\u201d is waiting. ${waits}`
    const both = await screen.findAllByText(line)
    expect(both).toHaveLength(2)
    const row = screen.getByText(SENDING.subject).closest('.rounded-xl')!
    expect(row.contains(both[1]) || row.contains(both[0])).toBe(true)
    const send = screen.getByRole('button', { name: WORDS.send }) as HTMLButtonElement
    expect(send.disabled).toBe(true)
    expect(both.some((el) => send.parentElement!.contains(el))).toBe(true)
  })

  it('says beside Send, off, that a newsletter is sending while it waits for no reason of its own, in the server\'s words', async () => {
    api.getNewsletter.mockResolvedValue(newsletter({ sendsThrough: 'ses', recent: [SENDING] }))
    const { ALREADY_SENDING } = await import('../../functions/utils/mail/newsletterAnswers')
    draw(<AdminEmailPage embedded />)
    await screen.findByText('153 addresses will get it.')
    const send = screen.getByRole('button', { name: WORDS.send }) as HTMLButtonElement
    expect(send.disabled).toBe(true)
    expect(within(send.parentElement!).getByText(ALREADY_SENDING)).toBeTruthy()
  })

  it('keeps a recent send\'s count with its noun, the number and "recipients" in one span that does not break', async () => {
    draw(<AdminEmailPage embedded />)
    // Since checkpoint M's pictures (P1) the separator before the count travels with it; since the fix before the switch-on
    // (F1) the count is a piece of the row's line, which does not break either.
    const count = await screen.findByText(piece('· 9 recipients'))
    expect(count.tagName).toBe('SPAN')
    expect(count.getAttribute('class')?.split(/\s+/)).toContain('whitespace-nowrap')
  })

  it('writes the reason beside Send from the one copy the server answers with, with no word of the page\'s own', async () => {
    const server = await import('../../functions/utils/mail/newsletterAnswers')
    const words = await import('@domain/mail/newsletterWords')
    expect(words.WAITS_FOR_SES).toBe(server.WAITS_FOR_SES)
    expect(words.ALREADY_SENDING).toBe(server.ALREADY_SENDING)
    draw(<AdminEmailPage embedded />)
    await screen.findByText('153 addresses will get it.')
    expect(holders(server.WAITS_FOR_SES)).toHaveLength(1)
    expect(document.body.textContent).not.toContain('send yourself a test now')
  })

  it('draws the media manager\'s test with no address box: it goes to their own address, shown whole, with the page\'s words on its button', async () => {
    api.sendNewsletterTest.mockResolvedValue({ sent: true })
    const who = { role: 'member', member: { id: 'member-sample-mm', email: 'player.one@example.org' }, user: { id: 'member-sample-mm', email: 'player.one@example.org' } }
    render(
      <MemoryRouter>
        <AuthContext.Provider value={who as unknown as AuthContextValue}><AdminEmailPage embedded mediaManager={{ secondFactor: true }} /></AuthContext.Provider>
      </MemoryRouter>,
    )
    await screen.findByText('153 addresses will get it.')
    expect(screen.queryByPlaceholderText('you@example.com')).toBeNull()
    expect(screen.getByText('player.one@example.org')).toBeTruthy()
    fireEvent.change(screen.getByPlaceholderText('e.g. Fall tournament registration is open'), { target: { value: 'Sample newsletter three' } })
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: '<p>Example words.</p>' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send test' }))
    await waitFor(() => expect(api.sendNewsletterTest).toHaveBeenCalledWith({ to: 'player.one@example.org', subject: 'Sample newsletter three', bodyHtml: '<p>Example words.</p>' }))
    expect(await screen.findByText('Test email sent to player.one@example.org.')).toBeTruthy()
  })
})

describe('the newsletter tab\'s sizes, read from the classes it wears and compiled by Tailwind (checkpoint M\'s review, decision 52, B3)', () => {
  beforeEach(() => {
    flags.mailLists = true
  })

  /** The pixels an element's words are drawn at: the size class it wears, or the nearest around it, as Tailwind compiles it. */
  async function fontPx(el: Element): Promise<number> {
    const token = sizeClassOf(el)
    // Words that wear no size class are drawn at the page's own size, the browser's default 16px.
    if (token === null) return 16
    const set = setBy((await builder())([token]), token, 'font-size')
    expect(set, token).not.toBeNull()
    return set!.px
  }

  /** Every element that holds words of its own, the email preview's own look and the page's titles apart. */
  function wordsOnTheTab(root: ParentNode = document.body): Element[] {
    const preview = screen.queryByText("This is how it will look in the recipient's inbox:")?.nextElementSibling
    return [...root.querySelectorAll('*')].filter(
      (el) =>
        !/^H[1-3]$/.test(el.tagName) &&
        !preview?.contains(el) &&
        [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== ''),
    )
  }

  it('is 14px for the Help body, the count line, the sender line, the notes under the form and the reasons Send is off', async () => {
    api.getNewsletter.mockResolvedValue(newsletter({ sendsThrough: 'ses', recent: [SENDING], waits: 'Not sent yet: the mail key is missing on this deployment.' }))
    draw(<AdminEmailPage embedded />)
    await screen.findByText('153 addresses will get it.')
    fireEvent.click(screen.getByRole('button', { name: 'Preview email' }))
    fireEvent.click(screen.getByRole('button', { name: 'Who gets it' }))
    for (const words of [WORDS.guardrails, WORDS.bothLinks, ' addresses will get it.', 'It goes from ', 'Every address on an account', 'Send yourself a test before the real thing', 'Test emails are marked [TEST]', "This is how it will look in the recipient's inbox:", 'is waiting. Not sent yet']) {
      const [holder] = holders(words)
      expect(holder, words).toBeTruthy()
      expect(await fontPx(holder!), words).toBeGreaterThanOrEqual(14)
    }
    expect(await fontPx(holders('Add a subject and a message before sending.')[0]), 'the reason Send is off with nothing written').toBeGreaterThanOrEqual(14)
  })

  it('draws no word of the form under 14px, its buttons among them, but for the email preview, which is the email\'s own look', async () => {
    api.getNewsletter.mockResolvedValue(newsletter({ recent: [] }))
    draw(<AdminEmailPage embedded />)
    await screen.findByText('153 addresses will get it.')
    fireEvent.click(screen.getByRole('button', { name: 'Preview email' }))
    const small: string[] = []
    for (const el of wordsOnTheTab()) {
      const px = await fontPx(el)
      if (px < 14) small.push(`${px}px <${el.tagName.toLowerCase()}> ${(el.textContent ?? '').trim().slice(0, 40)}`)
    }
    expect(small).toEqual([])
  })

  it('draws the newsletter\'s recent sends at 14px or more: the time and count line, the status and the counts a person reads', async () => {
    api.getNewsletter.mockResolvedValue(newsletter({ sendsThrough: 'ses', recent: [SENDING, SENT], waits: 'Not sent yet: the mail key is missing on this deployment.' }))
    draw(<AdminEmailPage embedded />)
    await screen.findByText('153 addresses will get it.')
    const history = screen.getByRole('heading', { name: 'Send history' }).parentElement!
    const small: string[] = []
    for (const el of wordsOnTheTab(history)) {
      const px = await fontPx(el)
      if (px < 14) small.push(`${px}px <${el.tagName.toLowerCase()}> ${(el.textContent ?? '').trim().slice(0, 40)}`)
    }
    expect(small).toEqual([])
  })

  it('makes the Help and Who gets it openers 44px tall at every width', async () => {
    draw(<AdminEmailPage embedded />)
    await screen.findByText('153 addresses will get it.')
    const css = (await builder())(['min-h-11'])
    expect(setBy(css, 'min-h-11', 'min-height')).toEqual({ px: 44, media: null })
    for (const name of ['Help', 'Who gets it']) {
      expect(screen.getByRole('button', { name }).getAttribute('class')?.split(/\s+/), name).toContain('min-h-11')
    }
  })

  it('makes the tab\'s buttons, Preview email, Send test, Send and Stop sending 44px tall under 40rem, the width a phone has', async () => {
    api.getNewsletter.mockResolvedValue(newsletter({ recent: [SENDING, SENT] }))
    draw(<AdminEmailPage embedded />)
    await screen.findByText('153 addresses will get it.')
    const css = (await builder())(['max-sm:min-h-11'])
    expect(setBy(css, 'max-sm:min-h-11', 'min-height')).toEqual({ px: 44, media: 'width < 40rem' })
    const controls = [...screen.getAllByRole('tab'), ...['Preview email', 'Send test', WORDS.send, 'Stop sending'].map((name) => screen.getByRole('button', { name }))]
    for (const control of controls) expect(control.getAttribute('class')?.split(/\s+/), control.textContent ?? '').toContain('max-sm:min-h-11')
  })
})

describe('Group email after the pictures of the real pages (checkpoint M, P1, P2 and P4 to P6)', () => {
  const WAITS = 'Not sent yet: list mail goes out through Amazon SES only.'
  const NOTE_NOW = 'Test emails are marked [TEST] in the subject. They do not count toward send history and do not appear in it.'
  const NOTE_TODAY = `Test emails are marked [TEST] in the subject and don't count toward ${String.fromCharCode(0x2014)} or appear in ${String.fromCharCode(0x2014)} send history.`
  const FAILED: Send = { ...SENT, id: 'campaign-newsletter-0', subject: 'Sample newsletter zero', sentCount: 7, failedCount: 2 }
  const rowOf = (subject: string) => screen.getByText(subject).closest('.rounded-xl') as HTMLElement
  /** Every text node in an element, with the element it sits in. */
  const textsIn = (root: Element) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    const found: Array<{ text: string; parent: Element }> = []
    for (let node = walker.nextNode(); node; node = walker.nextNode()) found.push({ text: node.textContent ?? '', parent: node.parentElement! })
    return found
  }

  describe('with mailLists on', () => {
    beforeEach(() => {
      flags.mailLists = true
    })

    it('P1: keeps each separator of a recent send\'s row with the words after it, in a span that does not break, so no line ends in a dot', async () => {
      api.getNewsletter.mockResolvedValue(newsletter({ recent: [SENDING, FAILED], waits: WAITS }))
      draw(<AdminEmailPage embedded />)
      await screen.findByText(FAILED.subject)
      for (const subject of [SENDING.subject, FAILED.subject]) {
        const row = rowOf(subject)
        const dots = textsIn(row).filter(({ text }) => text.includes('·'))
        expect(dots.length, subject).toBeGreaterThanOrEqual(3)
        for (const { text, parent } of dots) {
          // Since the fix before the switch-on (F1) the dot is the first thing in the piece of words after it, in a span of
          // its own, and the piece does not break.
          const piece = parent.parentElement!
          expect(text, `${subject}: "${text}"`).toBe('·')
          expect(piece.firstChild, `${subject}: "${piece.textContent}"`).toBe(parent)
          expect(piece.textContent!.startsWith('· '), `${subject}: "${piece.textContent}"`).toBe(true)
          expect(piece.getAttribute('class')?.split(/\s+/), `${subject}: "${piece.textContent}"`).toContain('whitespace-nowrap')
          expect(piece.textContent!.trim().length, `${subject}: "${piece.textContent}"`).toBeGreaterThan(2)
        }
      }
      // The words read as before: the time line whole, and the counts with their separators.
      const line = (words: string) => (_: string, el: Element | null) => el?.tagName === 'P' && el.textContent === words
      expect(screen.getAllByText(line('Tue, Nov 3, 2026 · 9:00 AM · 9 recipients'))).toHaveLength(2)
      expect(within(rowOf(FAILED.subject)).getByText(line('7 sent · 2 failed · 100%'))).toBeTruthy()
      expect(within(rowOf(FAILED.subject)).getByText(piece('· 2 failed')).closest('.text-bad')).toBeTruthy()
      expect(within(rowOf(FAILED.subject)).getByText(piece('· 9 recipients'))).toBeTruthy()
    })

    it('P1: leaves the history\'s own rows on the Specific people tab as they were with the switch on', async () => {
      draw(<AdminEmailPage embedded />)
      await screen.findByText('153 addresses will get it.')
      fireEvent.click(screen.getByRole('tab', { name: 'Specific people' }))
      const row = rowOf(await screen.findByText('Sample group message').then((el) => el.textContent!))
      expect(within(row).getByText('2 recipients').getAttribute('class')).toBe('whitespace-nowrap')
      expect(within(row).queryByText(/^· /)).toBeNull()
    })

    it('P2: reads "Waiting" with the clock mark in the waiting newsletter\'s row, and its line as two sentences with one colon, the server\'s words unchanged, beside Send too', async () => {
      api.getNewsletter.mockResolvedValue(newsletter({ sendsThrough: 'ses', recent: [SENDING, SENT], waits: WAITS }))
      draw(<AdminEmailPage embedded />)
      await screen.findByText(SENDING.subject)
      const row = rowOf(SENDING.subject)
      const status = within(row).getByText('Waiting')
      expect(status.querySelector('svg')?.getAttribute('class')).toMatch(/lucide-clock/)
      expect(row.textContent).not.toContain('Sending')
      const words = `“${SENDING.subject}” is waiting. ${WAITS}`
      expect(words.split(':')).toHaveLength(2)
      expect(within(row).getByText(words).getAttribute('role')).toBe('status')
      const send = screen.getByRole('button', { name: WORDS.send })
      expect(within(send.parentElement!).getByText(words)).toBeTruthy()
      expect(document.body.textContent).not.toContain('is waiting:')
    })

    it('P2: keeps "Sending…" for a newsletter that waits for nothing, and for the history\'s own rows on the Specific people tab', async () => {
      api.getNewsletter.mockResolvedValue(newsletter({ sendsThrough: 'ses', recent: [SENDING, SENT] }))
      api.getCampaigns.mockResolvedValue([{ ...CAMPAIGNS[0], id: 'campaign-sending', subject: 'Sample group message two', status: 'sending', completed_at: null }, ...CAMPAIGNS])
      draw(<AdminEmailPage embedded />)
      await screen.findByText(SENDING.subject)
      expect(within(rowOf(SENDING.subject)).getByText('Sending…')).toBeTruthy()
      expect(document.body.textContent).not.toContain('Waiting')
      cleanup()
      api.getNewsletter.mockResolvedValue(newsletter({ recent: [SENDING], waits: WAITS }))
      draw(<AdminEmailPage embedded />)
      await screen.findByText(SENDING.subject)
      fireEvent.click(screen.getByRole('tab', { name: 'Specific people' }))
      expect(within(rowOf(await screen.findByText('Sample group message two').then((el) => el.textContent!))).getByText('Sending…')).toBeTruthy()
    })

    it('P4: writes the test note with no dash on the newsletter tab, and the same words on Specific people, which draws it from the same line', async () => {
      draw(<AdminEmailPage embedded />)
      await screen.findByText('153 addresses will get it.')
      expect(holders(NOTE_NOW)).toHaveLength(1)
      expect(holders(NOTE_NOW)[0].textContent).toBe(NOTE_NOW)
      expect(document.body.textContent).not.toMatch(/[\u2013\u2014]/)
      fireEvent.click(screen.getByRole('tab', { name: 'Specific people' }))
      expect(holders(NOTE_NOW)).toHaveLength(1)
      expect(document.body.textContent).not.toContain(NOTE_TODAY)
    })

    it('P5: makes the admin\'s test address box on the newsletter tab 44px tall on a phone, as the Send test button beside it is', async () => {
      draw(<AdminEmailPage embedded />)
      await screen.findByText('153 addresses will get it.')
      const css = (await builder())(['max-sm:min-h-11'])
      expect(setBy(css, 'max-sm:min-h-11', 'min-height')).toEqual({ px: 44, media: 'width < 40rem' })
      const box = screen.getByPlaceholderText('you@example.com')
      expect(box.getAttribute('class')?.split(/\s+/)).toContain('max-sm:min-h-11')
      expect(screen.getByRole('button', { name: 'Send test' }).getAttribute('class')?.split(/\s+/)).toContain('max-sm:min-h-11')
      // Specific people's box keeps today's height.
      fireEvent.click(screen.getByRole('tab', { name: 'Specific people' }))
      expect(screen.getByPlaceholderText('you@example.com').getAttribute('class')?.split(/\s+/)).not.toContain('max-sm:min-h-11')
    })

    it('P6: heads the media manager\'s recent sends "Recent newsletters" in the page\'s heading style for a part of a card, with "No newsletter sent yet." while there are none', async () => {
      const who = { role: 'member', member: { id: 'member-sample-mm', email: 'player.one@example.org' }, user: { id: 'member-sample-mm', email: 'player.one@example.org' } }
      const mediaManager = () => render(
        <MemoryRouter>
          <AuthContext.Provider value={who as unknown as AuthContextValue}><AdminEmailPage embedded mediaManager={{ secondFactor: true }} /></AuthContext.Provider>
        </MemoryRouter>,
      )
      api.getNewsletter.mockResolvedValue(newsletter({ recent: [] }))
      mediaManager()
      const heading = await screen.findByRole('heading', { level: 3, name: 'Recent newsletters' })
      expect(heading.getAttribute('class')).toBe('mb-3 text-base font-semibold text-ink')
      const part = heading.closest('section')!
      expect(part.getAttribute('aria-labelledby')).toBe(heading.id)
      expect(within(part).getByText('No newsletter sent yet.')).toBeTruthy()
      expect(document.body.textContent).not.toContain('No campaigns sent yet.')
      expect(screen.queryByRole('heading', { name: 'Send history' })).toBeNull()
      cleanup()
      api.getNewsletter.mockResolvedValue(newsletter({ recent: [SENT] }))
      mediaManager()
      const headed = await screen.findByRole('heading', { level: 3, name: 'Recent newsletters' })
      expect(headed.closest('section')!.contains(await screen.findByText(SENT.subject))).toBe(true)
    })

    it('P6: keeps the admin\'s "Send history" heading, with "No newsletter sent yet." on the newsletter tab and today\'s words on Specific people', async () => {
      api.getNewsletter.mockResolvedValue(newsletter({ recent: [] }))
      api.getCampaigns.mockResolvedValue([])
      draw(<AdminEmailPage embedded />)
      await screen.findByText('153 addresses will get it.')
      const history = screen.getByRole('heading', { level: 2, name: 'Send history' }).parentElement!
      expect(await within(history).findByText('No newsletter sent yet.')).toBeTruthy()
      expect(screen.queryByRole('heading', { name: 'Recent newsletters' })).toBeNull()
      fireEvent.click(screen.getByRole('tab', { name: 'Specific people' }))
      expect(await within(history).findByText('No campaigns sent yet.')).toBeTruthy()
    })
  })

  describe('with mailLists off, beside today\'s page as stored (test/unit/fixtures/admin-email-today.tsx)', () => {
    /** The history's row and the test note, as each page draws them. */
    async function parts(Page: typeof AdminEmailPage) {
      const { container } = draw(<Page embedded />)
      await screen.findByText('Sample group message')
      const row = rowOf('Sample group message').outerHTML
      const note = holders('Test emails are marked [TEST]')[0].outerHTML
      const box = screen.getByPlaceholderText('you@example.com').outerHTML
      // Today's page opens on Groups of members; this one, with no member groups (decision 107), on Specific people.
      fireEvent.click(screen.getByRole('tab', { name: 'Specific people' }))
      const text = (container.textContent ?? '').replace('Groups of members', '').replace(TODAY_SUBTITLE, PEOPLE_SUBTITLE)
      cleanup()
      return { row, note, box, text }
    }

    it('keeps the history\'s row, the test note and the test address box byte for byte (P1, P2, P4, P5), with no newsletter word of P2 or P6', async () => {
      api.getCampaigns.mockResolvedValue([{ ...CAMPAIGNS[0], failed_count: 1 }, { ...CAMPAIGNS[0], id: 'campaign-sending', subject: 'Sample group message two', status: 'sending', completed_at: null }])
      const today = await parts(AdminEmailPageToday)
      const now = await parts(AdminEmailPage)
      expect(now).toEqual(today)
      expect(now.note).toContain(NOTE_TODAY)
      for (const words of ['Waiting', 'is waiting', 'Recent newsletters', 'No newsletter sent yet.', NOTE_NOW]) expect(now.text, words).not.toContain(words)
    })

    it('keeps the empty history\'s words as today\'s', async () => {
      api.getCampaigns.mockResolvedValue([])
      const drawn = async (Page: typeof AdminEmailPage) => {
        const { container } = draw(<Page embedded />)
        await screen.findByText('No campaigns sent yet.')
        fireEvent.click(screen.getByRole('tab', { name: 'Specific people' }))
        const html = normalised(container.innerHTML)
        cleanup()
        return html
      }
      expect(withoutStopLine(await drawn(AdminEmailPage))).toBe(peopleOnly(await drawn(AdminEmailPageToday)))
    })
  })
})

describe('Group email before the switch-on: the newsletter tab\'s last rough spots (F1, F2 and F4)', () => {
  const FAILED: Send = { ...SENT, id: 'campaign-newsletter-0', subject: 'Sample newsletter zero', sentCount: 7, failedCount: 2 }
  const rowOf = (subject: string) => screen.getByText(subject).closest('.rounded-xl') as HTMLElement
  /** The two lines of a large row a person reads, the time and count line and the counts line. */
  const linesOf = (row: HTMLElement) => [...row.querySelectorAll('p')].filter((p) => (p.textContent ?? '').includes('·'))
  /** The words of each piece of a line, without its separator. */
  const piecesOf = (line: Element) => [...line.firstElementChild!.children].map((piece) =>
    [...piece.childNodes].filter((n) => !(n instanceof Element && n.getAttribute('aria-hidden') === 'true')).map((n) => n.textContent).join('').trim())
  const classes = (el: Element | null | undefined) => (el?.getAttribute('class') ?? '').split(/\s+/)

  describe('with mailLists on', () => {
    beforeEach(() => {
      flags.mailLists = true
    })

    it('F1: draws both lines of a large row as whole pieces in a wrapping row, each separator in the gap before its piece, clipped where a piece starts a line, and hidden from a screen reader', async () => {
      api.getNewsletter.mockResolvedValue(newsletter({ recent: [SENDING, FAILED] }))
      draw(<AdminEmailPage embedded />)
      await screen.findByText(FAILED.subject)
      // The gap, the separator's width and how far the row starts left of the line are one length, as Tailwind compiles them.
      const css = (await builder())(['ml-2.5', '-ml-2.5', 'w-2.5'])
      expect(setBy(css, 'ml-2.5', 'margin-left')).toEqual({ px: 10, media: null })
      expect(setBy(css, '-ml-2.5', 'margin-left')).toEqual({ px: -10, media: null })
      expect(setBy(css, 'w-2.5', 'width')).toEqual({ px: 10, media: null })
      for (const subject of [SENDING.subject, FAILED.subject]) {
        const lines = linesOf(rowOf(subject))
        expect(lines, subject).toHaveLength(2)
        for (const line of lines) {
          // The line clips what falls before its left edge; inside it, one wrapping row starting one gap to its left.
          expect(classes(line), line.textContent!).toContain('overflow-hidden')
          expect(line.children).toHaveLength(1)
          const row = line.firstElementChild!
          expect(row.getAttribute('class')).toBe('-ml-2.5 flex flex-wrap')
          const pieces = [...row.children]
          pieces.forEach((part, i) => {
            expect(classes(part), part.textContent!).toEqual(expect.arrayContaining(['ml-2.5', 'whitespace-nowrap']))
            const marks = part.querySelectorAll('[aria-hidden="true"]')
            if (i === 0) {
              expect(marks, part.textContent!).toHaveLength(0)
              expect(part.textContent).not.toContain('·')
              return
            }
            // Each piece after the first carries its separator before it, drawn in the gap to its left and never read.
            expect(classes(part)).toContain('relative')
            expect(marks).toHaveLength(1)
            expect(part.firstElementChild).toBe(marks[0])
            expect(marks[0].textContent).toBe('·')
            expect(marks[0].getAttribute('class')).toBe('absolute right-full w-2.5 text-center')
          })
          // No dot sits anywhere but in a hidden separator.
          const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT)
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (node.textContent!.includes('·')) expect(node.parentElement!.getAttribute('aria-hidden')).toBe('true')
          }
        }
      }
      // The words and their order as they were, each piece whole, and the lines read as before.
      const [time, counts] = linesOf(rowOf(FAILED.subject))
      expect(piecesOf(time)).toEqual(['Tue, Nov 3, 2026', '9:00 AM', '9 recipients'])
      expect(piecesOf(counts)).toEqual(['7 sent', '2 failed', '100%'])
      expect(time.textContent).toBe('Tue, Nov 3, 2026 · 9:00 AM · 9 recipients')
      expect(counts.textContent).toBe('7 sent · 2 failed · 100%')
      expect(classes(within(rowOf(FAILED.subject)).getByText(piece('· 2 failed')))).toContain('text-bad')
      expect(piecesOf(linesOf(rowOf(SENDING.subject))[1])).toEqual(['3 sent', '33%'])
    })

    it('F1: draws the rows under the media manager\'s form the same way', async () => {
      const who = { role: 'member', member: { id: 'member-sample-mm', email: 'player.one@example.org' }, user: { id: 'member-sample-mm', email: 'player.one@example.org' } }
      render(
        <MemoryRouter>
          <AuthContext.Provider value={who as unknown as AuthContextValue}><AdminEmailPage embedded mediaManager={{ secondFactor: true }} /></AuthContext.Provider>
        </MemoryRouter>,
      )
      await screen.findByText(SENT.subject)
      const [time, counts] = linesOf(rowOf(SENT.subject))
      for (const line of [time, counts]) {
        expect(classes(line)).toContain('overflow-hidden')
        expect(line.firstElementChild!.getAttribute('class')).toBe('-ml-2.5 flex flex-wrap')
      }
      expect(piecesOf(time)).toEqual(['Tue, Nov 3, 2026', '9:00 AM', '9 recipients'])
    })

    it('F1: leaves the Specific people rows as they were with the switch on, with no piece and no hidden separator', async () => {
      draw(<AdminEmailPage embedded />)
      await screen.findByText('153 addresses will get it.')
      fireEvent.click(screen.getByRole('tab', { name: 'Specific people' }))
      const row = rowOf(await screen.findByText('Sample group message').then((el) => el.textContent!))
      expect(row.querySelectorAll('p [aria-hidden="true"]')).toHaveLength(0)
      expect(row.querySelectorAll('p.overflow-hidden, p .flex-wrap')).toHaveLength(0)
      expect(row.querySelectorAll('p')[1].outerHTML).toBe('<p class="mt-0.5 text-xs text-muted-foreground">Mon, Nov 2, 2026 · 9:00 AM · <span class="whitespace-nowrap">2 recipients</span></p>')
    })

    it('F2: makes the subject box, each toolbar button of the editor and the Amazon SES tick\'s row 44px tall on a phone, on the newsletter tab alone', async () => {
      draw(<AdminEmailPage embedded />)
      await screen.findByText('153 addresses will get it.')
      const css = (await builder())(['max-sm:min-h-11'])
      expect(setBy(css, 'max-sm:min-h-11', 'min-height')).toEqual({ px: 44, media: 'width < 40rem' })
      const subject = () => screen.getByPlaceholderText('e.g. Fall tournament registration is open')
      expect(classes(subject())).toContain('max-sm:min-h-11')
      // The editor takes the size through its one choice, which only this tab passes.
      expect(screen.getByLabelText('Message').getAttribute('data-tall-on-phone')).toBe('true')
      const tick = screen.getByRole('checkbox', { name: WORDS.sesBox }).closest('label')
      expect(classes(tick)).toContain('max-sm:min-h-11')
      fireEvent.click(screen.getByRole('tab', { name: 'Specific people' }))
      expect(classes(subject())).not.toContain('max-sm:min-h-11')
      expect(subject().getAttribute('class')).toContain(' mt-1')
      expect(screen.getByLabelText('Message').hasAttribute('data-tall-on-phone')).toBe(false)
    })

    it('F4: draws the opened "Who gets it" as plain words under the opener, with no border and no fill, 14px in the page\'s ink, the space above them the test note has, the words unchanged', async () => {
      draw(<AdminEmailPage embedded />)
      await screen.findByText('153 addresses will get it.')
      fireEvent.click(screen.getByRole('button', { name: 'Who gets it' }))
      const words = 'Every address on an account with an active membership, once. Left out: 3 who turned the newsletter off and 1 that no longer receive mail.'
      const who = screen.getByText(words)
      expect(who.tagName).toBe('P')
      expect(who.hidden).toBe(false)
      expect(who.getAttribute('class')).toBe('mt-0.5 text-sm text-ink')
      for (const look of [/^border/, /^rounded/, /^bg-/, /^p-/, /^text-muted/]) expect(classes(who).filter((c) => look.test(c)), String(look)).toEqual([])
      const css = (await builder())(['text-sm', 'mt-0.5', 'mt-1.5', 'space-y-1'])
      expect(setBy(css, 'text-sm', 'font-size')).toEqual({ px: 14, media: null })
      // The space above the words is 6px, the test note's under the test box. The opener sits in the group's
      // space-y-1, which puts 4px under it; it is drawn inline-flex, so that margin stays in its line and adds to
      // the words' own 2px rather than folding into it.
      const opener = screen.getByRole('button', { name: 'Who gets it' })
      expect(opener.nextElementSibling).toBe(who)
      expect(classes(opener)).toContain('inline-flex')
      expect(classes(opener.parentElement!)).toContain('space-y-1')
      expect(spaceBelowChildren(css, 'space-y-1')).toBe(4)
      expect(setBy(css, 'mt-0.5', 'margin-top')).toEqual({ px: 2, media: null })
      // The note's 6px is its own mt-1.5, under the status line that is empty and wears no margin until a test answers.
      const note = holders('Test emails are marked [TEST]')[0]
      expect(classes(note)).toContain('mt-1.5')
      const status = note.previousElementSibling!
      expect(status.getAttribute('role')).toBe('status')
      expect(status.textContent).toBe('')
      expect(classes(status).filter((c) => /^m[tby]?-/.test(c))).toEqual([])
      expect(setBy(css, 'mt-1.5', 'margin-top')).toEqual({ px: 6, media: null })
      expect(spaceBelowChildren(css, 'space-y-1')! + setBy(css, 'mt-0.5', 'margin-top')!.px).toBe(setBy(css, 'mt-1.5', 'margin-top')!.px)
      expect(opener.getAttribute('aria-controls')).toBe(who.id)
    })
  })

  describe('with mailLists off, beside today\'s page as stored (test/unit/fixtures/admin-email-today.tsx)', () => {
    it('keeps the history\'s rows, the subject box and the editor byte for byte (F1, F2), with no piece of a large row anywhere', async () => {
      api.getCampaigns.mockResolvedValue([{ ...CAMPAIGNS[0], failed_count: 1 }, CAMPAIGNS[0]])
      const parts = async (Page: typeof AdminEmailPage) => {
        const { container } = draw(<Page embedded />)
        await screen.findAllByText('Sample group message')
        const rows = screen.getAllByText('Sample group message').map((el) => el.closest('.rounded-xl')!.outerHTML)
        const subject = screen.getByPlaceholderText('e.g. Fall tournament registration is open').outerHTML
        const editor = screen.getByLabelText('Message').outerHTML
        fireEvent.click(screen.getByRole('tab', { name: 'Specific people' }))
        const html = normalised(container.innerHTML)
        cleanup()
        return { rows, subject, editor, html }
      }
      const today = await parts(AdminEmailPageToday)
      const now = await parts(AdminEmailPage)
      expect({ ...now, html: withoutStopLine(now.html) }).toEqual({ ...today, html: peopleOnly(today.html) })
      expect(now.subject).not.toContain('max-sm:min-h-11')
      expect(now.editor).not.toContain('data-tall-on-phone')
      for (const look of ['-ml-2.5', 'right-full', 'mt-0.5 text-sm text-ink']) expect(now.html, look).not.toContain(look)
    })
  })
})

describe('Specific people asks the server for members (the paging plan\'s second part)', () => {
  const box = () => screen.getByPlaceholderText(/Add a member by name/)
  /** Today's page on its people step: a subject and a message written, then Choose people. */
  async function peopleStep() {
    draw(<AdminEmailPage />)
    fireEvent.change(await screen.findByPlaceholderText('e.g. Fall tournament registration is open'), { target: { value: 'Sample group message' } })
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: '<p>Example words.</p>' } })
    fireEvent.click(screen.getByRole('button', { name: 'Choose people' }))
    await screen.findByPlaceholderText(/Add a member by name/, {}, { timeout: 3000 })
  }

  it('offers members by name, never reads the whole list, and says "No members match" only once the server has answered', async () => {
    await peopleStep()
    fireEvent.change(box(), { target: { value: 'player t' } })
    expect(screen.queryByText('No members match "player t".')).toBeNull()
    expect(await screen.findByText('Player Two', {}, { timeout: 3000 })).toBeTruthy()
    expect(screen.queryByText('Player One')).toBeNull()
    expect(api.adminFindMembers).toHaveBeenCalledWith({ q: 'player t', match: 'name-email', limit: 200, offset: 0 })
    fireEvent.change(box(), { target: { value: 'nobody here' } })
    expect(await screen.findByText('No members match "nobody here".', {}, { timeout: 3000 })).toBeTruthy()
    expect(api.adminGetMembers).not.toHaveBeenCalled()
  })

  it('says "(no account)" only for an address no member has, and adds a member typed by address as the member', async () => {
    await peopleStep()
    fireEvent.change(box(), { target: { value: 'someone@example.net' } })
    expect(await screen.findByText('(no account)', { exact: false }, { timeout: 3000 })).toBeTruthy()
    fireEvent.change(box(), { target: { value: 'PLAYER.TWO@example.org' } })
    await waitFor(() => expect(api.adminFindMembers).toHaveBeenLastCalledWith({ emails: ['player.two@example.org'], limit: 200 }), { timeout: 3000 })
    await waitFor(() => expect(screen.queryByText('(no account)', { exact: false })).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: /Add PLAYER.TWO@example.org/ }))
    expect(await screen.findByText('Player Two', {}, { timeout: 3000 })).toBeTruthy()
    expect(box()).toHaveProperty('value', '')
  })
})

