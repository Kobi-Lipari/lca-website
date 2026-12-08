// src/areas/admin/mail/mailTabs.ts
//
// The Email page's rules that need no screen (decisions 109 and 110, ws16-mail-page-plan-v2.md, option A): its three
// tabs and the address each lives at, which cards the Write tab offers whom, and which sends the Sent tab shows whom.
// Pure: the page and its tests read it.
//
// Who sends what:
// - LCA admins and the President seat's holder send the newsletter, a tournament advertisement and a letter to chosen
//   people, to members picked by name and to typed addresses, and see every send.
// - The Media manager seat's holder sends the newsletter and a tournament advertisement, and, since decision 110, a
//   letter to chosen people, to members picked by name only (chosenPeopleRule below). Sent shows the seat whatever the
//   server answers: the newsletter's and the advertisements' sends and the seat's own letters to chosen people.

import { FEATURES } from '@/lib/features'

/**
 * Whether the letter pickers find members through the server's names-only search (GET /api/admin/mail/people-search,
 * PeoplePicker.tsx): only while the one Email page is on. With it off, Group email keeps its own picker, in its page
 * (src/pages/AdminEmailPage.tsx), exactly as it ships. The one place this is decided.
 */
export function peopleSearchOn(): boolean {
  return FEATURES.mailOnePage
}

/** The Email page's own address. */
export const MAIL_PAGE_PATH = '/admin/mail'

/** Where Write's newsletter and advertisement cards open the Newsletter page, under the Email page. */
export const WRITE_NEWSLETTER_PATH = '/admin/mail/newsletter'

/** The letter to chosen people, on the Write tab itself, kept in the address. */
export const WRITE_PEOPLE_PATH = `${MAIL_PAGE_PATH}?tab=write&kind=people`

/** The kinds of letter the Write tab draws itself, by ?kind=. Only the letter to chosen people so far. */
export type WriteKind = 'people'

/** The letter ?kind= asks the Write tab for, or null for the cards. */
export function writeKindAsked(value: string | null): WriteKind | null {
  return value === 'people' ? 'people' : null
}

export const MAIL_TABS = ['write', 'requests', 'sent'] as const
export type MailTab = (typeof MAIL_TABS)[number]

/** Each tab's name, as the tab row shows it. */
export const TAB_WORDS: Record<MailTab, string> = {
  write: 'Write',
  requests: 'Requests',
  sent: 'Sent',
}

/** The tab ?tab= asks for: Write when it names none, or one the page does not have. */
export function tabAsked(value: string | null): MailTab {
  return MAIL_TABS.find((tab) => tab === value) ?? 'write'
}

/** The address of a tab: Write is the page's own address, with no ?tab=. */
export function tabPath(tab: MailTab): string {
  return tab === 'write' ? MAIL_PAGE_PATH : `${MAIL_PAGE_PATH}?tab=${tab}`
}

/** Who the person is on this page: one who sends every kind of email, or the Media manager seat's holder. */
export type MailSender = 'everything' | 'newsletterOnly'

/** A card on the Write tab: what it sends, one plain line, and where Start goes. */
export interface WriteCard {
  id: 'newsletter' | 'tournament' | 'people'
  title: string
  line: string
  to: string
}

const CARDS: Record<WriteCard['id'], WriteCard> = {
  newsletter: {
    id: 'newsletter',
    title: 'The newsletter',
    line: 'The LCA newsletter, to everyone on the LCA newsletter list.',
    to: WRITE_NEWSLETTER_PATH,
  },
  tournament: {
    id: 'tournament',
    title: 'A tournament advertisement',
    line: 'A club tournament, to everyone on the LCA tournament email list.',
    to: `${WRITE_NEWSLETTER_PATH}?kind=tournament`,
  },
  people: {
    id: 'people',
    title: 'A letter to chosen people',
    line: 'A note to members you pick by name, or to email addresses you type.',
    to: WRITE_PEOPLE_PATH,
  },
}

/** What a sender may do with a letter to chosen people: write one at all, and add typed addresses to it. */
export interface ChosenPeopleRule {
  write: boolean
  typedAddresses: boolean
}

/**
 * Who may write a letter to chosen people, and who may add typed addresses to it, as one rule (decision 110, choice 4).
 * LCA admins and the President seat's holder may do both. The Media manager seat's holder may write one to members
 * picked by name, and never sees the typed addresses field. The server holds the same rule: requireListMailer guards
 * POST /api/admin/campaigns and campaigns/test, typed addresses are refused from the seat in words, and the seat sees,
 * changes and stops only its own letters (S2 in ws16-mail-page-plan-v2.md, section 8).
 */
export function chosenPeopleRule(sender: MailSender): ChosenPeopleRule {
  return { write: true, typedAddresses: sender === 'everything' }
}

/**
 * The cards the Write tab offers: the newsletter for every sender; the tournament advertisement only while
 * tournament announcements are on; the letter to chosen people for whoever chosenPeopleRule lets write one.
 */
export function writeCards(sender: MailSender, tournaments: boolean): WriteCard[] {
  return [
    CARDS.newsletter,
    ...(tournaments ? [CARDS.tournament] : []),
    ...(chosenPeopleRule(sender).write ? [CARDS.people] : []),
  ]
}

/** Where a row of Sent stands: a send's three states, and a letter to chosen people waiting for its time or held. */
export type SentStatus = 'sending' | 'completed' | 'failed' | 'scheduled' | 'held'

/** One send as the Sent tab lists it, whichever call it came from. */
export interface SentRow {
  /** A send, or a letter to chosen people given a time that has not gone, whose id is the one its schedule takes. */
  kind: 'campaign' | 'schedule'
  id: string
  subject: string
  total: number
  sent: number
  failed: number
  /** 'scheduled' and 'held' for a letter to chosen people given a time that has not gone (migration 0090). */
  status: SentStatus
  createdAt: string
  /** The kind of letter Stop stops, or null for a send Stop does not reach (a letter to chosen people). */
  stops: 'newsletter' | 'tournament' | null
  /** The time a letter to chosen people is or was to go, in UTC as the table keeps it; null for a send made at once. */
  sendAt: string | null
  /** Why a letter given a time was not sent, in the server's words; null otherwise. */
  heldReason: string | null
}

/** A newsletter or advertisement send, as GET /api/admin/mail/newsletter lists it. */
export interface ListSend {
  id: string
  subject: string
  totalRecipients: number
  sentCount: number
  failedCount: number
  status: 'sending' | 'completed' | 'failed'
  createdAt: string
}

/** A send, or a letter given a time, as GET /api/admin/campaigns lists it (campaignSummarySchema). */
export interface CampaignSend {
  kind?: 'campaign' | 'schedule'
  id: string
  subject: string
  total_recipients: number
  sent_count: number
  failed_count: number
  status: SentStatus
  created_at: string
  send_at?: string | null
  held_reason?: string | null
}

function fromList(send: ListSend, kind: 'newsletter' | 'tournament'): SentRow {
  return {
    id: send.id,
    subject: send.subject,
    total: send.totalRecipients,
    sent: send.sentCount,
    failed: send.failedCount,
    status: send.status,
    createdAt: send.createdAt,
    stops: kind,
    kind: 'campaign',
    sendAt: null,
    heldReason: null,
  }
}

/**
 * The Sent tab's rows, newest first. Whoever the server answers GET /api/admin/campaigns sees what it answers
 * (`campaigns`): every send and every letter waiting or held for one who sends everything; for the Media manager seat's
 * holder, once the server filters it for them (decision 110), the newsletter's and the advertisements' sends and their
 * own letters to chosen people. With no answer (`campaigns` null, as for the seat while the server still refuses it
 * the call), the newsletter's and the advertisements' sends from their lists (`newsletter`, `tournament`). A send that
 * is in a list as well is marked with the kind Stop stops, so Stop shows on a newsletter or an advertisement that is
 * sending, and never on a letter to chosen people.
 */
export function sentRows(
  lists: { newsletter: ListSend[]; tournament: ListSend[] },
  campaigns: CampaignSend[] | null,
): SentRow[] {
  const kinds = new Map<string, 'newsletter' | 'tournament'>()
  for (const send of lists.newsletter) kinds.set(send.id, 'newsletter')
  for (const send of lists.tournament) kinds.set(send.id, 'tournament')
  const rows: SentRow[] = campaigns
    ? campaigns.map((c) => {
        const kind = c.kind ?? 'campaign'
        return {
          kind,
          id: c.id,
          subject: c.subject,
          total: c.total_recipients,
          sent: c.sent_count,
          failed: c.failed_count,
          status: c.status,
          createdAt: c.created_at,
          stops: kind === 'campaign' ? (kinds.get(c.id) ?? null) : null,
          sendAt: c.send_at ?? null,
          heldReason: c.held_reason ?? null,
        }
      })
    : [...lists.newsletter.map((s) => fromList(s, 'newsletter')), ...lists.tournament.map((s) => fromList(s, 'tournament'))]
  return rows.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))
}

/** How many club requests wait for a sender: those asked and not yet being written, as Your tools on My LCA counts them. */
export function waitingCount(requests: ReadonlyArray<{ status: string }>): number {
  return requests.filter((request) => request.status === 'asked').length
}
