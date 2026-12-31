// test/integration/media-manager-officer.test.ts
//
// Checkpoint M's review, decision 52 of Thursday, November 12, 2026: an
// LCA officer who holds the Media manager seat may send the newsletter, the
// seat being what counts whatever the person's role, through the real
// handlers, the real guard (requireListMailer and sendsAsMediaManager in
// functions/utils/auth.ts) and the real seat read, on the D1 database every
// integration test builds from the migrations. The switches are read through
// getters on the mocked functions/utils/mail/switches, set before every
// case. Nothing here reaches an outside service: the harness answers Amazon
// SES and the sign-in service.
//
// - (a) The guard, with MAIL_LISTS_ON set: an officer who holds the seat and
//   is signed in with a second factor reads, tests and stops the newsletter
//   and passes the guard on the send, which waits for Amazon SES; without a
//   second factor the same as the rule ships, and the media manager's 403
//   with mfaRequired while MEDIA_MANAGER_NEEDS_SECOND_FACTOR is set (read,
//   with PRESIDENT_NEEDS_SECOND_FACTOR, through getters on the mocked
//   domain/mail/senders); an officer without the seat, and one whose term
//   has ended, LIST_MAILERS_ONLY.
// - (b) With MAIL_LISTS_ON unset, an officer who holds the seat gets the
//   officer's own words of WS16 step 4, byte for byte, on all four methods,
//   and no seat is read.
// - (c) GET /api/me/media-manager reads true for them by the same rule.
// - (d) Every Admin handler swept as an officer who holds the seat: the
//   newsletter's files (part one's three, the page's three and its saved
//   templates while MAIL_PAGE_ON is set, and its Send while
//   MAIL_PAGE_SEND_ON is, as each ships) answer, and every other method answers exactly
//   what it answers an officer without the seat, writing the same and
//   sending nothing.
// - (e) Since decision 110 the five campaign methods, Group email's stop
//   among them, admit the seat's holder too (requireListMailer), held to
//   members picked by name, a test to their own address and a stop of their
//   own letter; test/integration/media-manager-chosen-people.test.ts holds
//   the rest.
// - The sweep (d) is also made with no second factor, where as the rule
//   ships it answers as with one, and while MEDIA_MANAGER_NEEDS_SECOND_FACTOR
//   is set the newsletter's files refuse both officers, the seat holder in
//   the media manager's own words; and with MAIL_LISTS_ON unset, where every method,
//   the newsletter's files among them, answers the two officers alike.
// - (f) The edges of the seat: another seat, or this one while it is not
//   active; two officers who hold it together; a term that ends between two
//   requests; an LCA admin and the president who also hold it, who send as
//   themselves, the president asked for a second factor only while
//   PRESIDENT_NEEDS_SECOND_FACTOR is set; and the endpoint's answer for each.
// Every name, address and subject here is made up but the seat's own title.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NEWSLETTER_LIST_ID } from '../../domain/mail/lists'
import { onRequestGet as campaignsGet, onRequestPost as campaignsPost } from '../../functions/api/admin/campaigns'
import { onRequestGet as campaignGet } from '../../functions/api/admin/campaigns/[id]'
import { onRequestPost as campaignStopPost } from '../../functions/api/admin/campaigns/[id]/stop'
import { onRequestPost as campaignTestPost } from '../../functions/api/admin/campaigns/test'
import { SEAT_TEST_OWN_ONLY, SEAT_TYPED_REFUSED } from '../../functions/utils/admin/chosenPeople'
import { onRequestGet as newsletterGet, onRequestPost as newsletterPost } from '../../functions/api/admin/mail/newsletter'
import { onRequestPost as stopPost } from '../../functions/api/admin/mail/newsletter/stop'
import { onRequestPost as testPost } from '../../functions/api/admin/mail/newsletter/test'
import { onRequestGet as mediaManagerGet } from '../../functions/api/me/media-manager'
import { MEDIA_MANAGER_SEAT } from '../../functions/utils/admin/mediaManager'
import { LIST_MAILERS_ONLY, MEDIA_MANAGER_SECOND_FACTOR } from '../../functions/utils/auth'
import { linkKeyCheck } from '../../functions/utils/mail/links'
import { createListCampaign } from '../../functions/utils/mail/lists'
import { LINK_KEY_MISSING, NOTHING_SENDING } from '../../functions/utils/mail/newsletterAnswers'
import type { Env } from '../../functions/types'
import { seedAdmin, seedMember, seedPresident, seedSeat, seedTournament } from './factories'
import { letterFor } from './letterTest'
import { emailOutbox, invoke, resetHarness, type InvokeOptions } from './harness'
import { countingDb } from './mailRuns'

const flags = vi.hoisted(() => ({ listsOn: true, sender: 'ses', plan: 'free', complaintStops: true }))
vi.mock('../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_LISTS_ON() {
      return flags.listsOn
    },
    get MAIL_SENDER() {
      return flags.sender
    },
    get WORKERS_PLAN() {
      return flags.plan
    },
    get COMPLAINT_STOPS_OTHER_SENDERS() {
      return flags.complaintStops
    },
    // Held unset here since the switch-on of the mail tools (decision 107): this sweep is the seat's reach without them,
    // where the News post and site banner files answer the holder 403. With them set, the holder's reach to those files
    // and to the Not delivered list is in test/integration/posts-mail-tools.test.ts and not-delivered.test.ts.
    MAIL_TOOLS_ON: false,
    // Held unset here too since the switch-on of asking LCA to announce an event: the requests' handler answers LCA's
    // senders, the holder among them, as test/integration/media-manager-reach.test.ts holds with it set as it ships.
    MAIL_ASK_ON: false,
  }
})
/** The two second-factor constants: null reads the real one (both ship unset); a case that holds the old refusal sets one. */
const turned = vi.hoisted(() => ({ president: null as boolean | null, mediaManager: null as boolean | null }))
vi.mock('../../domain/mail/senders', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../domain/mail/senders')>()
  return {
    ...real,
    get PRESIDENT_NEEDS_SECOND_FACTOR() {
      return turned.president ?? real.PRESIDENT_NEEDS_SECOND_FACTOR
    },
    get MEDIA_MANAGER_NEEDS_SECOND_FACTOR() {
      return turned.mediaManager ?? real.MEDIA_MANAGER_NEEDS_SECOND_FACTOR
    },
  }
})

type Handler = Parameters<typeof invoke>[0]

const SAMPLE = { subject: 'Sample newsletter one', bodyHtml: '<p>Example words for a sample newsletter.</p>' }
const key = () => (env as unknown as Env).MAIL_LINK_SECRET as string
/** The officer's own words of WS16 step 4, which requireMailer gives an officer today. */
const OFFICER_WORDS = LIST_MAILERS_ONLY

let seq = 0
const address = (name: string) => `${name}-${++seq}@officer.test.lca`

/** An LCA officer, with their address, holding the Media manager seat when asked. */
async function officer(opts: { seat?: boolean } = {}): Promise<{ id: string; email: string; seat: string | null }> {
  const email = address('officer')
  const id = await seedMember({ fullName: 'Player One', email, role: 'lca_officer' })
  const seat = opts.seat ? await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [id]) : null
  return { id, email, seat }
}

/** The newsletter's four methods, each with a body it would take; the test goes to the address given. */
const newsletterCalls = (to: string): ReadonlyArray<readonly [string, Handler, InvokeOptions]> => [
  ['GET /api/admin/mail/newsletter', newsletterGet, {}],
  ['POST /api/admin/mail/newsletter', newsletterPost, { method: 'POST', body: SAMPLE }],
  ['POST /api/admin/mail/newsletter/test', testPost, { method: 'POST', body: { to, ...SAMPLE } }],
  ['POST /api/admin/mail/newsletter/stop', stopPost, { method: 'POST' }],
]

type Written = { status: number; type: string | null; body: string }
async function written(res: { status: number; response: Response }): Promise<Written> {
  return { status: res.status, type: res.response.headers.get('Content-Type'), body: await res.response.clone().text() }
}
const answerOf = (status: number, body: Record<string, unknown>) => ({ status, type: 'application/json', body: JSON.stringify(body) })

async function traces() {
  const count = async (sql: string) => (await env.DB.prepare(sql).first<{ n: number }>())!.n
  return {
    campaigns: await count('SELECT COUNT(*) AS n FROM email_campaigns'),
    recipients: await count('SELECT COUNT(*) AS n FROM email_campaign_recipients'),
    contacts: await count('SELECT COUNT(*) AS n FROM mail_contacts'),
    audit: await count('SELECT COUNT(*) AS n FROM admin_audit_log'),
    posts: await count('SELECT COUNT(*) AS n FROM lca_posts'),
    banners: await count('SELECT COUNT(*) AS n FROM site_announcements'),
    tournaments: await count('SELECT COUNT(*) AS n FROM tournaments'),
    members: await count('SELECT COUNT(*) AS n FROM members'),
    roles: JSON.stringify((await env.DB.prepare('SELECT id, role FROM members ORDER BY id').all()).results),
    seats: await count('SELECT COUNT(*) AS n FROM board_members'),
    terms: await count('SELECT COUNT(*) AS n FROM board_seat_assignments'),
    tickets: await count('SELECT COUNT(*) AS n FROM support_tickets'),
    sent: emailOutbox.length,
  }
}

beforeEach(async () => {
  resetHarness()
  flags.listsOn = true
  flags.sender = 'ses'
  flags.plan = 'free'
  flags.complaintStops = true
  turned.president = null
  turned.mediaManager = null
  await env.DB.prepare(`DELETE FROM board_members WHERE id LIKE 'seat-%'`).run()
  for (const table of ['email_campaign_recipients', 'email_campaigns', 'mail_list_choices', 'mail_contacts']) {
    await env.DB.prepare(`DELETE FROM ${table}`).run()
  }
})

describe('(a) the guard, with MAIL_LISTS_ON set', () => {
  it('admits an officer who holds the seat, signed in with a second factor: the newsletter read, a test to their own address, the send reaching its own refusal, and the stop', async () => {
    const seated = await officer({ seat: true })
    const read = await invoke(newsletterGet, { as: seated.id })
    expect(read.status).toBe(200)
    expect((await read.json<{ list: { id: string } }>()).list.id).toBe(NEWSLETTER_LIST_ID)
    expect(await written(await invoke(newsletterPost, { as: seated.id, method: 'POST', body: SAMPLE, env: { MAIL_LINK_SECRET: '' } }))).toEqual(answerOf(503, { error: LINK_KEY_MISSING }))
    const test = await invoke(testPost, { as: seated.id, method: 'POST', body: await letterFor(seated.id, { to: seated.email, ...SAMPLE }) })
    expect(test.status).toBe(200)
    expect(emailOutbox.map((e) => [e.to, e.subject])).toEqual([[seated.email, `[TEST] ${SAMPLE.subject}`]])
    expect(await written(await invoke(stopPost, { as: seated.id, method: 'POST' }))).toEqual(answerOf(409, { error: NOTHING_SENDING }))

    const reader = await seedMember({ fullName: 'Player Two', email: address('reader') })
    const made = await createListCampaign(env.DB, { listId: NEWSLETTER_LIST_ID, ...SAMPLE, createdBy: reader, linkCheck: await linkKeyCheck(key()) })
    const stop = await invoke(stopPost, { as: seated.id, method: 'POST' })
    expect(stop.status).toBe(200)
    expect(await stop.json()).toEqual({ stopped: made!.totalRecipients })
  })

  it('admits an officer who holds the seat without a second factor, as the rule ships: the newsletter read, a test to their own address, the send reaching its own refusal, and the stop', async () => {
    const seated = await officer({ seat: true })
    expect((await invoke(newsletterGet, { as: seated.id, aal: 'aal1' })).status).toBe(200)
    expect(await written(await invoke(newsletterPost, { as: seated.id, aal: 'aal1', method: 'POST', body: SAMPLE, env: { MAIL_LINK_SECRET: '' } }))).toEqual(answerOf(503, { error: LINK_KEY_MISSING }))
    expect(await written(await invoke(testPost, { as: seated.id, aal: 'aal1', method: 'POST', body: await letterFor(seated.id, { to: seated.email, ...SAMPLE }) }))).toEqual(answerOf(200, { sent: true, to: seated.email }))
    expect(emailOutbox.map((e) => [e.to, e.subject])).toEqual([[seated.email, `[TEST] ${SAMPLE.subject}`]])
    expect(await written(await invoke(stopPost, { as: seated.id, aal: 'aal1', method: 'POST' }))).toEqual(answerOf(409, { error: NOTHING_SENDING }))
  })

  it('with MEDIA_MANAGER_NEEDS_SECOND_FACTOR set, gives an officer who holds the seat without a second factor the media manager\'s 403 with mfaRequired on all four methods, writing nothing', async () => {
    turned.mediaManager = true
    const seated = await officer({ seat: true })
    const before = await traces()
    for (const [name, handler, options] of newsletterCalls(seated.email)) {
      expect(await written(await invoke(handler, { ...options, as: seated.id, aal: 'aal1' })), name).toEqual(answerOf(403, { error: MEDIA_MANAGER_SECOND_FACTOR, mfaRequired: true }))
    }
    expect(await traces()).toEqual(before)
  })

  it('refuses an officer without the seat, and one whose term has ended, LIST_MAILERS_ONLY on all four methods, writing nothing', async () => {
    const plain = await officer()
    const former = await officer({ seat: true })
    await env.DB.prepare(`UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE seat_id = ?`).bind(former.seat).run()
    const before = await traces()
    for (const who of [plain, former]) {
      for (const [name, handler, options] of newsletterCalls(who.email)) {
        for (const aal of ['aal2', 'aal1'] as const) {
          expect(await written(await invoke(handler, { ...options, as: who.id, aal })), `${name}, ${aal}`).toEqual(answerOf(403, { error: LIST_MAILERS_ONLY }))
        }
      }
    }
    expect(await traces()).toEqual(before)
  })
})

describe('(b) with MAIL_LISTS_ON unset', () => {
  it('gives an officer who holds the seat the officer\'s own words of WS16 step 4, byte for byte, on all four methods, and reads only the President seat', async () => {
    flags.listsOn = false
    const seated = await officer({ seat: true })
    const counting = countingDb()
    const before = await traces()
    for (const [name, handler, options] of newsletterCalls(seated.email)) {
      for (const aal of ['aal2', 'aal1'] as const) {
        const res = await invoke(handler, { ...options, as: seated.id, aal, env: { DB: counting.db } })
        expect(await written(res), `${name}, ${aal}`).toEqual(answerOf(403, { error: OFFICER_WORDS }))
      }
    }
    const seatReads = counting.ran.filter((r) => r.sql.includes('board_seat_assignments') || r.sql.includes('board_members'))
    expect(seatReads.length).toBeGreaterThan(0)
    for (const read of seatReads) {
      expect(read.binds).toBe(1)
      expect(read.sql).toContain("'president'")
    }
    expect(await traces()).toEqual(before)
  })
})

describe('(c) GET /api/me/media-manager', () => {
  it('reads true for an officer who holds the seat, false for one without it, and false for both with the constant unset', async () => {
    const seated = await officer({ seat: true })
    const plain = await officer()
    const ask = async (id: string) => (await invoke(mediaManagerGet, { method: 'GET', as: id, path: '/api/me/media-manager' })).json()
    expect(await ask(seated.id)).toEqual({ mediaManager: true, secondFactor: true })
    expect(await ask(plain.id)).toEqual({ mediaManager: false, secondFactor: true })
    flags.listsOn = false
    expect(await ask(seated.id)).toEqual({ mediaManager: false, secondFactor: true })
  })
})

describe('(d) every Admin handler, swept as an officer who holds the seat', () => {
  const modules = import.meta.glob('../../functions/api/admin/**/*.ts', { eager: true }) as Record<string, Record<string, unknown>>
  // Part one's three files, then the page's three and its saved templates, which answer with MAIL_PAGE_ON set as it ships,
  // and the page's real Send, mail/newsletter/issue/send.ts, which answers with MAIL_PAGE_SEND_ON set as it ships since
  // the Send's own switch-on change. Were MAIL_PAGE_SEND_ON unset again, the Send would answer 404 to every caller
  // before the guard, and would leave this list and the methods that answer the seat's holder below. The schedule,
  // mail/newsletter/issue/schedule.ts, answers the same way with MAIL_LATER_ON set as it ships.
  // Since decision 110, Group email's campaign files answer the seat's holder as well, under the newsletter's guard, and
  // so does Group email's own stop, campaigns/[id]/stop.ts, and a letter to chosen people's schedule (migration 0090),
  // which answers 404 for a letter that is not theirs. A letter's picture, mail/newsletter/picture.ts, answers the
  // same way with MAIL_PICTURES_ON set as it ships since pictures went on; were it unset again, it would answer 404 to
  // every caller before the guard and leave this list.
  const NEWSLETTER_FILES = [
    'campaigns.ts', 'campaigns/[id].ts', 'campaigns/[id]/schedule.ts', 'campaigns/[id]/stop.ts', 'campaigns/test.ts',
    'mail/newsletter.ts', 'mail/newsletter/stop.ts', 'mail/newsletter/test.ts',
    'mail/newsletter/issue.ts', 'mail/newsletter/issue/start.ts', 'mail/newsletter/issue/send.ts', 'mail/newsletter/issue/schedule.ts', 'mail/newsletter/issues.ts',
    'mail/newsletter/templates.ts', 'mail/newsletter/picture.ts',
    // Moved by the letter pickers' names-only member search (decision 110), behind the same guard, with no switch of its own.
    'mail/people-search.ts',
  ]
  // The sponsors (sponsors): the Media manager seat's holder manages them beside an LCA admin and the President seat's holder,
  // under requireSponsorManager, so these files answer the seat's holder differently from an officer without the seat. Who is
  // let in and who is refused is held in test/integration/contracts/sponsor-managers.test.ts.
  const SPONSOR_FILES = ['site-settings/sponsors.ts', 'site-settings/sponsors/logo.ts']
  // Site photos (sitePhotos) the same way: an LCA admin, the President seat's holder and the Media manager seat's holder manage the
  // photos under requireSitePhotosManager; test/integration/contracts/site-photos.test.ts holds who is let in and who is refused.
  const SITE_PHOTO_FILES = ['site-photos.ts', 'site-photos/files.ts']
  const METHODS: Record<string, string> = { Get: 'GET', Post: 'POST', Put: 'PUT', Patch: 'PATCH', Delete: 'DELETE' }
  const ID = 'sample-id'
  const PARAMS = { id: ID, memberId: ID, newsId: ID, officerId: ID, gameId: ID, round: '1' }
  const handlers: Array<{ file: string; method: string; handler: Handler }> = []
  for (const [path, mod] of Object.entries(modules)) {
    const file = path.replace('../../functions/api/admin/', '')
    for (const [name, value] of Object.entries(mod)) {
      const method = METHODS[name.replace(/^onRequest/, '')]
      if (method && typeof value === 'function') handlers.push({ file, method, handler: value as Handler })
    }
  }

  /**
   * Every handler asked as an officer who holds the seat and as one without it, with the session's assurance level given.
   * Every method outside the newsletter's files must answer the one as the other, the answers that name the caller
   * read with the two officers' ids made one; the newsletter's files are returned for the case to hold.
   */
  async function sweep(aal: 'aal1' | 'aal2'): Promise<{ differ: string[]; newsletter: Record<string, { without: Written; withSeat: Written }> }> {
    await env.DB.prepare(`DELETE FROM board_members WHERE id LIKE 'seat-%'`).run()
    const seated = await officer({ seat: true })
    const plain = await officer()
    const event = await seedTournament({ name: 'Sample Winter Open' })
    const options = (method: string, as: string): InvokeOptions => ({
      method, params: { ...PARAMS, id: event }, path: '/api/test?section=Open', as, aal, body: method === 'GET' || method === 'DELETE' ? undefined : {},
    })
    expect(handlers.length).toBeGreaterThanOrEqual(60)
    const differ: string[] = []
    const newsletter: Record<string, { without: Written; withSeat: Written }> = {}
    for (const { file, method, handler } of handlers) {
      const without = await written(await invoke(handler, options(method, plain.id)))
      const withSeat = await written(await invoke(handler, options(method, seated.id)))
      if (NEWSLETTER_FILES.includes(file)) {
        newsletter[`${method} ${file}`] = { without, withSeat }
        continue
      }
      if (SPONSOR_FILES.includes(file) || SITE_PHOTO_FILES.includes(file)) continue
      // An answer that names the caller, such as a list of who did what, is compared with the two officers' ids made one.
      // The control room's read also says when it was read, to the second, which may tick between the two calls: that one time is left out.
      const same = (answer: { body: string }) => answer.body.split(plain.id).join('officer').split(seated.id).join('officer').replace(/"checkedAt":"[^"]*"/, '"checkedAt":""')
      if (without.status !== withSeat.status || same(without) !== same(withSeat)) differ.push(`${method} ${file}: ${without.status} and ${withSeat.status}`)
    }
    expect(emailOutbox).toEqual([])
    return { differ, newsletter }
  }

  /** The newsletter's files that answer the officer who holds the seat rather than refuse them. */
  const ANSWERING = [
    'DELETE campaigns/[id]/schedule.ts',
    'DELETE mail/newsletter/issue/schedule.ts', 'DELETE mail/newsletter/issues.ts', 'DELETE mail/newsletter/templates.ts',
    'GET campaigns.ts', 'GET campaigns/[id].ts',
    'GET mail/newsletter.ts', 'GET mail/newsletter/issue.ts', 'GET mail/newsletter/issue/start.ts', 'GET mail/newsletter/issues.ts', 'GET mail/newsletter/templates.ts', 'GET mail/people-search.ts',
    'POST campaigns.ts', 'POST campaigns/[id]/stop.ts', 'POST campaigns/test.ts', 'POST mail/newsletter.ts',
    'POST mail/newsletter/issue/schedule.ts', 'POST mail/newsletter/issue/send.ts', 'POST mail/newsletter/issue/start.ts', 'POST mail/newsletter/picture.ts', 'POST mail/newsletter/stop.ts', 'POST mail/newsletter/templates.ts', 'POST mail/newsletter/test.ts',
    'PUT campaigns/[id]/schedule.ts',
    'PUT mail/newsletter/issue.ts',
    'PUT mail/newsletter/templates.ts',
  ]

  it('lets the newsletter\'s files answer, and answers every other method exactly as it answers an officer without the seat, sending nothing', async () => {
    const { differ, newsletter } = await sweep('aal2')
    expect(differ).toEqual([])
    const answering = Object.entries(newsletter).filter(([, a]) => a.withSeat.status !== 403).map(([name]) => name)
    expect(answering.sort()).toEqual(ANSWERING)
    for (const [name, a] of Object.entries(newsletter)) expect(a.without.status, `${name} without the seat`).toBe(403)
  })

  it('answers the same when the session has no second factor, as the rule ships: the newsletter\'s files answer the seat holder and every other method answers as for an officer without the seat', async () => {
    const { differ, newsletter } = await sweep('aal1')
    expect(differ).toEqual([])
    const answering = Object.entries(newsletter).filter(([, a]) => a.withSeat.status !== 403).map(([name]) => name)
    expect(answering.sort()).toEqual(ANSWERING)
    for (const [name, a] of Object.entries(newsletter)) expect(a.without, `${name} without the seat`).toEqual(answerOf(403, { error: LIST_MAILERS_ONLY }))
  })

  it('with MEDIA_MANAGER_NEEDS_SECOND_FACTOR set, answers every other method as it answers an officer without the seat, also when the session has no second factor, and the newsletter\'s files refuse both, the seat holder in the media manager\'s own words', async () => {
    turned.mediaManager = true
    const { differ, newsletter } = await sweep('aal1')
    expect(differ).toEqual([])
    for (const [name, a] of Object.entries(newsletter)) {
      expect(a.without, `${name} without the seat`).toEqual(answerOf(403, { error: LIST_MAILERS_ONLY }))
      expect(a.withSeat, `${name} with the seat`).toEqual(answerOf(403, { error: MEDIA_MANAGER_SECOND_FACTOR, mfaRequired: true }))
    }
  })

  it('with MAIL_LISTS_ON unset answers every method, the newsletter\'s files included, byte for byte as it answers an officer without the seat', async () => {
    flags.listsOn = false
    for (const aal of ['aal2', 'aal1'] as const) {
      const { differ, newsletter } = await sweep(aal)
      expect(differ, aal).toEqual([])
      for (const [name, a] of Object.entries(newsletter)) {
        expect(a.withSeat, `${name}, ${aal}`).toEqual(a.without)
        expect(a.withSeat, `${name}, ${aal}`).toEqual(answerOf(403, { error: OFFICER_WORDS }))
      }
    }
  })
})

describe('(f) the edges of the seat', () => {
  it('refuses an officer who holds only another seat, or the Media manager seat while it is not active, with LIST_MAILERS_ONLY, writing nothing', async () => {
    const elsewhere = await officer()
    await seedSeat({ slug: 'sample-seat-one', role: 'Sample seat one' }, [elsewhere.id])
    const inactive = await officer()
    await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager', isActive: false }, [inactive.id])
    const before = await traces()
    for (const who of [elsewhere, inactive]) {
      for (const [name, handler, options] of newsletterCalls(who.email)) {
        expect(await written(await invoke(handler, { ...options, as: who.id })), name).toEqual(answerOf(403, { error: LIST_MAILERS_ONLY }))
      }
    }
    expect(await traces()).toEqual(before)
  })

  it('admits two officers who hold the seat together, and refuses only the one whose term has ended', async () => {
    const first = await officer()
    const second = await officer()
    const seat = await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [first.id, second.id])
    for (const who of [first, second]) expect((await invoke(newsletterGet, { as: who.id })).status).toBe(200)
    await env.DB.prepare(`UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE seat_id = ? AND member_id = ?`).bind(seat, first.id).run()
    expect(await written(await invoke(newsletterGet, { as: first.id }))).toEqual(answerOf(403, { error: LIST_MAILERS_ONLY }))
    expect((await invoke(newsletterGet, { as: second.id })).status).toBe(200)
  })

  it('reads the seat at each request: an officer admitted a moment ago is refused the moment their term ends, with the same session', async () => {
    const seated = await officer({ seat: true })
    expect((await invoke(newsletterGet, { as: seated.id })).status).toBe(200)
    await env.DB.prepare(`UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE seat_id = ?`).bind(seated.seat).run()
    expect(await written(await invoke(newsletterGet, { as: seated.id }))).toEqual(answerOf(403, { error: LIST_MAILERS_ONLY }))
  })

  it('admits an LCA admin and the president who also hold the seat as themselves: the admin asked for a second factor in the admin\'s own words, the president, as the rule ships, not asked', async () => {
    const admin = await seedAdmin()
    const president = await seedMember({ fullName: 'Player Three', email: address('president'), role: 'lca_observer' })
    await seedPresident(president)
    await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [admin, president])
    for (const who of [admin, president]) expect((await invoke(newsletterGet, { as: who })).status).toBe(200)
    const noFactor = await invoke(newsletterGet, { as: admin, aal: 'aal1' })
    expect(noFactor.status).toBe(403)
    expect((await noFactor.json<{ error: string }>()).error).not.toBe(MEDIA_MANAGER_SECOND_FACTOR)
    expect((await invoke(newsletterGet, { as: president, aal: 'aal1' })).status).toBe(200)
  })

  it('with PRESIDENT_NEEDS_SECOND_FACTOR set, asks the president who also holds the seat for a second factor, whatever the Media manager seat\'s constant, and the admin in the admin\'s own words', async () => {
    turned.president = true
    const admin = await seedAdmin()
    const president = await seedMember({ fullName: 'Player Three', email: address('president'), role: 'lca_observer' })
    await seedPresident(president)
    await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [admin, president])
    for (const mediaManager of [false, true]) {
      turned.mediaManager = mediaManager
      const noFactor = await invoke(newsletterGet, { as: admin, aal: 'aal1' })
      expect(noFactor.status).toBe(403)
      expect((await noFactor.json<{ error: string }>()).error).not.toBe(MEDIA_MANAGER_SECOND_FACTOR)
      expect(await written(await invoke(newsletterGet, { as: president, aal: 'aal1' })), String(mediaManager)).toEqual(answerOf(403, { error: MEDIA_MANAGER_SECOND_FACTOR, mfaRequired: true }))
    }
  })

  it('reads GET /api/me/media-manager false for an officer whose term has ended or whose seat is not active, and reads it afresh each time', async () => {
    const former = await officer({ seat: true })
    const ask = async (id: string) => (await invoke(mediaManagerGet, { method: 'GET', as: id, path: '/api/me/media-manager' })).json()
    expect(await ask(former.id)).toEqual({ mediaManager: true, secondFactor: true })
    await env.DB.prepare(`UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE seat_id = ?`).bind(former.seat).run()
    expect(await ask(former.id)).toEqual({ mediaManager: false, secondFactor: true })
    await env.DB.prepare(`UPDATE board_seat_assignments SET ended_at = NULL WHERE seat_id = ?`).bind(former.seat).run()
    expect(await ask(former.id)).toEqual({ mediaManager: true, secondFactor: true })
    await env.DB.prepare(`UPDATE board_members SET is_active = 0 WHERE id = ?`).bind(former.seat).run()
    expect(await ask(former.id)).toEqual({ mediaManager: false, secondFactor: true })
  })
})

describe('(e) the five campaign methods since decision 110, Group email\'s stop among them', () => {
  it('admit an officer who holds the seat, refuse them typed addresses, a test to another address and a stop of another person\'s letter, and write and send nothing then', async () => {
    const seated = await officer({ seat: true })
    // Another person's letter to chosen people, which the seat's holder may not read.
    await env.DB.prepare(
      `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, created_by, status) VALUES ('campaign-other', 'Sample other letter', '<p>Example.</p>', '{}', 0, NULL, 'completed')`,
    ).run()
    // Another person's letter that is still going out, which the seat's holder may not stop.
    await env.DB.prepare(
      `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, created_by, status) VALUES ('campaign-other-sending', 'Sample other letter going out', '<p>Example.</p>', '{}', 0, NULL, 'sending')`,
    ).run()
    const before = await traces()
    expect((await invoke(campaignsGet, { as: seated.id })).status).toBe(200)
    expect(await written(await invoke(campaignsPost, {
      method: 'POST', as: seated.id, body: { subject: SAMPLE.subject, bodyHtml: SAMPLE.bodyHtml, extraEmails: [address('typed')], onlySelected: true },
    }))).toEqual(answerOf(403, { error: SEAT_TYPED_REFUSED }))
    expect((await invoke(campaignGet, { as: seated.id, params: { id: 'campaign-other' } })).status).toBe(404)
    expect(await written(await invoke(campaignTestPost, {
      method: 'POST', as: seated.id, body: { email: address('another'), ...SAMPLE },
    }))).toEqual(answerOf(403, { error: SEAT_TEST_OWN_ONLY }))
    // Group email's stop: another person's letter answers as one that is not there, and goes on.
    expect(await written(await invoke(campaignStopPost, { method: 'POST', as: seated.id, params: { id: 'campaign-other-sending' } })))
      .toEqual(answerOf(404, { error: 'Campaign not found' }))
    expect(await env.DB.prepare(`SELECT status FROM email_campaigns WHERE id = 'campaign-other-sending'`).first()).toEqual({ status: 'sending' })
    expect(await traces()).toEqual(before)
  })
})
