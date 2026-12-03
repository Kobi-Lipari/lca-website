// domain/mail/tournamentLayout.ts
//
// A club tournament announcement's email (WS16 part 3, change C, decision
// 96), board Newsletter-Tournament-6 with From "LCA Tournaments" and the
// words on replies of decision 79, 4.2 a. Pure, as the newsletter's look
// is: the same email for the same input, nothing read from outside its
// arguments, no import from outside domain/. It shares the newsletter's
// colours, style blocks, Outlook wrapper, escaping, strip and letter styling
// (./newsletterLayout.ts), so the two looks read as one.
//
// What it trusts: bodyHtml in the letter cleaner's own form, footerHtml as
// the footer builder makes it, and facts that passed isEventFacts
// (./eventFacts.ts), the check lookOf asks of a campaign. Every fact, the
// club's name, the subject and the preview line are escaped here.
//
// The email, in its reading order:
// - the inbox preview line, when one is given, hidden;
// - the band, navy, with the rook: "Tournament · from" and the club's name
//   (LCA's when there is none), the event's name as the email's one h1, then
//   its dates and city;
// - "At a glance": the event's facts alone, When, Where and Run by;
// - the registration box, near the top so a phone shows it soon, by the
//   facts alone: a Register button to this site's event page, or to the
//   event's own https link, each with the link written out under it; a
//   partner listing's link with no Register button; or no box. It says
//   nothing of registration being open or closed, which the facts do not
//   hold and which can change after the email goes;
// - the jump row, made from the letter's headings as the newsletter's strip
//   is, shown under the same rule;
// - the letter, styled as the newsletter's;
// - one line on replies, which reach LCA's mailbox until clubs have
//   addresses (decision 79, 4.2 a);
// - the footer: the person's own, the club's line when there is a club, and
//   the newsletter's follow line. No postal address (decision 96 (1)).

import { formatDate } from '../format/date'
import { isHttpsLink, type EventFacts } from './eventFacts'
import { NEWSLETTER_FOLLOW_LINE } from './footer'
import { letterParts, withAnchors } from './letter'
import {
  BRONZE,
  COLOR_SCHEME,
  CREAM,
  CREAM_EDGE,
  DARK_EDGE,
  DARK_FOOTER_INK,
  DARK_INK,
  DARK_LINK,
  DARK_PAGE,
  DARK_PANEL,
  FOOTER_INK,
  GOLD,
  GOLD_ON_NAVY,
  INK,
  LINK,
  NAVY,
  OUTLOOK_CLOSE,
  OUTLOOK_OPEN,
  PAGE,
  PAGE_EDGE,
  PAPER,
  PREHEADER,
  ROOT_RESET,
  SANS,
  SERIF,
  STYLE,
  WHITE,
  escape,
  strip,
  styledLetter,
} from './newsletterLayout'

/** What an announcement's email is made of. */
export interface TournamentEmail {
  /** The site's address with no trailing slash, as resolveSiteUrl gives it: the rook and the event's page are on it. */
  siteUrl: string
  /** The email's subject, its title. Plain text. */
  subject: string
  /** The inbox preview line, hidden in the email itself; nothing is written for an empty or missing one. Plain text. */
  preheader?: string
  /** The letter, in the cleaner's own form. */
  bodyHtml: string
  /** The footer listMailParts builds for the person the email goes to. */
  footerHtml: string
  /** The club the announcement is for, as the campaign holds it; none for one of LCA's own events. Plain text. */
  clubName: string | null
  /** The event's facts, as isEventFacts passes them. */
  facts: EventFacts
}

/** The fixed words of the email, in one place for the tests and the record. */
export const TOURNAMENT_WORDS = {
  bandLabel: 'Tournament · from',
  lca: 'LCA',
  glance: 'At a glance',
  when: 'When',
  where: 'Where',
  runBy: 'Run by',
  registration: 'Registration',
  registerOn: 'Register on',
  fallback: 'If the button does not show, use this link:',
  organizerSite: "Registers on the organizer's site",
  outsideMark: '↗',
  jump: 'In this email',
  questions: 'Questions? Reply to this email and it reaches LCA.',
  sentFor: 'Sent by the Louisiana Chess Association for',
} as const

/** The grey of the fallback line and the listing's host, 6 to 1 or more on the cream box. */
const MUTED = '#555c6b'
/** The button's ground in dark, from the board's phone in the dark. */
const DARK_BUTTON = '#2a3a63'

/**
 * The third style block, after the newsletter's two: the dark colours and the phone sizes of the parts this look
 * adds. Inline styles carry the light email where a mail app drops it.
 */
const TOURNAMENT_STYLE = [
  '@media (prefers-color-scheme: dark) {',
  `.tl-glance,.tl-box{background-color:${DARK_PANEL} !important;border-color:${DARK_EDGE} !important}`,
  `.tl-glance p{color:${GOLD} !important}`,
  `.tl-glance th,.tl-box h2{color:${WHITE} !important}`,
  `.tl-glance td,.tl-ask{color:${DARK_INK} !important}`,
  `.tl-reg,.tl-ask{background-color:${DARK_PAGE} !important}`,
  `.tl-btn{background-color:${DARK_BUTTON} !important}`,
  `.tl-box p{color:${DARK_FOOTER_INK} !important}`,
  `.tl-box p a{color:${DARK_LINK} !important}`,
  '}',
  '@media (max-width: 480px) {',
  '.nl-band p{font-size:16px !important}',
  '.tl-glance{padding:16px 20px !important}',
  '.tl-glance th{width:72px !important}',
  '.tl-reg{padding-left:20px !important;padding-right:20px !important}',
  '.tl-box{padding:18px 16px 16px !important}',
  '.tl-ask{padding:0 20px 20px !important}',
  '}',
].join('\n')

/** A day of the facts, "YYYY-MM-DD", as the site writes it, read with no time zone shift. */
const day = (date: string, year: boolean) => formatDate(date, { year })

/**
 * An event's dates as the site writes them: one day, "Sat, Jan 9, 2027"; more, "Sat, Jan 9 to Sun, Jan 10, 2027", with
 * both years when they differ.
 */
export function eventDates(startDate: string, endDate: string): string {
  if (startDate === endDate) return day(startDate, true)
  const sameYear = startDate.slice(0, 4) === endDate.slice(0, 4)
  return `${day(startDate, !sameYear)} to ${day(endDate, true)}`
}

/** A link's host name for words: lower case, with no leading "www.", or null for a link that does not parse. */
export function hostOf(link: string): string | null {
  try {
    const host = new URL(link).hostname.toLowerCase()
    return host === '' ? null : host.replace(/^www\./, '')
  } catch {
    return null
  }
}

/**
 * An outside link as the email writes it: parsed once, so the address followed and the host shown are the same, or
 * null when it is not https with a host (isHttpsLink, the facts' own check).
 */
function outsideLink(link: string | null): { href: string; host: string } | null {
  if (link === null || !isHttpsLink(link)) return null
  const href = new URL(link).href
  const host = hostOf(href)
  return host === null ? null : { href, host }
}

/** Who runs the event: a listing's organizer when given, else the club's name, else LCA. */
function runBy(email: TournamentEmail): string {
  if (email.facts.kind === 'listing' && email.facts.organizer !== null) return email.facts.organizer
  return email.clubName ?? TOURNAMENT_WORDS.lca
}

/** The band: the rook, then the one h1, the label in capitals by a style over the event's name, then its dates and city. */
function band(site: string, email: TournamentEmail): string {
  const { facts } = email
  const label = `${TOURNAMENT_WORDS.bandLabel} ${email.clubName ?? TOURNAMENT_WORDS.lca}`
  const when = [eventDates(facts.startDate, facts.endDate), facts.city].filter((part): part is string => part !== null).join(' · ')
  return [
    `<tr><td class="nl-band" style="padding:24px 36px 24px;background-color:${NAVY};border-bottom:3px solid ${GOLD};">`,
    '<table role="presentation" cellpadding="0" cellspacing="0"><tr>',
    `<td class="nl-rook" valign="top" style="padding-right:18px;"><img src="${site}/email-rook.png" width="52" height="52" alt="" style="display:block;border:0;"></td>`,
    `<td valign="top"><h1 style="margin:0;font-family:${SANS};font-size:36px;line-height:1.05;font-weight:700;letter-spacing:-.015em;color:${WHITE};">` +
      `<span style="display:block;margin-bottom:12px;font-size:16px;line-height:1.2;letter-spacing:.07em;text-transform:uppercase;color:${GOLD_ON_NAVY};">${escape(label)}<br></span> ${escape(facts.name)}</h1>`,
    `<p style="margin:12px 0 0;font-family:${SANS};font-size:19px;line-height:1.2;font-weight:700;color:${WHITE};">${escape(when)}</p></td>`,
    '</tr></table>',
    '</td></tr>',
  ].join('\n')
}

/** One row of "At a glance": its label, then the fact. */
const glanceRow = (label: string, value: string) =>
  `<tr><th align="left" valign="top" width="88" style="padding:3px 16px 3px 0;font-family:${SANS};font-size:14.5px;line-height:1.65;font-weight:700;color:${NAVY};">${escape(label)}</th>` +
  `<td valign="top" style="padding:3px 0;font-family:${SERIF};font-size:16px;line-height:1.65;color:${INK};">${escape(value)}</td></tr>`

/** "At a glance": When, Where (left out when there is neither venue nor city) and Run by. */
function glance(email: TournamentEmail): string {
  const { facts } = email
  const where = [facts.venue, facts.city].filter((part): part is string => part !== null).join(', ')
  const rows = [
    glanceRow(TOURNAMENT_WORDS.when, eventDates(facts.startDate, facts.endDate)),
    ...(where === '' ? [] : [glanceRow(TOURNAMENT_WORDS.where, where)]),
    glanceRow(TOURNAMENT_WORDS.runBy, runBy(email)),
  ]
  return [
    `<tr><td class="tl-glance" style="padding:24px 36px 20px;background-color:${CREAM};border-bottom:1px solid ${CREAM_EDGE};">`,
    `<p style="margin:0 0 10px;font-family:${SANS};font-size:13px;line-height:1.2;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:${BRONZE};">${escape(TOURNAMENT_WORDS.glance)}</p>`,
    `<table role="presentation" cellpadding="0" cellspacing="0">${rows.join('')}</table>`,
    '</td></tr>',
  ].join('\n')
}

/** Where the box sends a person, by the facts alone, or null for no box. */
type Registration = { button: string; href: string } | { organizer: string; href: string; host: string } | null

/** By the facts alone, from the raw site address (`site`, no trailing slash): each address is escaped once, where it is written. */
function registration(site: string, email: TournamentEmail): Registration {
  const { facts } = email
  // A listing is never treated as registering here, whatever its other fields say.
  if (facts.kind === 'listing') {
    const out = outsideLink(facts.link)
    return out === null ? null : { organizer: TOURNAMENT_WORDS.organizerSite, ...out }
  }
  if (facts.registersHere) {
    return { button: `${TOURNAMENT_WORDS.registerOn} ${hostOf(site) ?? site}`, href: `${site}/tournaments/${encodeURIComponent(facts.id)}` }
  }
  const out = outsideLink(facts.link)
  return out === null ? null : { button: `${TOURNAMENT_WORDS.registerOn} ${out.host}`, href: out.href }
}

/** The registration box, or nothing; with space under it when the jump row follows. */
function registrationBox(email: TournamentEmail, jumpFollows: boolean): string {
  const reg = registration(email.siteUrl.replace(/\/+$/, ''), email)
  if (reg === null) return ''
  const href = escape(reg.href)
  const heading = `<h2 style="margin:0 0 12px;font-family:${SANS};font-size:20px;line-height:1.25;font-weight:700;color:${NAVY};">${escape(TOURNAMENT_WORDS.registration)}</h2>`
  const inner =
    'button' in reg
      ? [
          heading,
          `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td class="tl-btn" style="background-color:${NAVY};border-bottom:3px solid ${GOLD};border-radius:7px;">` +
            `<a href="${href}" style="display:inline-block;padding:18px 28px 17px;font-family:${SANS};font-size:17px;line-height:1;font-weight:700;color:${WHITE};text-decoration:none;">${escape(reg.button)}</a></td></tr></table>`,
          `<p style="margin:14px 0 0;font-family:${SANS};font-size:12.5px;line-height:1.55;color:${MUTED};">${escape(TOURNAMENT_WORDS.fallback)} ` +
            `<a href="${href}" style="${LINK}font-weight:600;word-break:break-all;">${href}</a></p>`,
        ]
      : [
          heading,
          `<p style="margin:0;font-family:${SANS};font-size:16px;line-height:1.5;color:${MUTED};"><a href="${href}" style="${LINK}font-weight:700;">${escape(reg.organizer)} <span aria-hidden="true">${TOURNAMENT_WORDS.outsideMark}</span></a> · ${escape(reg.host)}</p>`,
        ]
  return [
    `<tr><td class="tl-reg" style="padding:24px 36px ${jumpFollows ? '24px' : '0'};background-color:${PAPER};">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td class="tl-box" style="padding:22px 26px 22px;background-color:${CREAM};border:1px solid ${CREAM_EDGE};border-radius:6px;">`,
    ...inner,
    '</td></tr></table>',
    '</td></tr>',
  ].join('\n')
}

/** The whole announcement, as its HTML. */
export function renderTournament(email: TournamentEmail): string {
  const site = escape(email.siteUrl.replace(/\/+$/, ''))
  const parts = letterParts(email.bodyHtml)
  const letter = styledLetter(withAnchors(email.bodyHtml, parts))
  const follow = NEWSLETTER_FOLLOW_LINE
  const preheader = email.preheader ? `<div style="${PREHEADER}">${escape(email.preheader)}</div>\n` : ''
  const club = email.clubName === null ? '' : `<p style="margin:12px 0 0;font-size:12px;">${escape(`${TOURNAMENT_WORDS.sentFor} ${email.clubName}.`)}</p>\n`
  const jump = strip(parts, TOURNAMENT_WORDS.jump)
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<meta name="color-scheme" content="${COLOR_SCHEME}">`,
    `<meta name="supported-color-schemes" content="${COLOR_SCHEME}">`,
    `<title>${escape(email.subject)}</title>`,
    `<style>\n${ROOT_RESET}\n</style>`,
    `<style>\n${STYLE}\n</style>`,
    `<style>\n${TOURNAMENT_STYLE}\n</style>`,
    '</head>',
    `<body class="nl-page" style="margin:0;padding:0;background-color:${PAGE};">`,
    `${preheader}<table role="presentation" class="nl-page" width="100%" cellpadding="0" cellspacing="0" style="background-color:${PAGE};">`,
    '<tr><td class="nl-outer" align="center" style="padding:32px 12px 36px;">',
    OUTLOOK_OPEN,
    `<table role="presentation" class="nl-card" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:${PAPER};border:1px solid ${PAGE_EDGE};">`,
    band(site, email),
    glance(email),
    registrationBox(email, jump !== ''),
    `${jump}<tr><td class="nl-letter" style="padding:18px 36px 14px;background-color:${PAPER};font-family:${SERIF};font-size:16px;line-height:1.7;color:${INK};">${letter}</td></tr>`,
    `<tr><td class="tl-ask" style="padding:4px 36px 26px;background-color:${PAPER};font-family:${SANS};font-size:15px;line-height:1.5;color:${INK};">${escape(TOURNAMENT_WORDS.questions)}</td></tr>`,
    `<tr><td class="nl-foot" style="padding:24px 36px 26px;background-color:${CREAM};border-top:1px solid ${CREAM_EDGE};font-family:${SANS};line-height:1.55;color:${FOOTER_INK};">${email.footerHtml}`,
    `${club}<p style="margin:0;font-size:12px;"><a href="${escape(follow.url)}" style="${LINK}">${escape(follow.label)}</a></p></td></tr>`,
    '</table>',
    OUTLOOK_CLOSE,
    '</td></tr>',
    '</table>',
    '</body>',
    '</html>',
  ].join('\n')
}
