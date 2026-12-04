// src/areas/admin/mail/mailTabs.ts
//
// The Email page's rules that need no screen (decisions 109 and 110, ws16-mail-page-plan-v2.md, option A): its three
// tabs and the address each lives at, which cards the Write tab offers whom, and which sends the Sent tab shows whom.
// Pure: the page and its tests read it.
//
// Who sends what, as the server already has it:
// - LCA admins and the President seat's holder send the newsletter, a tournament advertisement and a letter to chosen
//   people, and see every send.
// - The Media manager seat's holder sends the newsletter and a tournament advertisement, and sees those sends only.

/** The Email page's own address. */
export const MAIL_PAGE_PATH = '/admin/mail'

/** Where Write's cards open today's tools, while the one letter page is still to come. */
export const WRITE_NEWSLETTER_PATH = '/admin/mail/newsletter'
export const WRITE_PEOPLE_PATH = '/admin/mail/people'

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

/**
 * The cards the Write tab offers: the newsletter for every sender; the tournament advertisement only while
 * tournament announcements are on; the letter to chosen people only for LCA admins and the President seat's holder.
 */
export function writeCards(sender: MailSender, tournaments: boolean): WriteCard[] {
  return [
    CARDS.newsletter,
    ...(tournaments ? [CARDS.tournament] : []),
    ...(sender === 'everything' ? [CARDS.people] : []),
  ]
}

/** One send as the Sent tab lists it, whichever call it came from. */
export interface SentRow {
  id: string
  subject: string
  total: number
  sent: number
  failed: number
  status: 'sending' | 'completed' | 'failed'
  createdAt: string
  /** The kind of letter Stop stops, or null for a send Stop does not reach (a letter to chosen people). */
  stops: 'newsletter' | 'tournament' | null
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

/** A send as GET /api/admin/campaigns lists it. */
export interface CampaignSend {
  id: string
  subject: string
  total_recipients: number
  sent_count: number
  failed_count: number
  status: 'sending' | 'completed' | 'failed'
  created_at: string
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
  }
}

/**
 * The Sent tab's rows, newest first. One who sends everything sees every send (`campaigns`); the Media manager seat's
 * holder sees the newsletter's and the advertisements' alone, from their lists (`newsletter`, `tournament`), and is
 * never handed `campaigns`. A send that is in a list as well is marked with the kind Stop stops, so Stop shows on a
 * newsletter or an advertisement that is sending, and never on a letter to chosen people.
 */
export function sentRows(
  sender: MailSender,
  lists: { newsletter: ListSend[]; tournament: ListSend[] },
  campaigns: CampaignSend[] | null,
): SentRow[] {
  const kinds = new Map<string, 'newsletter' | 'tournament'>()
  for (const send of lists.newsletter) kinds.set(send.id, 'newsletter')
  for (const send of lists.tournament) kinds.set(send.id, 'tournament')
  const rows: SentRow[] = sender === 'everything' && campaigns
    ? campaigns.map((c) => ({
        id: c.id,
        subject: c.subject,
        total: c.total_recipients,
        sent: c.sent_count,
        failed: c.failed_count,
        status: c.status,
        createdAt: c.created_at,
        stops: kinds.get(c.id) ?? null,
      }))
    : [...lists.newsletter.map((s) => fromList(s, 'newsletter')), ...lists.tournament.map((s) => fromList(s, 'tournament'))]
  return rows.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))
}

/** How many club requests wait for a sender: those asked and not yet being written, as Your tools on My LCA counts them. */
export function waitingCount(requests: ReadonlyArray<{ status: string }>): number {
  return requests.filter((request) => request.status === 'asked').length
}
