// functions/api/round-alerts/unsubscribe/[token].ts
//
// GET and POST /api/round-alerts/unsubscribe/:token: the link at the foot of every round-ready email (WS07). Public
// and signed, with no sign-in: the people and the event come from the token alone (purpose 'round-alerts-off',
// signed with SIGNING_SECRET by functions/utils/live/alerts.ts). Its contracts are in domain/contracts/liveAlerts.ts.
//
// - GET changes nothing, so a mail scanner that opens the link stops no one. It answers the event's name as JSON when
//   the request asks for JSON, and otherwise a small page with one button, no script, that POSTs back here.
// - POST switches off the round emails of every entry of that event whose emails these people get, and drops their
//   follow of that one event (never a follow of a player in it, or of anything else); a second press changes nothing and answers the same. A browser form's POST
//   (Accept: text/html) is answered with a small page, any other with JSON.
//
// Not behind a switch: a person can always stop an email they were sent. Every answer is 404 "This link isn't working."
// unless the token verifies for this purpose, the event exists and the tables are there. Every answer carries no-store.
import type { Env } from '../../../types'
import { handleOptions, jsonResponse } from '../../../utils/response'
import { escapeHtml } from '../../../utils/emailLayout'
import { guarded, switchOffForEvent } from '../../../utils/live/alertsDb'
import { UNSUBSCRIBE_PURPOSE } from '../../../utils/live/alerts'
import { readToken } from '../../../utils/tokens'
import type { RoundAlertsLinkResponse, RoundAlertsUnsubscribedResponse } from '../../../../domain/contracts/liveAlerts'

const NOT_WORKING = "This link isn't working."
const NO_STORE = { 'Cache-Control': 'no-store' }

function notWorking(html: boolean): Response {
  if (!html) return jsonResponse({ error: NOT_WORKING }, 404, NO_STORE)
  return page('Link not working', `<p>${NOT_WORKING}</p>`, 404)
}

function page(title: string, body: string, status = 200): Response {
  const doc = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(title)}</title><style>body{font-family:Arial,Helvetica,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem;color:#1a2744;background:#fff}button{font:inherit;font-weight:bold;padding:.75rem 1.25rem;border:0;border-radius:.5rem;background:#c8a94a;color:#1a2744;cursor:pointer}button:focus-visible{outline:3px solid #1a2744;outline-offset:2px}@media (prefers-color-scheme:dark){body{background:#0e1424;color:#f1efe6}button:focus-visible{outline-color:#f1efe6}}</style></head><body><main><h1>${escapeHtml(title)}</h1>${body}</main></body></html>`
  return new Response(doc, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', ...NO_STORE } })
}

const wantsHtml = (request: Request) => /text\/html/i.test(request.headers.get('Accept') ?? '') && !/application\/json/i.test(request.headers.get('Accept') ?? '')

/** The members and event a verified link names, with the event's name, or null. */
async function open(env: Env, token: string | string[] | undefined) {
  const raw = Array.isArray(token) ? token[0] : token
  if (!raw) return null
  const read = await readToken({ current: env.SIGNING_SECRET, previous: env.SIGNING_SECRET_PREVIOUS }, UNSUBSCRIBE_PURPOSE, raw, new Date())
  if (!read.ok) return null
  const members = typeof read.claim.m === 'string' ? read.claim.m.split(',').filter((m) => m !== '') : []
  const tournamentId = typeof read.claim.t === 'string' ? read.claim.t : ''
  if (members.length === 0 || tournamentId === '') return null
  const event = await env.DB.prepare('SELECT name FROM tournaments WHERE id = ?').bind(tournamentId).first<{ name: string }>()
  return event ? { members, tournamentId, event: event.name } : null
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const html = wantsHtml(context.request)
  const opened = await open(context.env, context.params.token)
  if (!opened) return notWorking(html)
  if (!html) {
    const body: RoundAlertsLinkResponse = { event: opened.event }
    return jsonResponse(body, 200, NO_STORE)
  }
  return page(
    'Stop round emails',
    `<p>Stop the round pairings emails for <strong>${escapeHtml(opened.event)}</strong>?</p><p>This turns off the emails for every entry in this event that you get them for, and stops you following this event. It changes nothing for other events or for players you follow.</p><form method="post"><button type="submit">Stop these emails</button></form>`,
  )
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const html = wantsHtml(context.request)
  const opened = await open(context.env, context.params.token)
  if (!opened) return notWorking(html)
  const done = await guarded(() => switchOffForEvent(context.env.DB, opened.members, opened.tournamentId))
  if (done.missing) return notWorking(html)
  if (html) return page('You are unsubscribed', `<p>You will get no more round pairings emails for <strong>${escapeHtml(opened.event)}</strong>.</p>`)
  const body: RoundAlertsUnsubscribedResponse = { unsubscribed: true, event: opened.event }
  return jsonResponse(body, 200, NO_STORE)
}
