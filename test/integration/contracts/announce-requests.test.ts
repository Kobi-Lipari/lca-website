// test/integration/contracts/announce-requests.test.ts
//
// Asking LCA to announce an event (WS16 part 3, change F, decision 96 (5)):
// the handler's four methods, each to its contracts in
// domain/contracts/announceRequests.ts, on the database every integration test
// runs on:
// - GET /api/admin/mail/announce-requests with an event: the three answers a
//   manager reads (no request with a draft, an open request, a request that
//   was sent), and its 404, 401 and 403 error bodies;
// - the same GET with no event, for LCA's senders: the list of open requests,
//   and with ?id= one request with its words;
// - POST, its body read through its request contract, its 201 and its refusals;
// - PUT, its 200, its 409 for an old version and its 404;
// - DELETE, a withdrawal by a manager and a decline by one of LCA's senders,
//   and its refusals.
// MAIL_ASK_ON, MAIL_TOURNAMENTS_ON and MAIL_PAGE_ON are read through getters on
// the mocked switches module, set before every case. Every name, address and
// word here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { announceRequestReadSchema, contracts, errorBodySchema, fieldErrorBodySchema } from '../../../domain/contracts'
import { DECLINE_REASONS } from '../../../domain/mail/announceRequests'
import { onRequestDelete, onRequestGet, onRequestPost, onRequestPut } from '../../../functions/api/admin/mail/announce-requests'
import { starterLetter } from '../../../functions/utils/mail/issues'
import { seedClub, seedMember, seedTournament } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

const flags = vi.hoisted(() => ({ askOn: true, tournamentsOn: true, pageOn: true, listsOn: true }))
vi.mock('../../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_ASK_ON() {
      return flags.askOn
    },
    get MAIL_TOURNAMENTS_ON() {
      return flags.tournamentsOn
    },
    get MAIL_PAGE_ON() {
      return flags.pageOn
    },
    get MAIL_LISTS_ON() {
      return flags.listsOn
    },
  }
})

const read = contracts['admin/mail/announce-requests'].GET
const ask = contracts['admin/mail/announce-requests'].POST
const save = contracts['admin/mail/announce-requests'].PUT
const close = contracts['admin/mail/announce-requests'].DELETE

const PATH = '/api/admin/mail/announce-requests'
const KEYED = { SIGNING_SECRET: 'example-made-up-signing-key-for-announce-requests' }
const YEAR = new Date().getUTCFullYear() + 1
const WORDS = '<h2>The details</h2><p>Example words for a sample announcement.</p>'
const DRAFT = { subject: 'Sample Winter Open', bodyHtml: WORDS }

let seq = 0
const address = (name: string) => `${name}-${++seq}@announce.test.lca`
const at = (eventId: string) => `${PATH}?eventKind=tournament&eventId=${encodeURIComponent(eventId)}`

/** An event of Example Chess Club two days long, its rep, and an LCA admin. */
async function setup() {
  const clubId = await seedClub({ name: 'Example Chess Club' })
  const eventId = await seedTournament({ name: 'Sample Winter Open', date: `${YEAR}-02-06`, clubId })
  await env.DB.prepare(`UPDATE tournaments SET end_date = ?2 WHERE id = ?1`).bind(eventId, `${YEAR}-02-07`).run()
  const rep = await seedMember({ fullName: 'Player Two', role: 'club_rep', clubId, email: address('rep') })
  const admin = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: address('admin') })
  return { clubId, eventId, rep, admin }
}

beforeEach(async () => {
  resetHarness()
  Object.assign(flags, { askOn: true, tournamentsOn: true, pageOn: true, listsOn: true })
  await env.DB.prepare('DELETE FROM announce_requests').run()
  await env.DB.prepare(`UPDATE members SET role = 'member' WHERE role = 'lca_admin'`).run()
})

describe('GET /api/admin/mail/announce-requests with an event', () => {
  it('answers to its contract with no request, with a draft made from the event, and with an open request', async () => {
    const { eventId, rep } = await setup()
    const none = await expectContract(await invoke(onRequestGet, { as: rep, path: at(eventId) }), read.response)
    expect(none).toMatchObject({ mode: 'event', eventKind: 'tournament', eventId, state: 'none', request: null, canAsk: true, whyNot: null, closedReason: null })
    expect(none.mode === 'event' && none.draft?.subject.startsWith('Sample Winter Open, ')).toBe(true)

    const made = await invoke(onRequestPost, { method: 'POST', as: rep, path: at(eventId), body: DRAFT, env: KEYED })
    expect(made.status).toBe(201)
    const open = await expectContract(await invoke(onRequestGet, { as: rep, path: at(eventId) }), read.response)
    expect(open).toMatchObject({ mode: 'event', state: 'asked', canAsk: false, draft: null })
    expect(open.mode === 'event' && open.request).toMatchObject({ version: 1, subject: DRAFT.subject, bodyHtml: WORDS })
    // The union is keyed by mode: a body of another mode does not pass as this one.
    expect(read.response.safeParse({ ...open, mode: 'open' }).success).toBe(false)
  })

  it('answers a request that was sent with the count, the time and the version that went', async () => {
    const { eventId, rep } = await setup()
    await env.DB.prepare(
      `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, sent_count, status, list_id)
       VALUES ('campaign-sample-one', 'Sample changed subject', '<p>Sample changed words.</p>', '{}', 3, 3, 'completed', 'lca-tournaments')`,
    ).run()
    await env.DB.prepare(
      `INSERT INTO announce_requests (id, event_kind, event_id, requested_by, subject, body_html, status, campaign_id, sent_count, sent_at)
       VALUES ('request-sample-one', 'tournament', ?1, ?2, 'Sample draft subject', '<p>Sample draft words.</p>', 'sent', 'campaign-sample-one', 3, '2027-01-10 01:00:00')`,
    ).bind(eventId, rep).run()
    const sent = await expectContract(await invoke(onRequestGet, { as: rep, path: at(eventId) }), read.response)
    expect(sent).toMatchObject({ state: 'sent', sentCount: 3, sentAt: '2027-01-10 01:00:00', sent: { subject: 'Sample changed subject', bodyHtml: '<p>Sample changed words.</p>' }, request: null })
  })

  it('answers 401 and 403 with the error body, and 404 with it while a switch is unset', async () => {
    const { eventId } = await setup()
    const member = await seedMember({ fullName: 'Player Three', email: address('member') })
    const signedOut = await invoke(onRequestGet, { path: at(eventId) })
    expect(signedOut.status).toBe(401)
    await expectContract(signedOut, errorBodySchema)
    const refused = await invoke(onRequestGet, { as: member, path: at(eventId) })
    expect(refused.status).toBe(403)
    await expectContract(refused, errorBodySchema)
    const listing = await invoke(onRequestGet, { as: member, path: `${PATH}?eventKind=listing&eventId=sample-spring-open` })
    expect(listing.status).toBe(400)
    await expectContract(listing, errorBodySchema)
    for (const flag of ['askOn', 'tournamentsOn', 'pageOn'] as const) {
      flags[flag] = false
      const off = await invoke(onRequestGet, { as: member, path: at(eventId) })
      expect(off.status, flag).toBe(404)
      expect(await expectContract(off, errorBodySchema), flag).toEqual({ error: 'Not found' })
      flags[flag] = true
    }
  })
})

describe('GET /api/admin/mail/announce-requests with no event', () => {
  it('answers LCA senders with the open requests to its contract, and one request with its words by its id', async () => {
    const { eventId, rep, admin } = await setup()
    const empty = await expectContract(await invoke(onRequestGet, { as: admin, path: PATH }), read.response)
    expect(empty).toEqual({ mode: 'open', requests: [] })
    await invoke(onRequestPost, { method: 'POST', as: rep, path: at(eventId), body: DRAFT, env: KEYED })
    const list = await expectContract(await invoke(onRequestGet, { as: admin, path: PATH }), read.response)
    expect(list.mode === 'open' && list.requests).toHaveLength(1)
    const [row] = list.mode === 'open' ? list.requests : []
    expect(row).toMatchObject({ eventKind: 'tournament', eventId, eventName: 'Sample Winter Open', clubName: 'Example Chess Club', askedBy: 'Player Two', status: 'asked', startedBy: null, startFault: null })
    const one = await expectContract(await invoke(onRequestGet, { as: admin, path: `${PATH}?id=${row!.id}` }), read.response)
    expect(one.mode).toBe('one')
    expect(one.mode === 'one' && one.request.bodyHtml).toBe(WORDS)
    const missing = await invoke(onRequestGet, { as: admin, path: `${PATH}?id=request-nowhere` })
    expect(missing.status).toBe(404)
    expect(await expectContract(missing, errorBodySchema)).toEqual({ error: 'Not found' })
  })

  it('answers a club rep and a signed-out visitor with the error body, and never the list', async () => {
    const { eventId, rep } = await setup()
    await invoke(onRequestPost, { method: 'POST', as: rep, path: at(eventId), body: DRAFT, env: KEYED })
    const refused = await invoke(onRequestGet, { as: rep, path: PATH })
    expect(refused.status).toBe(403)
    expect(await expectContract(refused, errorBodySchema)).not.toHaveProperty('requests')
    const signedOut = await invoke(onRequestGet, { path: PATH })
    expect(signedOut.status).toBe(401)
    await expectContract(signedOut, errorBodySchema)
  })
})

describe('POST /api/admin/mail/announce-requests', () => {
  it('takes a body its request contract accepts, a key beside the two passing through, and answers its 201 to its contract', async () => {
    const { eventId, rep } = await setup()
    const body = { ...DRAFT, from: 'the page' }
    expect(ask.request.safeParse(body).success).toBe(true)
    const res = await invoke(onRequestPost, { method: 'POST', as: rep, path: at(eventId), body, env: KEYED })
    expect(res.status).toBe(201)
    const made = await expectContract(res, ask.response)
    expect(made).toMatchObject({ state: 'asked', request: { subject: DRAFT.subject, bodyHtml: WORDS } })
    expect(ask.response.safeParse({ ...made, state: 'waiting' }).success).toBe(false)
  })

  it('answers a body that is not valid with the field errors, and a draft it refuses or an event it cannot ask for with the error body', async () => {
    const { eventId, rep } = await setup()
    for (const body of [{ ...DRAFT, subject: '' }, { ...DRAFT, subject: 'Sample\nsubject' }, { ...DRAFT, bodyHtml: 7 }]) {
      expect(ask.request.safeParse(body).success).toBe(false)
      const res = await invoke(onRequestPost, { method: 'POST', as: rep, path: at(eventId), body, env: KEYED })
      expect(res.status).toBe(400)
      await expectContract(res, fieldErrorBodySchema)
    }
    const refusals = [
      [{ ...DRAFT, bodyHtml: '<p>Sample</p><textarea>' }, 400],
      [{ ...DRAFT, bodyHtml: starterLetter('club-tournament') }, 400],
      // Within the input bound but over the letter's own cap once cleaned: the cleaner's 413.
      [{ ...DRAFT, bodyHtml: `<p>${'a'.repeat(100_000)}</p>` }, 413],
    ] as const
    for (const [body, status] of refusals) {
      const res = await invoke(onRequestPost, { method: 'POST', as: rep, path: at(eventId), body, env: KEYED })
      expect(res.status, JSON.stringify(body).slice(0, 60)).toBe(status)
      await expectContract(res, errorBodySchema)
    }
    // Over the input bound in UTF-8 bytes: the contract's own 400, with the field's words.
    const over = await invoke(onRequestPost, { method: 'POST', as: rep, path: at(eventId), body: { ...DRAFT, bodyHtml: `<p>${'é'.repeat(130_000)}</p>` }, env: KEYED })
    expect(over.status).toBe(400)
    await expectContract(over, fieldErrorBodySchema)
    await env.DB.prepare('UPDATE tournaments SET is_visible = 0 WHERE id = ?').bind(eventId).run()
    const hidden = await invoke(onRequestPost, { method: 'POST', as: rep, path: at(eventId), body: DRAFT, env: KEYED })
    expect(hidden.status).toBe(409)
    expect(await expectContract(hidden, errorBodySchema)).toEqual({ error: 'This event is hidden on the site. Nothing was saved.' })
    const signedOut = await invoke(onRequestPost, { method: 'POST', path: at(eventId), body: DRAFT, env: KEYED })
    expect(signedOut.status).toBe(401)
    await expectContract(signedOut, errorBodySchema)
  })
})

describe('PUT /api/admin/mail/announce-requests', () => {
  it('takes a body its request contract accepts and answers its 200 to its contract', async () => {
    const { eventId, rep } = await setup()
    await invoke(onRequestPost, { method: 'POST', as: rep, path: at(eventId), body: DRAFT, env: KEYED })
    const { id } = (await env.DB.prepare('SELECT id FROM announce_requests WHERE event_id = ?').bind(eventId).first<{ id: string }>())!
    const body = { id, version: 1, subject: 'Sample changed subject', bodyHtml: `${WORDS}<script>alert(1)</script>`, from: 'the page' }
    expect(save.request.safeParse(body).success).toBe(true)
    const res = await invoke(onRequestPut, { method: 'PUT', as: rep, path: at(eventId), body })
    expect(res.status).toBe(200)
    const saved = await expectContract(res, save.response)
    expect(saved).toMatchObject({ state: 'asked', request: { id, version: 2, subject: 'Sample changed subject', bodyHtml: WORDS } })
  })

  it('answers an old version, a request not found and a body that is not valid, each to the shared bodies', async () => {
    const { eventId, rep } = await setup()
    await invoke(onRequestPost, { method: 'POST', as: rep, path: at(eventId), body: DRAFT, env: KEYED })
    const { id } = (await env.DB.prepare('SELECT id FROM announce_requests WHERE event_id = ?').bind(eventId).first<{ id: string }>())!
    const ok = await invoke(onRequestPut, { method: 'PUT', as: rep, path: at(eventId), body: { id, version: 1, ...DRAFT } })
    expect(ok.status).toBe(200)
    const old = await invoke(onRequestPut, { method: 'PUT', as: rep, path: at(eventId), body: { id, version: 1, ...DRAFT } })
    expect(old.status).toBe(409)
    await expectContract(old, errorBodySchema)
    const missing = await invoke(onRequestPut, { method: 'PUT', as: rep, path: at(eventId), body: { id: 'request-nowhere', version: 1, ...DRAFT } })
    expect(missing.status).toBe(404)
    expect(await expectContract(missing, errorBodySchema)).toEqual({ error: 'Not found' })
    const invalid = { id, version: 0, ...DRAFT }
    expect(save.request.safeParse(invalid).success).toBe(false)
    const res = await invoke(onRequestPut, { method: 'PUT', as: rep, path: at(eventId), body: invalid })
    expect(res.status).toBe(400)
    expect(Object.keys((await expectContract(res, fieldErrorBodySchema)).fields)).toEqual(['version'])
  })
})

describe('DELETE /api/admin/mail/announce-requests', () => {
  it('answers a withdrawal by a manager and a decline by an LCA sender to its contract', async () => {
    const { eventId, rep, admin, clubId } = await setup()
    const other = await seedTournament({ name: 'Sample Spring Open', date: `${YEAR}-03-06`, clubId })
    for (const event of [eventId, other]) await invoke(onRequestPost, { method: 'POST', as: rep, path: at(event), body: DRAFT, env: KEYED })
    const ids = (await env.DB.prepare('SELECT id, event_id FROM announce_requests ORDER BY event_id').all<{ id: string; event_id: string }>()).results
    const idOf = (event: string) => ids.find((r) => r.event_id === event)!.id

    const withdraw = { id: idOf(eventId) }
    expect(close.request.safeParse(withdraw).success).toBe(true)
    const withdrawn = await invoke(onRequestDelete, { method: 'DELETE', as: rep, path: PATH, body: withdraw })
    expect(withdrawn.status).toBe(200)
    expect(await expectContract(withdrawn, close.response)).toMatchObject({ id: withdraw.id, status: 'withdrawn' })

    const decline = { id: idOf(other), reason: DECLINE_REASONS[0] }
    expect(close.request.safeParse({ ...decline, note: 'extra' }).success).toBe(true)
    const declined = await invoke(onRequestDelete, { method: 'DELETE', as: admin, path: PATH, body: decline })
    expect(declined.status).toBe(200)
    expect(await expectContract(declined, close.response)).toEqual({ id: decline.id, status: 'declined', closedReason: DECLINE_REASONS[0] })
  })

  it('answers a request not found, a reason not offered, a body that is not valid and a visitor with the shared bodies', async () => {
    const { eventId, rep, admin } = await setup()
    await invoke(onRequestPost, { method: 'POST', as: rep, path: at(eventId), body: DRAFT, env: KEYED })
    const { id } = (await env.DB.prepare('SELECT id FROM announce_requests WHERE event_id = ?').bind(eventId).first<{ id: string }>())!
    const cases = [
      [rep, { id: 'request-nowhere' }, 404],
      [admin, { id, reason: 'Sample reason that LCA never offered.' }, 400],
      [rep, { id, reason: DECLINE_REASONS[0] }, 404],
      [undefined, { id }, 401],
    ] as const
    for (const [as, body, status] of cases) {
      const res = await invoke(onRequestDelete, { method: 'DELETE', as, path: PATH, body })
      expect(res.status, JSON.stringify(body)).toBe(status)
      await expectContract(res, errorBodySchema)
    }
    expect(close.request.safeParse({}).success).toBe(false)
    const invalid = await invoke(onRequestDelete, { method: 'DELETE', as: rep, path: PATH, body: {} })
    expect(invalid.status).toBe(400)
    expect(Object.keys((await expectContract(invalid, fieldErrorBodySchema)).fields)).toEqual(['id'])
    expect(announceRequestReadSchema.safeParse({ mode: 'open', requests: [] }).success).toBe(true)
  })
})
