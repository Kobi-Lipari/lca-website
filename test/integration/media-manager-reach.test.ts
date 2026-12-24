// test/integration/media-manager-reach.test.ts
//
// WS16 step 6, the media manager's reach, swept: every handler file under
// functions/api/admin is loaded in the Workers runtime and every method it
// exports is called as the active holder of the Media manager seat, signed in
// with a second factor, with MAIL_LISTS_ON set. Beside the named cases of
// media-manager.test.ts this holds the grant to WS16's own endpoints as Admin
// grows: the newsletter's files under mail/, the three of part one and the
// three of the newsletter's own page (WS16 part two, page step 3), are the
// only handler files the holder may pass, and every other method answers 403
// with nothing written and nothing sent, whatever the method, the address or
// the body. A handler file added to Admin later is swept at once; one a media
// manager should reach has to be named in ALLOWED here, in the same change.
//
// MAIL_LISTS_ON and the module's other constants are read through getters on
// the mocked functions/utils/mail/switches, set before every case. Nothing
// reaches an outside service: the harness answers every provider host. Every
// name here is made up but the seat's own title, "Media manager".
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MEDIA_MANAGER_SEAT } from '../../functions/utils/admin/mediaManager'
import { seedAdmin, seedMember, seedSeat, seedTournament } from './factories'
import { emailOutbox, invoke, resetHarness, type InvokeOptions } from './harness'

const flags = vi.hoisted(() => ({ listsOn: true, sender: 'resend', plan: 'free', complaintStops: true }))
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
    // The mail archive's three routes answer 404 to everyone while MAIL_ARCHIVE_ON is unset, before they ask who is signed in;
    // set here, the sweep holds the guard behind it: the holder is no admin, president or treasurer, so 403.
    // test/integration/mail-archive.test.ts holds who passes.
    MAIL_ARCHIVE_ON: true,
  }
})

// The member card's scan (memberCardQr) answers 404 to everyone while MEMBER_CARD_QR_ON is unset, before it asks who is
// signed in; set here, the sweep holds the guard behind it: the holder is no manager of the event, so 403.
// test/integration/member-card-qr.test.ts holds who passes.
vi.mock('../../functions/utils/memberCard', () => ({ MEMBER_CARD_QR_ON: true }))

// Admin's Site settings page answers 404 to everyone while SITE_SETTINGS_ON is unset, before it asks who is signed in;
// set here, the sweep holds the guard behind it, an LCA admin with a second factor, so the holder is refused 403. With
// no setting stored every other handler runs as its build switches say, as it does with the switch unset.
// test/integration/contracts/site-settings.test.ts holds who passes.
vi.mock('../../functions/utils/siteSettingsSwitch', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../functions/utils/siteSettingsSwitch')>()),
  SITE_SETTINGS_ON: true,
  // The next annual meeting's route answers 404 to everyone while GOVERNANCE_TIDY_ON is unset; set here, the sweep holds the guard behind it.
  GOVERNANCE_TIDY_ON: true,
  // The Sponsors group's route answers 404 to everyone while SPONSORS_ON is unset; set here, the sweep holds the guard behind it.
  SPONSORS_ON: true,
}))

// The control room's read answers 404 to everyone while CONTROL_ROOM_ON is unset, before it asks who is signed in; set
// here, the sweep holds the guard behind it: the holder is no admin and no role that looks only, so 403.
// test/integration/contracts/control-room.test.ts holds who passes.
vi.mock('../../functions/utils/admin/controlRoomSwitch', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../functions/utils/admin/controlRoomSwitch')>()),
  CONTROL_ROOM_ON: true,
  // Running a job by hand answers 404 to everyone while JOB_RUNS_ON is unset; set here, the sweep holds the guard behind it.
  JOB_RUNS_ON: true,
}))

type Handler = Parameters<typeof invoke>[0]

const modules = import.meta.glob('../../functions/api/admin/**/*.ts', { eager: true }) as Record<string, Record<string, unknown>>

/**
 * The handler files the media manager may pass, by path under functions/api/admin: part one's three, then the
 * newsletter page's three, its saved templates, its real Send and its schedule. The Send passes the same guard while
 * MAIL_PAGE_SEND_ON is set, as it ships, and answers 404 to everyone were it unset; the schedule likewise with
 * MAIL_LATER_ON. Since WS16 part 3, change F, the requests' handler: LCA's senders, the holder among them, read the
 * open requests and decline one there, while MAIL_ASK_ON is set, as it ships, and it answers 404 to everyone were it unset.
 */
const ALLOWED = [
  'mail/newsletter.ts', 'mail/newsletter/stop.ts', 'mail/newsletter/test.ts',
  'mail/newsletter/issue.ts', 'mail/newsletter/issue/start.ts', 'mail/newsletter/issue/send.ts', 'mail/newsletter/issue/schedule.ts', 'mail/newsletter/issues.ts',
  'mail/newsletter/templates.ts', 'mail/announce-requests.ts',
  // The Not delivered list (decision 107): the media manager reads it and may clear an address while the mail tools'
  // switch is on; off, both answer 404 to everyone. test/integration/not-delivered.test.ts holds who passes.
  'mail/not-delivered.ts', 'mail/not-delivered/clear.ts',
  // A letter to chosen people (decision 110): Group email's campaign files, under the newsletter's guard since then, held
  // to members picked by name and the holder's own letters. test/integration/media-manager-chosen-people.test.ts holds
  // what the holder may do there. Group email's own stop joins them, held to the holder's own letters.
  'campaigns.ts', 'campaigns/[id].ts', 'campaigns/[id]/stop.ts', 'campaigns/test.ts',
  // A letter to chosen people given a time (migration 0090): its time changed or stopped, under the same guard, and only
  // the holder's own letter; another person's answers 404. test/integration/campaign-send-later.test.ts holds it.
  'campaigns/[id]/schedule.ts',
  // A newsletter letter's picture: every writer of the letter, the holder among them, may add one while pictures are
  // switched on; off, it answers 404 to everyone. test/integration/letter-pictures.test.ts holds who passes.
  'mail/newsletter/picture.ts',
  // Moved by the letter pickers' names-only member search (decision 110): the holder finds members by name there, ids,
  // names and same-name hints alone, for the letter to chosen people it may write.
  // test/integration/mail-people-search.test.ts holds who passes.
  'mail/people-search.ts',
  // The sponsors (sponsors): the Media manager seat's holder manages them beside an LCA admin and the President seat's holder,
  // with the second sign-in step, and the sponsor logo upload and removal with them (requireSponsorManager).
  // test/integration/contracts/sponsor-managers.test.ts holds who passes.
  'site-settings/sponsors.ts', 'site-settings/sponsors/logo.ts',
  // Site photos (sitePhotos): the holder of the Media manager seat, the President seat's holder and an LCA admin manage the
  // site's photos, each with the second sign-in step, and everyone answers 404 while SITE_PHOTOS_ON is unset, as it ships.
  // test/integration/contracts/site-photos.test.ts holds who passes.
  'site-photos.ts', 'site-photos/files.ts',
]

const METHODS: Record<string, string> = { Get: 'GET', Post: 'POST', Put: 'PUT', Patch: 'PATCH', Delete: 'DELETE' }
const ID = 'sample-id'
/** The address params of every [id]-style segment; id is replaced with a real event's id in each case, so a refusal is the guard's and not a missing record's. */
const PARAMS = { id: ID, memberId: ID, newsId: ID, officerId: ID, gameId: ID, round: '1' }

/** Every method of every handler file outside ALLOWED, by file and method. */
const swept: Array<{ file: string; method: string; handler: Handler }> = []
for (const [path, mod] of Object.entries(modules)) {
  const file = path.replace('../../functions/api/admin/', '')
  if (ALLOWED.includes(file)) continue
  for (const [name, value] of Object.entries(mod)) {
    const method = METHODS[name.replace(/^onRequest/, '')]
    if (method && typeof value === 'function') swept.push({ file, method, handler: value as Handler })
  }
}

async function traces() {
  const count = async (sql: string) => (await env.DB.prepare(sql).first<{ n: number }>())!.n
  return {
    campaigns: await count('SELECT COUNT(*) AS n FROM email_campaigns'),
    recipients: await count('SELECT COUNT(*) AS n FROM email_campaign_recipients'),
    audit: await count('SELECT COUNT(*) AS n FROM admin_audit_log'),
    posts: await count('SELECT COUNT(*) AS n FROM lca_posts'),
    banners: await count('SELECT COUNT(*) AS n FROM site_announcements'),
    tournaments: await count('SELECT COUNT(*) AS n FROM tournaments'),
    registrations: await count('SELECT COUNT(*) AS n FROM registrations'),
    clubs: await count('SELECT COUNT(*) AS n FROM clubs'),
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
  flags.sender = 'resend'
  flags.plan = 'free'
  flags.complaintStops = true
  await env.DB.prepare(`DELETE FROM board_members WHERE id LIKE 'seat-%'`).run()
})

describe('the media manager\'s reach, swept over every handler of Admin', () => {
  it('finds the handler files, the newsletter\'s six among them, so a glob that finds nothing cannot pass', () => {
    const files = Object.keys(modules).map((p) => p.replace('../../functions/api/admin/', ''))
    for (const allowed of ALLOWED) expect(files).toContain(allowed)
    expect(files.filter((f) => !ALLOWED.includes(f)).length).toBeGreaterThanOrEqual(40)
    expect(swept.length).toBeGreaterThanOrEqual(60)
  })

  it('answers every method outside the newsletter\'s 403, the holder signed in with a second factor, with nothing written and nothing sent', async () => {
    const holder = await seedMember({ fullName: 'Player One' })
    await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [holder])
    const event = await seedTournament({ name: 'Sample Winter Open' })
    const before = await traces()
    const answers: string[] = []
    for (const { file, method, handler } of swept) {
      const options: InvokeOptions = { method, params: { ...PARAMS, id: event }, path: '/api/test?section=Open', as: holder, body: method === 'GET' || method === 'DELETE' ? undefined : {} }
      const res = await invoke(handler, options)
      if (res.status !== 403) answers.push(`${method} ${file}: ${res.status}`)
    }
    expect(answers).toEqual([])
    expect(await traces()).toEqual(before)
  })

  it('answers none of them 2xx for the holder with the constant unset, either', async () => {
    flags.listsOn = false
    const holder = await seedMember({ fullName: 'Player One' })
    await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [holder])
    const event = await seedTournament({ name: 'Sample Winter Open' })
    const before = await traces()
    const passed: string[] = []
    for (const { file, method, handler } of swept) {
      const options: InvokeOptions = { method, params: { ...PARAMS, id: event }, path: '/api/test?section=Open', as: holder, body: method === 'GET' || method === 'DELETE' ? undefined : {} }
      const res = await invoke(handler, options)
      if (res.status < 300 || res.status >= 500) passed.push(`${method} ${file}: ${res.status}`)
    }
    expect(passed).toEqual([])
    expect(await traces()).toEqual(before)
  })

  it('is not a sweep that refuses everyone: an LCA admin signed in with a second factor passes the same calls on many handlers', async () => {
    const admin = await seedAdmin()
    const event = await seedTournament({ name: 'Sample Winter Open' })
    let passed = 0
    for (const { method, handler } of swept) {
      if (method !== 'GET') continue
      const res = await invoke(handler, { method, params: { ...PARAMS, id: event }, path: '/api/test?section=Open', as: admin })
      if (res.status === 200) passed++
    }
    expect(passed).toBeGreaterThanOrEqual(10)
  })
})
