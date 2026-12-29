// functions/utils/email.ts

import { DEFAULT_FROM, DEFAULT_REPLY_TO } from '../../domain/mail/addresses'
import {
  escapeHtml,
  renderEmail,
  emailDetails,
  emailQuote,
  formatEventDate,
  ticketRef,
  p,
} from './emailLayout'
import type { MailGate } from './mail/gate'
import { classifyOnce, type OutcomeKind } from './mail/outcome'
import { deliver, type SendResult } from './mail/send'

export { escapeHtml, formatEventDate, ticketRef } from './emailLayout'


export interface EmailMessage {
  to: string
  subject: string
  html: string
  text?: string
  /**
   * Where replies go. Defaults to DEFAULT_REPLY_TO below.
   *
   * This matters more than it looks: mail is SENT from an @louisianachess.org
   * address (the mail service that sends authenticates that domain with SPF
   * and DKIM), but no mailbox at that domain exists any more. Without
   * reply_to, every reply to every email this site sends lands in a black
   * hole.
   */
  replyTo?: string
}

/**
 * The minimal environment the email transport needs. Both the Pages
 * Functions Env and the daily-emails Worker Env satisfy it structurally,
 * so this module can be shared by both without importing either Env type.
 * DB is the database the mail seam's do-not-send gate reads. The two
 * keys of Amazon SES are read by its transport.
 */
export interface EmailEnv {
  DB: D1Database
  FROM_EMAIL?: string
  REPLY_TO_EMAIL?: string
  SES_ACCESS_KEY_ID?: string
  SES_SECRET_ACCESS_KEY?: string
}

/**
 * The sender of record and the association's only working mailbox. Both
 * live with every other address in domain/mail/addresses.ts and are
 * re-exported here, so the files that read them from this one need no
 * change.
 */
export { DEFAULT_FROM, DEFAULT_REPLY_TO } from '../../domain/mail/addresses'

/** Hands one message to the mail seam, with its From and its reply-to chosen as always. */
function deliverEmail(env: EmailEnv, message: EmailMessage, gate?: MailGate): Promise<SendResult> {
  const from = env.FROM_EMAIL ?? DEFAULT_FROM
  const replyTo = message.replyTo ?? env.REPLY_TO_EMAIL ?? DEFAULT_REPLY_TO

  return deliver(env, {
    from,
    to: message.to,
    replyTo,
    subject: message.subject,
    html: message.html,
    text: message.text,
  }, gate)
}

/**
 * The words a failed send is reported with: a request that threw carries the words it threw with, and a message that
 * reached no service (the gate's refusal, a limit of the runtime, or Amazon SES's keys missing on this deployment) the
 * seam's own plain words, which name no address; a refusal by Amazon SES, Amazon's own words, which name the service,
 * its status and its code; and any other refusal, its status and its words.
 */
export function failureWords(result: Exclude<SendResult, { ok: true }>): string {
  if (result.noAnswer || result.refused || result.gateUnread || result.limitRefused || result.keyMissing) return result.error
  if (result.fromSes) return `Email send failed: ${result.error}`
  return `Email send failed (${result.status}): ${result.error}`
}

/** deliverEmail by a name that is not a template's, for ./mail/kept, which reads the seam's whole answer. */
export { deliverEmail as deliverOne }

/**
 * Send one email through the mail seam, deliver() in ./mail/send, which
 * hands it to the one service MAIL_SENDER names. THROWS on failure (no
 * answer, or a refusal), unlike the old MailChannels version which
 * silently console.warn'd. Callers that treat email as best-effort should
 * use trySendEmail instead. A loop passes the gate it read for all its
 * addresses, so the seam asks it rather than reading its own.
 */
export async function sendEmail(env: EmailEnv, message: EmailMessage, gate?: MailGate): Promise<void> {
  const result = await deliverEmail(env, message, gate)
  if (!result.ok) throw new Error(failureWords(result))
}

/**
 * Best-effort variant: returns true/false instead of throwing.
 * Use for emails that must not fail the surrounding operation
 * (registration confirmations, contact acknowledgments, cron sends).
 */
export async function trySendEmail(env: EmailEnv, message: EmailMessage, gate?: MailGate): Promise<boolean> {
  try {
    await sendEmail(env, message, gate)
    return true
  } catch (err) {
    console.warn(err instanceof Error ? err.message : String(err))
    return false
  }
}

/**
 * Sends one email and says what came of it as a loop that marks its rows needs it: sent, worth another try later, or
 * never, by classifyOnce in ./mail/outcome. Never throws. A failure is logged as trySendEmail logs it; a message the gate
 * refused is logged with its refusal's words alone, never with the address.
 */
export async function sendEmailOutcome(env: EmailEnv, message: EmailMessage, gate?: MailGate): Promise<OutcomeKind> {
  const result = await deliverEmail(env, message, gate)
  if (!result.ok) console.warn(failureWords(result))
  return classifyOnce(result)
}

/**
 * Sends one email and hands back the seam's whole answer, for a loop that paces itself and reads the answer by
 * ./mail/paced. Never throws. A failure is logged as sendEmailOutcome logs it.
 */
export async function sendEmailResult(env: EmailEnv, message: EmailMessage, gate?: MailGate): Promise<SendResult> {
  const result = await deliverEmail(env, message, gate)
  if (!result.ok) console.warn(failureWords(result))
  return result
}

// ── Email templates ──────────────────────────────────────────────
//
// Every template renders through renderEmail() in ./emailLayout, so they all
// share one look and one footer. Each returns `to: ''`; callers fill it in.
// Ticket numbers are shown as "#1042" — never the internal ticket id.


/** Where a signed-in member opens one of their tickets. */
export function memberTicketUrl(siteUrl: string, ticketId: string): string {
  return `${siteUrl}/support?ticket=${encodeURIComponent(ticketId)}`
}

function firstName(name: string | null | undefined): string {
  const first = (name ?? '').trim().split(/\s+/)[0]
  return first || 'there'
}

function hi(name: string | null | undefined): string {
  return p(`Hi ${escapeHtml(firstName(name))},`)
}

// ── Tournaments ──────────────────────────────────────────────────

export interface EmailTournament {
  name: string
  date: string
  endDate?: string | null
  location?: string | null
  venue?: string | null
  /** Absolute URL of the tournament page. */
  url: string
}

function where(t: EmailTournament): string | null {
  const parts = [t.venue, t.location].map((s) => s?.trim()).filter(Boolean)
  return parts.length ? parts.join(', ') : null
}

export interface ConfirmedEntry {
  playerName: string
  section: string
  byeRounds?: number[]
  /** Dollars paid for this entry; 0 for free sections. */
  amount?: number
}

/**
 * "You're registered" — sent once the entry is confirmed (free sections at
 * once, paid ones when Stripe reports the payment). A parent entering
 * several children gets one email listing everyone.
 */
export function registrationConfirmationEmail(data: {
  siteUrl: string
  recipientName: string
  tournament: EmailTournament
  entries: ConfirmedEntry[]
}): EmailMessage {
  const t = data.tournament
  const when = formatEventDate(t.date, t.endDate)
  const place = where(t)
  const total = data.entries.reduce((sum, e) => sum + (e.amount ?? 0), 0)
  const single = data.entries.length === 1 ? data.entries[0] : null
  const byesText = (e: ConfirmedEntry) =>
    e.byeRounds && e.byeRounds.length ? `Round${e.byeRounds.length > 1 ? 's' : ''} ${e.byeRounds.join(', ')}` : null

  const entryBlock = single
    ? emailDetails([
        ['Player', single.playerName],
        ['Section', single.section],
        ['Date', when],
        ['Where', place],
        ['Byes', byesText(single)],
        ['Paid', total > 0 ? `$${total.toFixed(2)}` : null],
      ])
    : emailDetails([
        ['Date', when],
        ['Where', place],
        ...data.entries.map((e): [string, string] => [
          e.playerName,
          [e.section, byesText(e) ? `byes: ${byesText(e)!.toLowerCase()}` : null].filter(Boolean).join(' · '),
        ]),
        ['Paid', total > 0 ? `$${total.toFixed(2)}` : null],
      ])

  const who = single ? '' : `${data.entries.length} players are`
  const intro = single
    ? `${escapeHtml(single.playerName === data.recipientName ? 'You are' : `${single.playerName} is`)} entered in <strong>${escapeHtml(t.name)}</strong>.`
    : `${who} entered in <strong>${escapeHtml(t.name)}</strong>.`

  const names = data.entries
    .map((e) => `${e.playerName} (${[e.section, byesText(e) ? `byes: ${byesText(e)!.toLowerCase()}` : null].filter(Boolean).join(', ')})`)
    .join(', ')
  return {
    to: '',
    subject: `You're registered: ${t.name}`,
    html: renderEmail({
      siteUrl: data.siteUrl,
      heading: "You're registered",
      preheader: `${t.name} · ${when}`,
      body: hi(data.recipientName) + p(intro) + entryBlock +
        p("We'll send a reminder before the event. If your plans change, just reply to this email and let us know.") +
        p(`See your entries in <a href="${escapeHtml(`${data.siteUrl}/dashboard#registrations`)}">My registrations</a>.`),
      cta: { label: 'View the tournament', url: t.url },
    }),
    text: `Hi ${firstName(data.recipientName)},\n\nYou're registered for ${t.name}.\n\nPlayers: ${names}\nDate: ${when}${place ? `\nWhere: ${place}` : ''}${total > 0 ? `\nPaid: $${total.toFixed(2)}` : ''}\n\nTournament page: ${t.url}\nMy registrations: ${data.siteUrl}/dashboard#registrations\n\nQuestions? Just reply to this email.\n— Louisiana Chess Association`,
  }
}

export function registrationOpenReminderEmail(data: {
  siteUrl: string
  memberName: string | null
  tournament: EmailTournament
}): EmailMessage {
  const t = data.tournament
  const when = formatEventDate(t.date, t.endDate)
  return {
    to: '',
    subject: `Registration is open: ${t.name}`,
    html: renderEmail({
      siteUrl: data.siteUrl,
      heading: 'Registration is open',
      preheader: `${t.name} · ${when}`,
      body: hi(data.memberName) +
        p(`You asked us to let you know: registration just opened for <strong>${escapeHtml(t.name)}</strong>.`) +
        emailDetails([['Date', when], ['Where', where(t)]]),
      cta: { label: 'Register now', url: t.url },
    }),
    text: `Hi ${firstName(data.memberName)},\n\nRegistration just opened for ${t.name} (${when}).\n\nRegister: ${t.url}\n\n— Louisiana Chess Association`,
  }
}

export function weekBeforeReminderEmail(data: {
  siteUrl: string
  memberName: string | null
  tournament: EmailTournament
}): EmailMessage {
  const t = data.tournament
  const when = formatEventDate(t.date, t.endDate)
  return {
    to: '',
    subject: `One week to go: ${t.name}`,
    html: renderEmail({
      siteUrl: data.siteUrl,
      heading: 'One week to go',
      preheader: `There's still time to enter ${t.name}.`,
      body: hi(data.memberName) +
        p(`<strong>${escapeHtml(t.name)}</strong> is a week away, and there's still time to enter.`) +
        emailDetails([['Date', when], ['Where', where(t)]]),
      cta: { label: 'Register now', url: t.url },
    }),
    text: `Hi ${firstName(data.memberName)},\n\n${t.name} is one week away (${when}). There's still time to enter: ${t.url}\n\n— Louisiana Chess Association`,
  }
}

export function attendeeReminderEmail(data: {
  siteUrl: string
  /** The player. */
  memberName: string
  /** Who is written to when it is not the player: a child's parent. */
  recipientName?: string | null
  tournament: EmailTournament
  section?: string | null
  daysUntil: number
}): EmailMessage {
  const t = data.tournament
  const when = formatEventDate(t.date, t.endDate)
  const timeLabel = data.daysUntil === 1 ? 'tomorrow' : `in ${data.daysUntil} days`
  const seeYou = data.daysUntil === 1 ? 'tomorrow' : `on ${formatEventDate(t.date).split(',').slice(0, 2).join(',')}`
  return {
    to: '',
    subject: `See you ${seeYou} at ${t.name}`,
    html: renderEmail({
      siteUrl: data.siteUrl,
      heading: `See you ${data.daysUntil === 1 ? 'tomorrow' : 'soon'}`,
      preheader: `${t.name} is ${timeLabel}.`,
      body: hi(data.recipientName || data.memberName) +
        p(`A reminder that <strong>${escapeHtml(t.name)}</strong> is ${timeLabel}.`) +
        emailDetails([['Player', data.memberName], ['Section', data.section], ['Date', when], ['Where', where(t)]]) +
        p('Check the tournament page for the round schedule and any last-minute updates. Good luck!'),
      cta: { label: 'Tournament details', url: t.url },
    }),
    text: `Hi ${firstName(data.recipientName || data.memberName)},\n\nA reminder that ${t.name} is ${timeLabel} (${when}${where(t) ? `, ${where(t)}` : ''}).\n\nPlayer: ${data.memberName}${data.section ? ` (${data.section})` : ''}\n\nDetails: ${t.url}\n\nGood luck!\n— Louisiana Chess Association`,
  }
}

/** A tournament director's message to everyone entered. */
export function tournamentAnnouncementEmail(data: {
  siteUrl: string
  tournamentName: string
  tournamentUrl: string
  subject: string
  message: string
}): EmailMessage {
  return {
    to: '',
    subject: `${data.tournamentName}: ${data.subject}`,
    html: renderEmail({
      siteUrl: data.siteUrl,
      heading: data.subject,
      preheader: `An update about ${data.tournamentName}`,
      body: p(`An update from the director of <strong>${escapeHtml(data.tournamentName)}</strong>:`) +
        emailQuote(data.message, 'Message from the director'),
      cta: { label: 'Tournament page', url: data.tournamentUrl },
      footerNote: "You're getting this because you're entered in this tournament. Questions? Just reply to this email.",
    }),
    text: `An update from the director of ${data.tournamentName}:\n\n${data.message}\n\nTournament page: ${data.tournamentUrl}\n\n— Louisiana Chess Association`,
  }
}

// ── Support tickets ──────────────────────────────────────────────
//
// Ticket numbers are for staff and board members only. Emails to the person
// who wrote in never show one; staff emails show "Ticket: 1042" in the
// details and at the END of the subject line.

/** To the person who wrote in: we have it, and who will answer. */
export function supportTicketConfirmationEmail(data: {
  siteUrl: string
  name: string
  ticketId: string
  subject: string
  body?: string
  /** e.g. "Scholastic Director" — omitted for general inquiries. */
  seatLabel?: string | null
  /** Signed-in submitters can follow the conversation on the site. */
  hasAccount: boolean
  /**
   * Whether the address this goes to is known to be the writer's own: a signed-in member's account address. Only then
   * does the email repeat the name, the subject and the message. A form anyone can fill lets its writer type any
   * address, so repeating typed words to it would let a stranger send their own text to someone else from the
   * association's address. Left out, the words are repeated, as before.
   */
  echo?: boolean
}): EmailMessage {
  if (data.echo === false) {
    const plainRouted = data.seatLabel ? `It has gone to our ${data.seatLabel}.` : 'Someone will get back to you.'
    const closing = data.hasAccount ? 'You can follow the conversation and reply on the site.' : 'To add anything, just reply to this email.'
    return {
      to: '',
      subject: 'We got your message',
      html: renderEmail({
        siteUrl: data.siteUrl,
        heading: 'Thanks, we got your message',
        preheader: 'The Louisiana Chess Association received a message sent with this address.',
        body: p('Hello,') +
          p(data.seatLabel
            ? `It has gone to our <strong>${escapeHtml(data.seatLabel)}</strong>, who will get back to you.`
            : 'Someone from the association will get back to you.') +
          p(closing) +
          p('If you did not write to us, someone typed your address into our contact form by mistake, and you can ignore this email.'),
        cta: data.hasAccount ? { label: 'View the conversation', url: memberTicketUrl(data.siteUrl, data.ticketId) } : undefined,
      }),
      text: `Hello,\n\nThanks, we got your message.\n${plainRouted}\n\n${data.hasAccount ? `Follow it here: ${memberTicketUrl(data.siteUrl, data.ticketId)}` : closing}\n\nIf you did not write to us, someone typed your address into our contact form by mistake, and you can ignore this email.\n\n— Louisiana Chess Association`,
    }
  }
  const routed = data.seatLabel
    ? `It has gone to our <strong>${escapeHtml(data.seatLabel)}</strong>, who will get back to you.`
    : 'Someone from the association will get back to you.'
  return {
    to: '',
    subject: 'We got your message',
    html: renderEmail({
      siteUrl: data.siteUrl,
      heading: 'Thanks, we got your message',
      preheader: `About: ${data.subject}`,
      body: hi(data.name) + p(routed) +
        emailDetails([['Subject', data.subject]]) +
        (data.body ? emailQuote(data.body, 'Your message') : '') +
        p(data.hasAccount
          ? 'You can follow the conversation and reply on the site.'
          : 'To add anything, just reply to this email.'),
      cta: data.hasAccount ? { label: 'View the conversation', url: memberTicketUrl(data.siteUrl, data.ticketId) } : undefined,
    }),
    text: `Hi ${firstName(data.name)},\n\nThanks, we got your message: "${data.subject}".\n${data.seatLabel ? `It has gone to our ${data.seatLabel}.` : 'Someone will get back to you.'}\n\n${data.hasAccount ? `Follow it here: ${memberTicketUrl(data.siteUrl, data.ticketId)}` : 'To add anything, just reply to this email.'}\n\n— Louisiana Chess Association`,
  }
}

/** " [Ticket: 1042]" for the end of a staff subject line. */
function subjectTag(number: number | null): string {
  return number ? ` [${ticketRef(number)}]` : ''
}

/**
 * To the association inbox whenever a ticket opens. replyTo is the
 * submitter, so hitting reply in Gmail answers them directly.
 */
export function staffTicketNotificationEmail(data: {
  siteUrl: string
  ticketId: string
  ticketNumber: number | null
  name: string
  email: string
  subject: string
  body: string
  seatLabel?: string | null
  holderName?: string | null
}): EmailMessage {
  const ref = ticketRef(data.ticketNumber)
  const forLine = data.seatLabel
    ? `${data.seatLabel}${data.holderName ? ` (${data.holderName})` : ' (seat is vacant)'}`
    : 'General inquiry'
  const url = `${data.siteUrl}/admin/support?ticket=${encodeURIComponent(data.ticketId)}`
  return {
    to: '',
    replyTo: data.email,
    subject: `${data.subject} (from ${data.name})${subjectTag(data.ticketNumber)}`,
    html: renderEmail({
      siteUrl: data.siteUrl,
      heading: 'New message',
      preheader: `${data.name}: ${data.subject}`,
      body: emailDetails([
        ['Ticket', data.ticketNumber ? String(data.ticketNumber) : null],
        ['From', `${data.name} <${data.email}>`],
        ['For', forLine],
        ['Subject', data.subject],
      ]) + emailQuote(data.body, 'Their message'),
      cta: { label: 'Reply on the site', url },
      ctaNote: 'Replying on the site keeps the answer with the ticket, where the next person in the role can find it. If you answer from your inbox instead, paste it into the ticket with "Log an email".',
      footerNote: `Replying to this email goes straight to ${escapeHtml(data.name)}.`,
    }),
    text: `New message for ${forLine}${ref ? ` (${ref})` : ''}\nFrom: ${data.name} <${data.email}>\nSubject: ${data.subject}\n\n${data.body}\n\nReply on the site: ${url}`,
  }
}

/** To a board seat's current holder, at their personal address. */
export function boardSeatNotificationEmail(data: {
  siteUrl: string
  holderName: string
  seatLabel: string
  ticketId: string
  ticketNumber: number | null
  subject: string
  body: string
  fromName: string
  fromEmail: string
}): EmailMessage {
  const ref = ticketRef(data.ticketNumber)
  const url = `${data.siteUrl}/board/inbox?ticket=${encodeURIComponent(data.ticketId)}`
  return {
    to: '',
    replyTo: data.fromEmail,
    subject: `${data.subject} (for the ${data.seatLabel})${subjectTag(data.ticketNumber)}`,
    html: renderEmail({
      siteUrl: data.siteUrl,
      heading: `A message for the ${data.seatLabel}`,
      preheader: `${data.fromName}: ${data.subject}`,
      body: hi(data.holderName) +
        p('Someone contacted you through the LCA website.') +
        emailDetails([
          ['Ticket', data.ticketNumber ? String(data.ticketNumber) : null],
          ['From', `${data.fromName} <${data.fromEmail}>`],
          ['Subject', data.subject],
        ]) + emailQuote(data.body, 'Their message'),
      cta: { label: 'Reply in your board inbox', url },
      ctaNote: `Answering there keeps the conversation with the ${escapeHtml(data.seatLabel)} role, so whoever holds it after you can see it. If you reply from your own email, paste it into the ticket afterward with "Log an email".`,
      footerNote: `Replying to this email goes straight to ${escapeHtml(data.fromName)}.`,
    }),
    text: `Hi ${firstName(data.holderName)},\n\nA message for the ${data.seatLabel}${ref ? ` (${ref})` : ''} from ${data.fromName} <${data.fromEmail}>:\n\n${data.subject}\n\n${data.body}\n\nReply in your board inbox: ${url}`,
  }
}

/** To the person who wrote in, when someone answers them. */
export function supportReplyNotificationEmail(data: {
  siteUrl: string
  name: string
  ticketId: string
  subject: string
  replyBody: string
  /** e.g. "Scholastic Director"; defaults to the association. */
  fromLabel?: string | null
  hasAccount: boolean
}): EmailMessage {
  const from = data.fromLabel ? `Our ${escapeHtml(data.fromLabel)}` : 'The Louisiana Chess Association'
  return {
    to: '',
    subject: `Re: ${data.subject}`,
    html: renderEmail({
      siteUrl: data.siteUrl,
      heading: 'You have a reply',
      preheader: data.replyBody.slice(0, 120),
      body: hi(data.name) +
        p(`${from} replied to your message <strong>“${escapeHtml(data.subject)}”</strong>.`) +
        emailQuote(data.replyBody, data.fromLabel ? `Reply from the ${data.fromLabel}` : 'Our reply'),
      cta: data.hasAccount ? { label: 'View the conversation', url: memberTicketUrl(data.siteUrl, data.ticketId) } : undefined,
      footerNote: 'To answer, just reply to this email.',
    }),
    text: `Hi ${firstName(data.name)},\n\n${data.fromLabel ? `Our ${data.fromLabel}` : 'The Louisiana Chess Association'} replied to "${data.subject}":\n\n${data.replyBody}\n\n${data.hasAccount ? `View the conversation: ${memberTicketUrl(data.siteUrl, data.ticketId)}\n\n` : ''}To answer, just reply to this email.`,
  }
}

/** To the association inbox when a member adds to their ticket on the site. */
export function memberFollowUpStaffEmail(data: {
  siteUrl: string
  ticketId: string
  ticketNumber: number | null
  name: string
  email: string
  subject: string
  body: string
}): EmailMessage {
  const ref = ticketRef(data.ticketNumber)
  const url = `${data.siteUrl}/admin/support?ticket=${encodeURIComponent(data.ticketId)}`
  return {
    to: '',
    replyTo: data.email,
    subject: `Re: ${data.subject} (from ${data.name})${subjectTag(data.ticketNumber)}`,
    html: renderEmail({
      siteUrl: data.siteUrl,
      heading: `${data.name} replied`,
      preheader: data.body.slice(0, 120),
      body: emailDetails([
        ['Ticket', data.ticketNumber ? String(data.ticketNumber) : null],
        ['From', `${data.name} <${data.email}>`],
        ['Subject', data.subject],
      ]) + emailQuote(data.body, 'Their reply'),
      cta: { label: 'Open the ticket', url },
      footerNote: `Replying to this email goes straight to ${escapeHtml(data.name)}.`,
    }),
    text: `${data.name} replied${ref ? ` (${ref})` : ''} on "${data.subject}":\n\n${data.body}\n\nOpen: ${url}`,
  }
}

/** The held email's words for each kind of letter: the newsletter's as before, and a club tournament announcement's. */
const HELD_EMAIL_WORDS = {
  newsletter: { letter: 'The newsletter', subject: 'The newsletter was not sent', footerNote: 'Sent to each person who may send the LCA newsletter.' },
  tournament: {
    letter: 'The tournament announcement',
    subject: 'The tournament announcement was not sent',
    footerNote: 'Sent to each person who may send LCA tournament email.',
  },
} as const

/**
 * To each person who may send the newsletter, when a scheduled newsletter was held and is a draft again (sending later,
 * Decision 90, choice 6): which letter, by its month; when it was due, in Central, its weekday named; why, in the
 * held reason's own one sentence; and that it is back as a draft on the Newsletter page, with the page's link. Since
 * WS16 part 3, change A, a held club tournament announcement (`kind` 'tournament') is named as one, to the same people,
 * with the same reasons and the same link; no kind is the newsletter, word for word as before.
 */
export function newsletterHeldEmail(data: {
  siteUrl: string
  month: string
  /** When it was due, in words, as sendAtWords gives it: "Monday, January 4, 2027 at 9:00 AM". */
  due: string
  /** The held reason, one sentence. */
  reason: string
  /** The kind of letter held: the newsletter when left out. */
  kind?: 'newsletter' | 'tournament'
}): EmailMessage {
  const url = `${data.siteUrl}/admin/newsletter`
  const words = HELD_EMAIL_WORDS[data.kind ?? 'newsletter']
  const which = data.month.trim() === '' ? words.letter : `${words.letter} for ${data.month}`
  const back = 'It is back as a draft on the Newsletter page, where it can be changed and scheduled again.'
  return {
    to: '',
    subject: words.subject,
    html: renderEmail({
      siteUrl: data.siteUrl,
      heading: words.subject,
      preheader: data.reason,
      body: p(`${escapeHtml(which)} was due on ${escapeHtml(data.due)}.`) + p(escapeHtml(data.reason)) + p(back),
      cta: { label: 'Open the Newsletter page', url },
      footerNote: words.footerNote,
    }),
    text: `${which} was due on ${data.due}.\n\n${data.reason}\n\n${back}\n\nOpen the Newsletter page: ${url}`,
  }
}

/**
 * When the five-minute worker held a letter to chosen people rather than send it (Group email, migration 0090), as
 * newsletterHeldEmail tells of a held newsletter: which letter, by its subject; when it was due, in Central with its
 * weekday, as sendAtWords writes it; why, in the held reason's own one sentence; and that nothing was sent and it will
 * not go by itself, with Group email's link. To the person who gave it its time (`to` 'scheduler', the default), and,
 * when the hold is about who may send, to each LCA admin and the president (`to` 'mailer'). Never names the people it
 * was to go to.
 */
export function groupEmailHeldEmail(data: { siteUrl: string; subject: string; due: string; reason: string; to?: 'scheduler' | 'mailer' }): EmailMessage {
  const url = `${data.siteUrl}/admin/email`
  const own = (data.to ?? 'scheduler') === 'scheduler'
  const heading = own ? 'Your scheduled email was not sent' : 'A scheduled group email was not sent'
  const which = `${own ? 'Your' : 'The'} email "${data.subject}" was due on ${data.due}.`
  const after = 'Nobody got it, and it will not go by itself. Write it again in Group email to send it.'
  return {
    to: '',
    subject: heading,
    html: renderEmail({
      siteUrl: data.siteUrl,
      heading,
      preheader: data.reason,
      body: p(escapeHtml(which)) + p(escapeHtml(data.reason)) + p(after),
      cta: { label: 'Open Group email', url },
      footerNote: own ? 'Sent to the person who scheduled this email.' : 'Sent to each LCA admin and the president.',
    }),
    text: `${which}\n\n${data.reason}\n\n${after}\n\nOpen Group email: ${url}`,
  }
}

/**
 * To the representative who asked LCA to announce an event (WS16 part 3, change F, decision 96 (5)), once, when the
 * announcement's send has closed having reached anyone: that it was sent, the event's name, how many it reached and
 * when it was marked for sending (`when`, in Central with its weekday, as sendAtWords writes it), and the event's page.
 * No postal address (decision 96 (1)).
 */
export function announcementSentEmail(data: { siteUrl: string; eventName: string; eventUrl: string; count: number; when: string }): EmailMessage {
  const sent = `Sent to ${data.count.toLocaleString('en-US')} ${data.count === 1 ? 'person' : 'people'} on ${data.when}.`
  const about = `LCA sent the announcement you asked for: ${data.eventName}.`
  return {
    to: '',
    subject: 'Your announcement was sent',
    html: renderEmail({
      siteUrl: data.siteUrl,
      heading: 'Your announcement was sent.',
      preheader: sent,
      body: p(escapeHtml(about)) + p(sent),
      cta: { label: "Open the event's page", url: data.eventUrl },
      footerNote: 'Sent to the person who asked LCA to announce this event.',
    }),
    text: `${about}\n\n${sent}\n\n${data.eventUrl}`,
  }
}
