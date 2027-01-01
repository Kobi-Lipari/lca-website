// test/integration/newsletter-later-worker.test.ts
//
// Sending the newsletter later, the scheduled-jobs worker's phase
// (ws16-sending-next.md, Part 1, rules 2, 7, 9, 13, 14, 17 to 20, 22, 26 and
// 27; decisions 56, 88, 90 and 91), through the worker's own five-minute
// run, functions/utils/mail/later.ts, the real batches and the real
// handlers, on the D1 database every integration test builds from the
// migrations. MAIL_LATER_ON and the mail module's other constants are read
// through getters on the mocked functions/utils/mail/switches, set before
// every case. Nothing here reaches an outside service: the harness stands in
// for the mail service, and every email "sent" lands in its outbox.
//
// - (a) one letter, sent once (rule 27): two phases at one version, a
//   person's Send racing the phase, and the sent body cleaned again.
// - (b) holds that make a draft (rules 13, 14, 17, 20, 22 and 7): each with
//   its reason, a moved version, one "not sent" row and one email to each
//   person who may send. Typed addresses are judged by the person who added
//   them, not by whoever gave the time last (decision 91).
// - (c) waiting (rules 9 and 18): the letter stays scheduled, the reason is
//   written once, the version is left alone.
// - (d) too late (rule 19): 6 hours and one minute past makes a draft.
// - (e) the run: nothing due writes no automation_runs row, and the phase
//   runs before the sweep in the same run.
// - (f) the page's own read and save (rule 19, server half).
// - (g) the worker down: a letter more than 6 hours past its time is a
//   draft to Start, Group email's tab, the Send's choice and a new time.
// Every name, address and word here is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { STARTER_IDS } from '../../domain/mail/letter'
import { NEWSLETTER_LIST_ID } from '../../domain/mail/lists'
import { HELD_WORDS, WAITING_WORDS } from '../../domain/mail/sendLater'
import { onRequestPost as newsletterPost } from '../../functions/api/admin/mail/newsletter'
import { onRequestGet as issueGet, onRequestPut as issuePut } from '../../functions/api/admin/mail/newsletter/issue'
import { onRequestPost as schedulePost } from '../../functions/api/admin/mail/newsletter/issue/schedule'
import { onRequestPost as sendPost } from '../../functions/api/admin/mail/newsletter/issue/send'
import { onRequestPost as startPost } from '../../functions/api/admin/mail/newsletter/issue/start'
import { MEDIA_MANAGER_SEAT } from '../../functions/utils/admin/mediaManager'
import { starterLetter } from '../../functions/utils/mail/issues'
import { LATER_JOB, sendDueLetter } from '../../functions/utils/mail/later'
import { cleanLetterHtml } from '../../functions/utils/mail/letterClean'
import { newsletterMailers } from '../../functions/utils/mail/listMailers'
import { clearSiteSettingsCache } from '../../functions/utils/siteSettingsRead'
import worker from '../../workers/daily-emails/src/index'
import { seedMember, seedPresident, seedSeat } from './factories'
import { emailOutbox, invoke, resetHarness } from './harness'
import { bindings } from './mailRuns'
import { FIVE_MINUTES } from './helpers/quietRun'

const flags = vi.hoisted(() => ({ pageOn: true, sendOn: true, listsOn: true, laterOn: true, sender: 'ses', plan: 'paid', complaintStops: true }))
vi.mock('../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_PAGE_ON() {
      return flags.pageOn
    },
    get MAIL_PAGE_SEND_ON() {
      return flags.sendOn
    },
    get MAIL_LISTS_ON() {
      return flags.listsOn
    },
    get MAIL_LATER_ON() {
      return flags.laterOn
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
  }
})

type Row = Record<string, unknown>

const MONTH = 'January 2027'
const SUBJECT = 'Sample subject one'
const LETTER = '<h2>Sample heading one</h2><p>Example words for a sample letter.</p>'
const HELD_SUBJECT = 'The newsletter was not sent'
/** Next year's January 4, a day always to come, so the schedule endpoint takes it; the case then moves send_at itself. */
const DAY = `${new Date().getUTCFullYear() + 1}-01-04`

let seq = 0
const address = (name: string) => `${name}-${++seq}@worker.test.lca`

/** One five-minute run of the worker: the scheduled newsletter, then the sweep. */
const fiveMinuteRun = (more: Partial<typeof bindings> = {}) => worker.scheduled(FIVE_MINUTES, { ...bindings, ...more })
/** The phase alone, as the run calls it once a letter is due. */
const phase = (more: Partial<typeof bindings> = {}) => sendDueLetter({ ...bindings, ...more })

const rowOf = async (id: string) => (await env.DB.prepare('SELECT * FROM newsletter_issues WHERE id = ?').bind(id).first<Row>())!
const campaigns = async () => (await env.DB.prepare('SELECT * FROM email_campaigns ORDER BY rowid').all<Row>()).results
const auditOf = async (action: string) =>
  (await env.DB.prepare('SELECT actor_id, target_label, detail FROM admin_audit_log WHERE action = ? ORDER BY rowid').bind(action).all<{ actor_id: string; target_label: string; detail: string }>()).results
const runs = async () => (await env.DB.prepare('SELECT job, outcome, sent_count, failed_count, detail FROM automation_runs ORDER BY id').all<Row>()).results
const heldMail = () => emailOutbox.filter((e) => e.subject === HELD_SUBJECT)
const letterMail = () => emailOutbox.filter((e) => e.subject === SUBJECT)

/** A letter saved and given a time through the page's own endpoints, then its time put `minutesAgo` in the past. */
async function scheduledLetter(as: string, opts: { minutesAgo?: number; bodyHtml?: string } = {}) {
  const body = { id: null, version: 0, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: opts.bodyHtml ?? LETTER }
  const saved = await invoke(issuePut, { method: 'PUT', as, body })
  expect(saved.status).toBe(200)
  const letter = await saved.json<{ id: string; version: number }>()
  const timed = await invoke(schedulePost, { method: 'POST', as, body: { issueId: letter.id, version: letter.version, day: DAY, time: '09:00' } })
  expect(timed.status).toBe(200)
  await env.DB.prepare(`UPDATE newsletter_issues SET send_at = strftime('%Y-%m-%d %H:%M:00', 'now', ?2) WHERE id = ?1`)
    .bind(letter.id, `-${opts.minutesAgo ?? 1} minutes`)
    .run()
  const row = await rowOf(letter.id)
  return { id: letter.id, version: Number(row.version), sendAt: String(row.send_at) }
}

/** A letter given a time by `adder` with one typed address, the time then changed by `mover`, and put a minute in the past. */
async function addedThenMoved(adder: string, mover: string) {
  const typed = address('typed')
  const body = { id: null, version: 0, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: LETTER }
  const letter = await (await invoke(issuePut, { method: 'PUT', as: adder, body })).json<{ id: string; version: number }>()
  const given = { issueId: letter.id, version: letter.version, day: DAY, time: '09:00', extraEmails: [typed] }
  expect((await invoke(schedulePost, { method: 'POST', as: adder, body: given })).status).toBe(200)
  const moved = await invoke(schedulePost, { method: 'POST', as: mover, body: { issueId: letter.id, version: letter.version + 1, day: DAY, time: '10:00' } })
  expect(moved.status).toBe(200)
  await env.DB.prepare(`UPDATE newsletter_issues SET send_at = strftime('%Y-%m-%d %H:%M:00', 'now', '-1 minutes') WHERE id = ?1`).bind(letter.id).run()
  const row = await rowOf(letter.id)
  return { id: letter.id, version: Number(row.version), sendAt: String(row.send_at), typed }
}

/** A newsletter campaign already on the list, `hoursBefore` its own time, that reached `sent` people. */
async function pastNewsletter(opts: { sendAt: string; hoursBefore: number; bodyHtml?: string; sent?: number; status?: string }) {
  await env.DB.prepare(
    `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, sent_count, created_by, status, list_id, created_at, completed_at)
     VALUES (?1, 'An earlier sample', ?2, ?3, ?4, ?4, NULL, ?5, ?6, datetime(?7, ?8), CASE WHEN ?5 = 'sending' THEN NULL ELSE datetime(?7, ?8, '+10 minutes') END)`,
  )
    .bind(`campaign-past-${++seq}`, opts.bodyHtml ?? '<p>Other sample words.</p>', JSON.stringify({ list: NEWSLETTER_LIST_ID }), opts.sent ?? 5, opts.status ?? 'completed', NEWSLETTER_LIST_ID, opts.sendAt, `-${opts.hoursBefore} hours`)
    .run()
}

/** The people seeded for a hold: the scheduler (an LCA admin), the president, the Media manager, and a plain member. */
async function people() {
  const admin = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: address('one') })
  const president = await seedMember({ fullName: 'Player Two', role: 'lca_observer', email: address('two') })
  await seedPresident(president)
  const media = await seedMember({ fullName: 'Player Three', role: 'lca_observer', email: address('three') })
  await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [media])
  const member = await seedMember({ fullName: 'Player Four', email: address('four') })
  const emailOf = async (id: string) => (await env.DB.prepare('SELECT email FROM members WHERE id = ?').bind(id).first<{ email: string }>())!.email
  return { admin, president, media, member, emailOf }
}

/** A letter that was held: a draft again, its version moved once, its reason written, and one "not sent" row in the scheduler's name. */
async function expectHeld(letter: { id: string; version: number }, reason: string, scheduler: string | null) {
  const row = await rowOf(letter.id)
  for (const column of ['send_at', 'scheduled_by', 'scheduled_at', 'link_check', 'campaign_id']) expect(row[column], column).toBeNull()
  expect(row.held_reason).toBe(reason)
  expect(row.version).toBe(letter.version + 1)
  const logged = await auditOf('newsletter_held')
  if (scheduler === null) return expect(logged).toEqual([])
  expect(logged).toHaveLength(1)
  expect(logged[0].actor_id).toBe(scheduler)
  expect(JSON.parse(logged[0].detail)).toMatchObject({ month: MONTH, reason })
}

beforeEach(async () => {
  resetHarness()
  Object.assign(flags, { pageOn: true, sendOn: true, listsOn: true, laterOn: true, sender: 'ses', plan: 'paid', complaintStops: true })
  for (const table of ['newsletter_issues', 'email_campaign_recipients', 'email_campaigns', 'mail_list_choices', 'mail_contacts', 'mail_do_not_send', 'admin_audit_log', 'automation_runs']) {
    await env.DB.prepare(`DELETE FROM ${table}`).run()
  }
  await env.DB.prepare(`DELETE FROM board_seat_assignments`).run()
  await env.DB.prepare(`DELETE FROM board_members WHERE id LIKE 'seat-%'`).run()
  // Earlier cases' admins are made plain members, so the people told of a hold are this case's own.
  await env.DB.prepare(`UPDATE members SET role = 'member' WHERE role = 'lca_admin'`).run()
  await seedMember({ fullName: 'Player Nine', email: address('reader') })
})

describe('(a) one letter, sent once', () => {
  it('two phases at one version make one campaign', async () => {
    const { admin } = await people()
    const letter = await scheduledLetter(admin)
    const both = await Promise.all([phase(), phase()])
    expect(both.map((r) => r.letter.kind).sort()).toEqual(['lost', 'started'])
    expect(await campaigns()).toHaveLength(1)
    expect((await rowOf(letter.id)).campaign_id).toBe((await campaigns())[0].id)
    const sent = await auditOf('group_email_sent')
    expect(sent).toHaveLength(1)
    expect(sent[0].actor_id).toBe(admin)
    const detail = JSON.parse(sent[0].detail)
    // Who saved it last, by member id alone, as a row sent by hand carries ids and counts and no name.
    expect(detail).toMatchObject({ by: 'schedule', month: MONTH, savedBy: admin, sendAt: letter.sendAt })
    expect(sent[0].detail).not.toContain('Player One')
  })

  it('a person\'s Send racing the phase makes one campaign', async () => {
    const { admin } = await people()
    const letter = await scheduledLetter(admin)
    const [ran, hand] = await Promise.all([phase(), invoke(sendPost, { method: 'POST', as: admin, body: { issueId: letter.id, version: letter.version } })])
    expect(await campaigns()).toHaveLength(1)
    // Whichever marked first sent it; the other was told, and made nothing.
    if (ran.letter.kind === 'started') expect(hand.status).toBe(409)
    else expect(hand.status).toBe(201)
  })

  it('cleaning a sent body again returns it unchanged', async () => {
    const { admin } = await people()
    await scheduledLetter(admin, { bodyHtml: '<h2>Sample heading one</h2><p>Example <strong>words</strong>&nbsp;for a <a href="https://example.org/a">sample</a> letter.</p><ul><li>One</li></ul>' })
    expect((await phase()).letter.kind).toBe('started')
    const body = String((await campaigns())[0].body_html)
    expect(await cleanLetterHtml(body)).toBe(body)
  })

  it('sends to the choice stored with the time, in the scheduler\'s name, and empties the time', async () => {
    const { admin } = await people()
    const letter = await scheduledLetter(admin)
    const report = await phase()
    expect(report).toMatchObject({ outcome: 'ok', letter: { kind: 'started' } })
    const campaign = (await campaigns())[0]
    expect(campaign.created_by).toBe(admin)
    expect(JSON.parse(String(campaign.filter_json))).toMatchObject({ look: 'navy', month: MONTH, sendAt: letter.sendAt })
    const row = await rowOf(letter.id)
    for (const column of ['send_at', 'scheduled_by', 'scheduled_at', 'link_check', 'held_reason', 'send_choice']) expect(row[column], column).toBeNull()
    expect(heldMail()).toEqual([])
  })
})

describe('(b) holds that make a draft', () => {
  it('an unchanged letter is held and becomes a draft with its reason, and the held email goes to each sender once', async () => {
    const { admin, president, media, member, emailOf } = await people()
    const letter = await scheduledLetter(admin, { minutesAgo: 2 })
    // The last newsletter that reached anyone, a day before, held the same words.
    await pastNewsletter({ sendAt: letter.sendAt, hoursBefore: 24 * 30, bodyHtml: `${LETTER}\n<p></p>` })

    // Two phases at one version both reach the hold; one takes it and the other loses on version.
    const both = await Promise.all([phase(), phase()])
    expect(both.map((r) => r.letter.kind).sort()).toEqual(['held', 'lost'])
    await fiveMinuteRun()
    await expectHeld(letter, HELD_WORDS.unchanged, admin)
    expect(await campaigns()).toHaveLength(1)

    const told = heldMail()
    const expected = (await newsletterMailers(env.DB, true)).map((m) => m.email).sort()
    expect(told.map((e) => e.to).sort()).toEqual(expected)
    const to = told.map((e) => e.to)
    const addresses = await Promise.all([admin, president, media].map(emailOf))
    for (const one of addresses) expect(to.filter((t) => t === one), one).toHaveLength(1)
    expect(to).not.toContain(await emailOf(member))

    const words = told[0]
    expect(words.html).toContain('The newsletter for January 2027 was due on ')
    expect(words.text).toMatch(/was due on (Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), [A-Z][a-z]+ \d{1,2}, \d{4} at \d{1,2}:\d{2} (AM|PM)\./)
    expect(words.text).toContain(HELD_WORDS.unchanged)
    expect(words.text).toContain('It is back as a draft on the Newsletter page')
    expect(words.text).toContain('https://www.louisianachess.org/admin/newsletter')
    // The hold came from the two phases called directly; the run after them found nothing due and recorded nothing.
    expect(await runs()).toEqual([])
  })

  it('holds a letter whose words are a built-in starter untouched, its own Start\'s words, or nothing', async () => {
    const { admin } = await people()
    for (const body of [starterLetter(STARTER_IDS[1]), '<p></p>']) {
      const letter = await scheduledLetter(admin)
      await env.DB.prepare('UPDATE newsletter_issues SET body_html = ? WHERE id = ?').bind(body, letter.id).run()
      expect((await phase()).letter).toMatchObject({ kind: 'held', cause: 'unchanged' })
      await env.DB.prepare('DELETE FROM newsletter_issues').run()
    }
    const letter = await scheduledLetter(admin)
    const { wordsHash } = await import('../../domain/mail/sendLater')
    await env.DB.prepare('UPDATE newsletter_issues SET started_words_hash = ? WHERE id = ?').bind(await wordsHash(LETTER), letter.id).run()
    expect((await phase()).letter).toMatchObject({ kind: 'held', cause: 'unchanged' })
  })

  it('holds a letter with no subject', async () => {
    const { admin } = await people()
    const letter = await scheduledLetter(admin)
    await env.DB.prepare(`UPDATE newsletter_issues SET subject = '' WHERE id = ?`).bind(letter.id).run()
    await fiveMinuteRun()
    await expectHeld(letter, HELD_WORDS.noSubject, admin)
  })

  it('a scheduler whose LCA admin role was removed is held', async () => {
    const { admin } = await people()
    const letter = await scheduledLetter(admin)
    await env.DB.prepare(`UPDATE members SET role = 'member' WHERE id = ?`).bind(admin).run()
    await fiveMinuteRun()
    await expectHeld(letter, HELD_WORDS.schedulerMayNotSend, admin)
    expect(await campaigns()).toEqual([])
    // The person who scheduled it is no longer told: only those who may send now are.
    expect(heldMail().map((e) => e.to).sort()).toEqual((await newsletterMailers(env.DB, true)).map((m) => m.email).sort())
  })

  it('holds a letter whose scheduler\'s account is gone, with no activity row to name, and still tells everyone who may send', async () => {
    const { admin } = await people()
    const letter = await scheduledLetter(admin)
    await env.DB.prepare('UPDATE newsletter_issues SET scheduled_by = NULL WHERE id = ?').bind(letter.id).run()
    await fiveMinuteRun()
    await expectHeld(letter, HELD_WORDS.schedulerGone, null)
    expect(heldMail().length).toBeGreaterThanOrEqual(2)
  })

  it('holds a letter whose typed addresses were stored without anyone named as adding them (rule 22)', async () => {
    const { media } = await people()
    const letter = await scheduledLetter(media)
    await env.DB.prepare(`UPDATE newsletter_issues SET send_choice = ? WHERE id = ?`).bind(JSON.stringify({ alsoEnded: false, extras: ['first.sample@example.org'] }), letter.id).run()
    await fiveMinuteRun()
    await expectHeld(letter, HELD_WORDS.extrasNotAllowed, media)
  })

  it('sends a letter whose time the media manager changed to the typed addresses an LCA admin added', async () => {
    const { admin, media } = await people()
    const letter = await addedThenMoved(admin, media)
    const report = await phase()
    expect(report.letter).toMatchObject({ kind: 'started' })
    const campaign = (await campaigns())[0]
    expect(campaign.created_by).toBe(media)
    const to = (await env.DB.prepare('SELECT email FROM email_campaign_recipients WHERE campaign_id = ?').bind(campaign.id).all<{ email: string }>()).results.map((r) => r.email)
    expect(to).toContain(letter.typed)
    const sent = await auditOf('group_email_sent')
    expect(sent[0].actor_id).toBe(media)
    expect(JSON.parse(sent[0].detail)).toMatchObject({ by: 'schedule', extrasBy: admin, sendAt: letter.sendAt })
  })

  it('holds that letter once the LCA admin who added the addresses is no longer one, in words about that person', async () => {
    const { admin, media } = await people()
    const letter = await addedThenMoved(admin, media)
    await env.DB.prepare(`UPDATE members SET role = 'member' WHERE id = ?`).bind(admin).run()
    await fiveMinuteRun()
    // The activity row is in the name of the media manager, who scheduled it last; the words speak of the one who added them.
    await expectHeld(letter, HELD_WORDS.extrasNotAllowed, media)
    expect(HELD_WORDS.extrasNotAllowed).toContain('the person who added them is no longer an LCA admin or the president')
    expect(await campaigns()).toEqual([])
  })

  it('holds a letter nobody on the list would get', async () => {
    const { admin } = await people()
    const letter = await scheduledLetter(admin)
    await env.DB.prepare(`INSERT OR IGNORE INTO mail_do_not_send (address, reason, detail) SELECT lower(email), 'bounce', 'General' FROM members`).run()
    await fiveMinuteRun()
    await expectHeld(letter, HELD_WORDS.nobody, admin)
  })

  it('holds a letter too large to send as one email, by the limit the hand Send applies', async () => {
    const { admin } = await people()
    const letter = await scheduledLetter(admin)
    const big = `<h2>Sample heading one</h2><p>${'Example words for a sample letter. '.repeat(3200)}</p>`
    await env.DB.prepare('UPDATE newsletter_issues SET body_html = ? WHERE id = ?').bind(big, letter.id).run()
    const hand = await invoke(sendPost, { method: 'POST', as: admin, body: { issueId: letter.id, version: letter.version } })
    expect(hand.status).toBe(413)
    await fiveMinuteRun()
    await expectHeld(letter, HELD_WORDS.tooLarge, admin)
  })

  it('another newsletter 3 hours before the time holds it', async () => {
    const { admin } = await people()
    const letter = await scheduledLetter(admin)
    await pastNewsletter({ sendAt: letter.sendAt, hoursBefore: 3 })
    await fiveMinuteRun()
    await expectHeld(letter, HELD_WORDS.recent, admin)
    expect(await campaigns()).toHaveLength(1)
  })

  it('sends nothing and tells nobody when the hold loses to a "Do not send it" made after the read', async () => {
    const { admin } = await people()
    const letter = await scheduledLetter(admin)
    await env.DB.prepare(`UPDATE newsletter_issues SET subject = '' WHERE id = ?`).bind(letter.id).run()
    // The person's write lands first: the version the phase will read is the one before it.
    const real = bindings.DB
    let moved = false
    const racing = new Proxy(real, {
      get(target, name) {
        if (name === 'batch' && !moved) {
          return async (statements: D1PreparedStatement[]) => {
            moved = true
            await real.prepare('UPDATE newsletter_issues SET send_at = NULL, version = version + 1 WHERE id = ?').bind(letter.id).run()
            return real.batch(statements)
          }
        }
        const value = Reflect.get(target, name)
        return typeof value === 'function' ? value.bind(target) : value
      },
    })
    expect((await phase({ DB: racing as D1Database })).letter).toEqual({ kind: 'lost' })
    expect(await auditOf('newsletter_held')).toEqual([])
    expect(heldMail()).toEqual([])
    expect((await rowOf(letter.id)).held_reason).toBeNull()
  })
})

describe('(c) waiting', () => {
  /** Two phases over a letter while another newsletter on the list is still sending: each waits, the version unmoved. */
  async function waitsTwice(letter: { id: string; version: number; sendAt: string }) {
    for (let run = 0; run < 2; run++) {
      expect((await phase()).letter).toEqual({ kind: 'waiting', words: WAITING_WORDS.sending })
      const row = await rowOf(letter.id)
      expect(row.version).toBe(letter.version)
      expect(row.send_at).toBe(letter.sendAt)
      expect(row.held_reason).toBe(WAITING_WORDS.sending)
    }
    expect(await campaigns()).toHaveLength(1)
    expect(heldMail()).toEqual([])
    expect(await auditOf('newsletter_held')).toEqual([])
  }

  it('a campaign still sending keeps it scheduled with a waiting reason and version unchanged across two runs', async () => {
    const { admin } = await people()
    const letter = await scheduledLetter(admin)
    // Started an hour before the time and has already reached people: still sending, so the letter waits (rule 18).
    await pastNewsletter({ sendAt: letter.sendAt, hoursBefore: 1, sent: 5, status: 'sending' })
    await waitsTwice(letter)
    // Once it has gone, it reached people in the 12 hours before the time, so the letter is held (rule 7).
    await env.DB.prepare(`UPDATE email_campaigns SET status = 'completed', completed_at = datetime('now')`).run()
    expect((await phase()).letter).toMatchObject({ kind: 'held', cause: 'recent' })
  })

  it('a campaign 30 hours old still sending keeps it scheduled too', async () => {
    const { admin } = await people()
    const letter = await scheduledLetter(admin)
    await pastNewsletter({ sendAt: letter.sendAt, hoursBefore: 30, sent: 5, status: 'sending' })
    await waitsTwice(letter)
  })

  it('waits with the link key missing or not the one it was scheduled with, and goes once the key fits', async () => {
    const { admin } = await people()
    const letter = await scheduledLetter(admin)
    expect((await phase({ MAIL_LINK_SECRET: undefined })).letter).toEqual({ kind: 'waiting', words: WAITING_WORDS.keyMissing })
    expect((await phase({ MAIL_LINK_SECRET: 'another-made-up-key-0043' })).letter).toEqual({ kind: 'waiting', words: WAITING_WORDS.keyDiffers })
    expect((await rowOf(letter.id)).version).toBe(letter.version)
    expect((await phase()).letter.kind).toBe('started')
  })
})

describe('(d) too late', () => {
  it('6 hours and one minute past makes a draft', async () => {
    const { admin } = await people()
    const letter = await scheduledLetter(admin, { minutesAgo: 6 * 60 + 1 })
    await fiveMinuteRun()
    await expectHeld(letter, HELD_WORDS.tooLate, admin)
    expect(await campaigns()).toEqual([])
    expect(heldMail().length).toBeGreaterThanOrEqual(1)
  })

  it('5 hours and 59 minutes past still sends', async () => {
    const { admin } = await people()
    await scheduledLetter(admin, { minutesAgo: 5 * 60 + 59 })
    expect((await phase()).letter.kind).toBe('started')
  })
})

describe('(d) too late, with email paused in between', () => {
  /** The pause's own line in the activity log, as Site settings writes it, `hoursAgo` hours ago. */
  const paused = async (to: 'On' | 'Off', hoursAgo: number) => {
    await env.DB.prepare(`INSERT OR REPLACE INTO site_settings (key, value, updated_at) VALUES ('setting.emailPaused', ?, datetime('now', ?))`).bind(JSON.stringify({ value: to.toLowerCase(), events: [] }), `-${hoursAgo} hours`).run()
    clearSiteSettingsCache()
    await env.DB.prepare(`INSERT INTO admin_audit_log (id, actor_id, action, target_label, detail, created_at) VALUES (?, NULL, 'site_setting_set', 'Pause', ?, datetime('now', ?))`)
      .bind(`pause-${++seq}`, JSON.stringify({ setting: 'emailPaused', from: to === 'On' ? 'Off' : 'On', to, events: [], reason: null }), `-${hoursAgo} hours`).run()
  }
  afterEach(async () => {
    await env.DB.prepare(`DELETE FROM site_settings WHERE key = 'setting.emailPaused'`).run()
    clearSiteSettingsCache()
  })

  it('a letter the pause held past the 6 hours is still scheduled to the page and closed to a save, and goes', async () => {
    const { admin } = await people()
    const letter = await scheduledLetter(admin, { minutesAgo: 20 * 60 })
    await paused('On', 21)
    await paused('Off', 1)
    const page = await (await invoke(issueGet, { as: admin })).json<{ later: { status: string } }>()
    expect(page.later.status).toBe('not_sent_yet')
    const save = await invoke(issuePut, { method: 'PUT', as: admin, body: { id: letter.id, version: letter.version, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: '<p>Changed words.</p>' } })
    expect(save.status).toBe(409)
    expect((await phase()).letter.kind).not.toBe('held')
  })

  it('one more than 6 unpaused hours late is a draft again', async () => {
    const { admin } = await people()
    const letter = await scheduledLetter(admin, { minutesAgo: 9 * 60 })
    await paused('On', 3)
    await paused('Off', 1)
    expect((await phase()).letter).toMatchObject({ kind: 'held', cause: 'tooLate' })
    await expectHeld(letter, HELD_WORDS.tooLate, admin)
  })
})

describe('(e) the run', () => {
  it('a run with nothing due writes no automation_runs row', async () => {
    const { admin } = await people()
    await fiveMinuteRun()
    const letter = await scheduledLetter(admin)
    await env.DB.prepare(`UPDATE newsletter_issues SET send_at = strftime('%Y-%m-%d %H:%M:00', 'now', '+30 minutes') WHERE id = ?`).bind(letter.id).run()
    await fiveMinuteRun()
    expect(await runs()).toEqual([])
    expect((await rowOf(letter.id)).version).toBe(letter.version)
  })

  it('writes nothing at all while sending later is switched off', async () => {
    const { admin } = await people()
    const letter = await scheduledLetter(admin)
    flags.laterOn = false
    await fiveMinuteRun()
    expect(await runs()).toEqual([])
    expect(await campaigns()).toEqual([])
    expect((await rowOf(letter.id)).send_at).toBe(letter.sendAt)
  })

  it('the phase runs before the sweep in the same run', async () => {
    const { admin } = await people()
    await scheduledLetter(admin)
    // One person on the list, so the sweep's gap between sends does not run the case long.
    await env.DB.prepare(`INSERT OR IGNORE INTO mail_do_not_send (address, reason, detail) SELECT lower(email), 'bounce', 'General' FROM members WHERE id <> ?`).bind(admin).run()
    await fiveMinuteRun()
    const [campaign] = await campaigns()
    expect(campaign).toBeDefined()
    // The sweep in the same run sent it: the letter reached the list within this one run.
    expect(Number(campaign.sent_count)).toBeGreaterThan(0)
    expect(letterMail().length).toBe(Number(campaign.sent_count))
    expect(await runs()).toEqual([{ job: LATER_JOB, outcome: 'ok', sent_count: null, failed_count: null, detail: expect.stringContaining('started') }])
  })
})

describe('(g) the worker down: a letter 7 hours past its time is a draft everywhere', () => {
  /** A letter given a time that came 7 hours ago, which no worker held. */
  async function stale() {
    const { admin } = await people()
    const letter = await scheduledLetter(admin, { minutesAgo: 7 * 60 })
    return { admin, letter }
  }

  it('lets a Start set it aside, its time emptied, and start the new letter', async () => {
    const { admin, letter } = await stale()
    const res = await invoke(startPost, { method: 'POST', as: admin, body: { from: 'monthly', monthLabel: 'February 2027' } })
    expect(res.status).toBe(201)
    const old = await rowOf(letter.id)
    expect(old.set_aside_at).not.toBeNull()
    for (const column of ['send_at', 'scheduled_by', 'scheduled_at', 'link_check', 'held_reason', 'send_choice']) expect(old[column], column).toBeNull()
  })

  it('lets Group email\'s tab send its plain newsletter', async () => {
    const { admin } = await stale()
    const res = await invoke(newsletterPost, { method: 'POST', as: admin, body: { subject: 'Sample subject two', bodyHtml: '<p>Sample words.</p>' } })
    expect(res.status).toBe(201)
  })

  it('lets a Send choose who gets it, not refused as scheduled', async () => {
    const { admin, letter } = await stale()
    const res = await invoke(sendPost, { method: 'POST', as: admin, body: { issueId: letter.id, version: letter.version, alsoEnded: true, countOnly: true } })
    expect(res.status).toBe(200)
  })

  it('lets a new time be set', async () => {
    const { admin, letter } = await stale()
    const res = await invoke(schedulePost, { method: 'POST', as: admin, body: { issueId: letter.id, version: letter.version, day: DAY, time: '10:00' } })
    expect(res.status).toBe(200)
  })
})

describe('(f) the page\'s own read and save', () => {
  it('reads a letter 15 minutes past its time as not sent yet, with the reason, and one 6 hours past as a draft that may be saved', async () => {
    const { admin } = await people()
    const letter = await scheduledLetter(admin, { minutesAgo: 16 })
    type Later = { status: string; schedule: unknown; heldReason: string | null }
    const read = async () => (await (await invoke(issueGet, { as: admin })).json<{ later: Later }>()).later

    expect(await read()).toMatchObject({ status: 'not_sent_yet', heldReason: WAITING_WORDS.notPickedUp, schedule: { sendAt: letter.sendAt } })
    await env.DB.prepare('UPDATE newsletter_issues SET held_reason = ? WHERE id = ?').bind(WAITING_WORDS.sending, letter.id).run()
    expect(await read()).toMatchObject({ status: 'not_sent_yet', heldReason: WAITING_WORDS.sending })

    const save = { id: letter.id, version: letter.version, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: `${LETTER}<p>More.</p>` }
    expect((await invoke(issuePut, { method: 'PUT', as: admin, body: save })).status).toBe(409)

    await env.DB.prepare(`UPDATE newsletter_issues SET send_at = strftime('%Y-%m-%d %H:%M:00', 'now', '-361 minutes') WHERE id = ?`).bind(letter.id).run()
    expect(await read()).toEqual(expect.objectContaining({ status: 'draft', schedule: null, heldReason: HELD_WORDS.tooLate }))
    expect((await invoke(issuePut, { method: 'PUT', as: admin, body: save })).status).toBe(200)

    await env.DB.prepare(`UPDATE newsletter_issues SET send_at = strftime('%Y-%m-%d %H:%M:00', 'now', '+2 days') WHERE id = ?`).bind(letter.id).run()
    expect(await read()).toMatchObject({ status: 'scheduled', heldReason: WAITING_WORDS.sending })
  })
})
