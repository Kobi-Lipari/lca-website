// functions/utils/live/roundAlertEmail.ts
//
// The round-ready email: one per person per round, a line for each player it is about, a link to the pairings, the
// organizer's line on a member-created event, and a link that switches these emails off. It is event mail (domain/
// mail/lists.ts): a note about the person's own entry or the event they follow, so no list choice stops it and it
// carries no list headers; the do-not-send list still does, through the mail seam's gate, and the unsubscribe link in
// its footer is what a person uses to stop it.
import type { EmailMessage } from '../email'
import { emailListFooter, escapeHtml, p, renderEmail } from '../emailLayout'
import { organizedByLine } from '../../../domain/live/roundAlerts'
import type { RoundAlertPayload } from './alertsDb'

/** Builds the message for an outbox row's payload. `to` is set by the caller. */
export function buildRoundAlertEmail(payload: RoundAlertPayload, links: { siteUrl: string; unsubscribeUrl: string }): EmailMessage {
  const pairingsUrl = `${links.siteUrl}/tournaments/${encodeURIComponent(payload.tournamentId)}/pairings?round=${payload.round}`
  const tag = (reason: string) => (reason === 'follower' ? ' (following)' : '')
  const items = payload.lines.map((l) => `<li><strong>${escapeHtml(l.name)}${tag(l.reason)}:</strong> ${escapeHtml(l.text)}</li>`).join('')
  const organizer = payload.organizer ? p(escapeHtml(organizedByLine(payload.organizer.name))) : ''
  const html = renderEmail({
    siteUrl: links.siteUrl,
    heading: `Round ${payload.round} pairings are ready`,
    preheader: `${payload.tournamentName}: Round ${payload.round} pairings are posted.`,
    body:
      p(`Round ${payload.round} pairings are posted for <strong>${escapeHtml(payload.tournamentName)}</strong>.`) +
      `<ul>${items}</ul>` +
      organizer,
    cta: { label: 'See the pairings', url: pairingsUrl },
    listFooter: emailListFooter('You get this because you or your child are entered in this event, or you follow it.', [
      { label: 'Stop these emails for this event', url: links.unsubscribeUrl },
    ]),
  })
  const text =
    `Round ${payload.round} pairings are posted for ${payload.tournamentName}.\n\n` +
    payload.lines.map((l) => `- ${l.name}${tag(l.reason)}: ${l.text}`).join('\n') +
    `\n\nSee the pairings: ${pairingsUrl}\n` +
    (payload.organizer ? `\n${organizedByLine(payload.organizer.name)}\n` : '') +
    `\nStop these emails for this event: ${links.unsubscribeUrl}\n`
  return { to: '', subject: payload.subject, html, text, ...(payload.organizer?.replyTo ? { replyTo: payload.organizer.replyTo } : {}) }
}
