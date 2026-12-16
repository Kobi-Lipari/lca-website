// test/integration/newsletter-last-remove.test.ts
//
// Remove on "Your last newsletters" (DELETE /api/admin/mail/newsletter/issues),
// through the real handler, the real guard and removeLastIssue, on the D1
// database every integration test builds from the migrations:
// - (a) who may press it: an LCA admin and the president, the people who may
//   send the list, take one out; a plain member, a club rep and a person not
//   signed in get 403 or 401, nothing written and no row named; MAIL_PAGE_ON
//   unset answers 404 first;
// - (b) what a remove does: a letter never sent is deleted, with one activity
//   row; a sent letter and a send from the plain tab are only hidden, the send,
//   its counts and its letter kept; the list of last newsletters, read again,
//   no longer shows it and still shows the others;
// - (c) what it refuses, in words, with nothing written and no activity row: a
//   send that is sending, a send that starts between the read and the write,
//   an open letter that holds a time;
// - (d) a second press, and two presses at once: one takes, the other is 404,
//   and the activity log holds one row;
// - (e) a body that names both ids or neither, an id that is empty or not
//   text, and one that is not JSON: 400, nothing written;
// - (f) a removed one never comes back, however many sends follow: the list of
//   20 refills from older ones;
// - (g) ?kind=tournament works on its own list and never reaches a row of the
//   newsletter's, nor the other way about.
// Every name, address and word here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NEWSLETTER_LIST_ID, TOURNAMENTS_LIST_ID } from '../../domain/mail/lists'
import { onRequestDelete as issuesDelete, onRequestGet as issuesGet } from '../../functions/api/admin/mail/newsletter/issues'
import { LAST_GONE, LAST_SCHEDULED, LAST_SENDING } from '../../functions/utils/mail/issues'
import { seedAdmin, seedMember, seedPresident } from './factories'
import { invoke, resetHarness, type InvokeOptions } from './harness'

const flags = vi.hoisted(() => ({ pageOn: true, listsOn: true, tournamentsOn: true }))
vi.mock('../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_PAGE_ON() {
      return flags.pageOn
    },
    get MAIL_LISTS_ON() {
      return flags.listsOn
    },
    get MAIL_TOURNAMENTS_ON() {
      return flags.tournamentsOn
    },
  }
})

type Row = Record<string, unknown>
type Listed = { issueId: string | null; campaignId: string | null; state: string; subject: string }

const PATH = '/api/admin/mail/newsletter/issues'
const TOURNAMENT_PATH = `${PATH}?kind=tournament`
const LETTER = '<h2>Sample heading one</h2><p>Example words for a sample letter.</p>'
const BOTH_OR_NEITHER = 'Name one newsletter to remove: its letter, or its send.'

let seq = 0
const address = (name: string) => `${name}-${++seq}@last-remove.test.lca`

const remove = (as: string | undefined, body: unknown, opts: InvokeOptions = {}) => invoke(issuesDelete, { method: 'DELETE', as, body, path: PATH, ...opts })
const removeTournament = (as: string | undefined, body: unknown) => remove(as, body, { path: TOURNAMENT_PATH })
const listed = async (as: string, path = PATH) => (await (await invoke(issuesGet, { as, path })).json<{ issues: Listed[] }>()).issues
const ids = (issues: Listed[]) => issues.map((i) => i.issueId ?? i.campaignId)

const issueRow = async (id: string) => (await env.DB.prepare('SELECT * FROM newsletter_issues WHERE id = ?').bind(id).first<Row>()) ?? null
const campaignRow = async (id: string) => (await env.DB.prepare('SELECT * FROM email_campaigns WHERE id = ?').bind(id).first<Row>()) ?? null
const auditRows = async () => (await env.DB.prepare("SELECT * FROM admin_audit_log WHERE action = 'newsletter_removed' ORDER BY rowid").all<Row>()).results
const count = async (table: string) => (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())!.n

/** Every row of the three tables a remove could touch, to show that a call wrote nothing. */
async function tables() {
  const out: Record<string, Row[]> = {}
  for (const table of ['newsletter_issues', 'email_campaigns', 'email_campaign_recipients', 'admin_audit_log']) {
    out[table] = (await env.DB.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all<Row>()).results
  }
  return out
}

async function seedSend(opts: { id: string; listId?: string; by?: string | null; at?: string; status?: string; total?: number; subject?: string }) {
  await env.DB.prepare(
    `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, sent_count, status, created_by, created_at, list_id)
     VALUES (?, ?, '<p>Sample words sent from the plain tab.</p>', '{}', ?, ?, ?, ?, ?, ?)`,
  ).bind(
    opts.id, opts.subject ?? 'Sample newsletter one', opts.total ?? 3, opts.total ?? 3, opts.status ?? 'completed', opts.by ?? null,
    opts.at ?? '2026-11-02 15:00:00', opts.listId ?? NEWSLETTER_LIST_ID,
  ).run()
}

async function seedLetter(opts: { id: string; listId?: string; by?: string | null; month?: string; subject?: string; campaignId?: string | null; setAsideAt?: string | null; sendAt?: string | null; updatedAt?: string }) {
  await env.DB.prepare(
    `INSERT INTO newsletter_issues (id, list_id, month_label, subject, body_html, version, created_by, updated_by, updated_at, campaign_id, set_aside_at, send_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    opts.id, opts.listId ?? NEWSLETTER_LIST_ID, opts.month ?? 'November 2026', opts.subject ?? 'Sample subject one', LETTER, opts.by ?? null, opts.by ?? null,
    opts.updatedAt ?? '2026-11-01 15:00:00', opts.campaignId ?? null, opts.setAsideAt ?? null, opts.sendAt ?? null,
  ).run()
}

/** The people: an LCA admin, the president (an observer who holds the President seat), and a plain member. */
async function people() {
  const admin = await seedAdmin()
  const president = await seedMember({ fullName: 'Player Two', role: 'lca_observer', email: address('president') })
  await seedPresident(president)
  const plain = await seedMember({ fullName: 'Player Three', email: address('plain') })
  return { admin, president, plain }
}

beforeEach(async () => {
  resetHarness()
  Object.assign(flags, { pageOn: true, listsOn: true, tournamentsOn: true })
  await env.DB.prepare(`DELETE FROM board_seat_assignments`).run()
  await env.DB.prepare(`DELETE FROM board_members WHERE slug = 'president'`).run()
  for (const table of ['newsletter_issues', 'email_campaign_recipients', 'email_campaigns']) await env.DB.prepare(`DELETE FROM ${table}`).run()
  await env.DB.prepare(`DELETE FROM admin_audit_log WHERE action = 'newsletter_removed'`).run()
})

describe('who may remove one of the last newsletters', () => {
  it('lets an LCA admin take a letter never sent out of the list, and writes one activity row in the admin\'s name', async () => {
    const { admin } = await people()
    await seedLetter({ id: 'issue-aside', setAsideAt: '2026-11-03 10:00:00', subject: 'Sample subject one', month: 'November 2026' })
    const res = await remove(admin, { issueId: 'issue-aside' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ removed: 'deleted' })
    expect(await issueRow('issue-aside')).toBeNull()
    const [row, ...rest] = await auditRows()
    expect(rest).toEqual([])
    expect(row).toMatchObject({ actor_id: admin, action: 'newsletter_removed', target_member_id: null, target_label: 'Sample subject one' })
  })

  it('lets the president do the same', async () => {
    const { president } = await people()
    await seedSend({ id: 'campaign-one' })
    const res = await remove(president, { campaignId: 'campaign-one' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ removed: 'hidden' })
    expect((await auditRows()).map((r) => r.actor_id)).toEqual([president])
  })

  it('answers a plain member, a club rep and a tournament director 403 with no row named, and writes nothing', async () => {
    const { plain } = await people()
    const clubRep = await seedMember({ fullName: 'Player Four', role: 'club_rep', email: address('rep') })
    const director = await seedMember({ fullName: 'Player Five', role: 'tournament_director', email: address('director') })
    await seedLetter({ id: 'issue-aside', setAsideAt: '2026-11-03 10:00:00' })
    await seedSend({ id: 'campaign-one' })
    const before = await tables()
    for (const as of [plain, clubRep, director]) {
      for (const body of [{ issueId: 'issue-aside' }, { campaignId: 'campaign-one' }, { issueId: 'issue-nowhere' }]) {
        const res = await remove(as, body)
        expect(res.status, JSON.stringify(body)).toBe(403)
        const text = JSON.stringify(await res.json())
        expect(text).not.toContain('issue-aside')
        expect(text).not.toContain('campaign-one')
        expect(text).not.toContain('Sample')
      }
    }
    expect(await tables()).toEqual(before)
  })

  it('answers a person who is not signed in 401, and writes nothing', async () => {
    await people()
    await seedLetter({ id: 'issue-aside', setAsideAt: '2026-11-03 10:00:00' })
    const before = await tables()
    expect((await remove(undefined, { issueId: 'issue-aside' })).status).toBe(401)
    expect(await tables()).toEqual(before)
  })

  it('answers 404 with the page\'s own words first while MAIL_PAGE_ON is unset, before the guard and before anything is written', async () => {
    const { admin, plain } = await people()
    await seedLetter({ id: 'issue-aside', setAsideAt: '2026-11-03 10:00:00' })
    const before = await tables()
    flags.pageOn = false
    for (const as of [admin, plain, undefined]) {
      const res = await remove(as, { issueId: 'issue-aside' })
      expect(res.status).toBe(404)
      expect(await res.json()).toEqual({ error: 'Not found' })
    }
    expect(await tables()).toEqual(before)
  })
})

describe('what a remove does', () => {
  it('deletes a letter never sent, row and words gone, and leaves every other letter, send and recipient as they were', async () => {
    const { admin } = await people()
    await seedSend({ id: 'campaign-one' })
    await seedLetter({ id: 'issue-sent', campaignId: 'campaign-one' })
    await seedLetter({ id: 'issue-aside', setAsideAt: '2026-11-03 10:00:00' })
    await seedLetter({ id: 'issue-other', setAsideAt: '2026-11-04 10:00:00' })
    const before = await tables()
    expect((await remove(admin, { issueId: 'issue-aside' })).status).toBe(200)
    const after = await tables()
    expect(after.newsletter_issues).toEqual(before.newsletter_issues.filter((r) => r.id !== 'issue-aside'))
    expect(after.email_campaigns).toEqual(before.email_campaigns)
    expect(after.email_campaign_recipients).toEqual(before.email_campaign_recipients)
    const [row] = await auditRows()
    expect(JSON.parse(String(row.detail))).toEqual({ list: NEWSLETTER_LIST_ID, issueId: 'issue-aside', campaignId: null, month: 'November 2026', removed: 'deleted' })
  })

  it('hides a sent letter: the letter and its send stay, with their counts, only the send\'s hidden_at is set, and the list stops showing it', async () => {
    const { admin } = await people()
    await seedSend({ id: 'campaign-one', total: 7, subject: 'Sample sent newsletter', at: '2026-11-02 15:00:00' })
    await seedLetter({ id: 'issue-sent', campaignId: 'campaign-one', subject: 'Sample sent newsletter', month: 'October 2026' })
    await seedLetter({ id: 'issue-aside', setAsideAt: '2026-11-03 10:00:00' })
    await seedSend({ id: 'campaign-two', at: '2026-11-01 15:00:00' })
    expect(ids(await listed(admin))).toEqual(['issue-aside', 'issue-sent', 'campaign-two'])
    const issuesBefore = await count('newsletter_issues')
    const campaignsBefore = await count('email_campaigns')
    const letterBefore = await issueRow('issue-sent')
    const sendBefore = await campaignRow('campaign-one')
    expect(sendBefore?.hidden_at).toBeNull()

    const res = await remove(admin, { issueId: 'issue-sent' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ removed: 'hidden' })

    expect(await count('newsletter_issues')).toBe(issuesBefore)
    expect(await count('email_campaigns')).toBe(campaignsBefore)
    expect(await issueRow('issue-sent')).toEqual(letterBefore)
    const sendAfter = (await campaignRow('campaign-one'))!
    expect(String(sendAfter.hidden_at)).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
    expect({ ...sendAfter, hidden_at: null }).toEqual(sendBefore)
    expect((await campaignRow('campaign-two'))?.hidden_at).toBeNull()

    expect(ids(await listed(admin))).toEqual(['issue-aside', 'campaign-two'])
    const [row, ...rest] = await auditRows()
    expect(rest).toEqual([])
    expect(row).toMatchObject({ actor_id: admin, target_label: 'Sample sent newsletter' })
    expect(JSON.parse(String(row.detail))).toEqual({ list: NEWSLETTER_LIST_ID, issueId: 'issue-sent', campaignId: 'campaign-one', month: 'October 2026', removed: 'hidden' })
  })

  it('hides a send from the plain tab by its campaign id, with no letter behind it, and keeps its row and its recipients', async () => {
    const { admin } = await people()
    await seedSend({ id: 'campaign-one', subject: 'Sample plain send' })
    await env.DB.prepare(`INSERT INTO email_campaign_recipients (campaign_id, email, status) VALUES ('campaign-one', ?, 'sent')`).bind(address('reader')).run()
    const recipients = await count('email_campaign_recipients')
    expect(recipients).toBe(1)
    const res = await remove(admin, { campaignId: 'campaign-one' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ removed: 'hidden' })
    expect((await campaignRow('campaign-one'))?.hidden_at).not.toBeNull()
    expect(await count('email_campaign_recipients')).toBe(recipients)
    expect(await listed(admin)).toEqual([])
    const [row] = await auditRows()
    expect(JSON.parse(String(row.detail))).toEqual({ list: NEWSLETTER_LIST_ID, issueId: null, campaignId: 'campaign-one', month: '', removed: 'hidden' })
    expect(row.target_label).toBe('Sample plain send')
  })

  it('takes a send that failed, as it takes one that completed', async () => {
    const { admin } = await people()
    await seedSend({ id: 'campaign-one', status: 'failed' })
    expect((await remove(admin, { campaignId: 'campaign-one' })).status).toBe(200)
    expect((await campaignRow('campaign-one'))?.hidden_at).not.toBeNull()
  })

  it('writes the activity row\'s time as the database keeps every other, and the row reads back as the audit log\'s own', async () => {
    const { admin } = await people()
    await seedLetter({ id: 'issue-aside', setAsideAt: '2026-11-03 10:00:00' })
    await remove(admin, { issueId: 'issue-aside' })
    const [row] = await auditRows()
    expect(String(row.created_at)).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
    expect(row.actor_email).toBeTruthy()
    expect(String(row.id)).not.toBe('')
  })
})

describe('what it refuses, in words, with nothing written', () => {
  it('answers 409 with the words for a send that is still sending, by letter and by campaign, and leaves it listed', async () => {
    const { admin } = await people()
    await seedSend({ id: 'campaign-one', status: 'sending' })
    await seedLetter({ id: 'issue-sent', campaignId: 'campaign-one' })
    await seedSend({ id: 'campaign-two', status: 'sending', at: '2026-11-03 15:00:00' })
    const before = await tables()
    for (const body of [{ issueId: 'issue-sent' }, { campaignId: 'campaign-one' }, { campaignId: 'campaign-two' }]) {
      const res = await remove(admin, body)
      expect(res.status, JSON.stringify(body)).toBe(409)
      expect(await res.json()).toEqual({ error: LAST_SENDING })
    }
    expect(await tables()).toEqual(before)
    expect(await auditRows()).toEqual([])
    expect(ids(await listed(admin))).toEqual(['campaign-two', 'issue-sent'])
  })

  it('answers 409 with the words for an open letter that holds a time, and keeps the letter and its time', async () => {
    const { admin } = await people()
    await seedLetter({ id: 'issue-open', sendAt: '2026-12-10 15:00:00' })
    const before = await tables()
    const res = await remove(admin, { issueId: 'issue-open' })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: LAST_SCHEDULED })
    expect(await tables()).toEqual(before)
    expect((await issueRow('issue-open'))?.send_at).toBe('2026-12-10 15:00:00')
  })

  it('answers 409, and writes nothing, when the send starts between the read and the write', async () => {
    const { admin } = await people()
    await seedSend({ id: 'campaign-one' })
    await seedLetter({ id: 'issue-sent', campaignId: 'campaign-one' })
    // Another press, or the page's Send, lands between the remove's read and its write: the send is sending by then.
    const landsFirst = {
      prepare: (sql: string) => env.DB.prepare(sql),
      batch: async (statements: D1PreparedStatement[]) => {
        await env.DB.prepare(`UPDATE email_campaigns SET status = 'sending' WHERE id = 'campaign-one'`).run()
        return env.DB.batch(statements)
      },
      exec: (sql: string) => env.DB.exec(sql),
      dump: () => env.DB.dump(),
    } as unknown as D1Database
    const res = await remove(admin, { issueId: 'issue-sent' }, { env: { DB: landsFirst } })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: LAST_SENDING })
    expect((await campaignRow('campaign-one'))?.hidden_at).toBeNull()
    expect(await auditRows()).toEqual([])
  })

  it('answers 404 with the words for the open letter without a time, a row that is not there, and a saved template, and writes nothing', async () => {
    const { admin } = await people()
    await seedLetter({ id: 'issue-open' })
    await env.DB.prepare(
      `INSERT INTO newsletter_issues (id, list_id, month_label, subject, body_html, created_by, updated_by, set_aside_at, pinned_name, pinned_at)
       VALUES ('issue-template', ?1, '', '', ?2, ?3, ?3, '2026-11-03 10:00:00', 'Sample template', '2026-11-03 10:00:00')`,
    ).bind(NEWSLETTER_LIST_ID, LETTER, admin).run()
    const before = await tables()
    for (const body of [{ issueId: 'issue-open' }, { issueId: 'issue-template' }, { issueId: 'issue-nowhere' }, { campaignId: 'campaign-nowhere' }]) {
      const res = await remove(admin, body)
      expect(res.status, JSON.stringify(body)).toBe(404)
      expect(await res.json()).toEqual({ error: LAST_GONE })
    }
    expect(await tables()).toEqual(before)
  })

  it('says each refusal in plain words: no old name for US Chess, no 24-hour time, one or two sentences ending in a full stop', () => {
    const old = new RegExp(`${'US'}${'CF'}`, 'i')
    for (const text of [LAST_GONE, LAST_SENDING, LAST_SCHEDULED]) {
      expect(text).toMatch(/\.$/)
      expect(text).not.toMatch(old)
      expect(text).not.toMatch(/\b\d{1,2}:\d{2}\b/)
      expect(text.split(/(?<=\.)\s+/).length).toBeLessThanOrEqual(2)
    }
  })
})

describe('a second press, and two at once', () => {
  it('answers a second press 404, and the activity log keeps the one row', async () => {
    const { admin } = await people()
    await seedLetter({ id: 'issue-aside', setAsideAt: '2026-11-03 10:00:00' })
    await seedSend({ id: 'campaign-one' })
    await seedLetter({ id: 'issue-sent', campaignId: 'campaign-two' })
    await seedSend({ id: 'campaign-two', at: '2026-11-04 15:00:00' })
    for (const body of [{ issueId: 'issue-aside' }, { issueId: 'issue-sent' }, { campaignId: 'campaign-one' }]) {
      expect((await remove(admin, body)).status, JSON.stringify(body)).toBe(200)
      const again = await remove(admin, body)
      expect(again.status, JSON.stringify(body)).toBe(404)
      expect(await again.json()).toEqual({ error: LAST_GONE })
    }
    expect(await auditRows()).toHaveLength(3)
  })

  it('lets a second person, who had the same list open, find it already removed, in the first one\'s name only', async () => {
    const { admin, president } = await people()
    await seedSend({ id: 'campaign-one' })
    expect((await remove(admin, { campaignId: 'campaign-one' })).status).toBe(200)
    expect((await remove(president, { campaignId: 'campaign-one' })).status).toBe(404)
    expect((await auditRows()).map((r) => r.actor_id)).toEqual([admin])
  })

  it('takes one of two presses made at the same moment, by a hidden send or a deleted letter, and writes one activity row', async () => {
    const { admin, president } = await people()
    await seedSend({ id: 'campaign-one' })
    await seedLetter({ id: 'issue-aside', setAsideAt: '2026-11-03 10:00:00' })
    for (const body of [{ campaignId: 'campaign-one' }, { issueId: 'issue-aside' }]) {
      const both = await Promise.all([remove(admin, body), remove(president, body)])
      expect(both.map((r) => r.status).sort(), JSON.stringify(body)).toEqual([200, 404])
    }
    expect(await auditRows()).toHaveLength(2)
    expect(await issueRow('issue-aside')).toBeNull()
    expect((await campaignRow('campaign-one'))?.hidden_at).not.toBeNull()
  })
})

describe('a body the endpoint cannot read', () => {
  it('answers 400 for both ids, neither, an empty id and an id that is not text, naming the words, and writes nothing', async () => {
    const { admin } = await people()
    await seedLetter({ id: 'issue-aside', setAsideAt: '2026-11-03 10:00:00' })
    await seedSend({ id: 'campaign-one' })
    const before = await tables()
    for (const body of [{ issueId: 'issue-aside', campaignId: 'campaign-one' }, {}, { version: 1 }, { issueId: '' }, { campaignId: '' }, { issueId: 7 }, { campaignId: ['campaign-one'] }, { issueId: 'x'.repeat(65) }, [], null, 'issue-aside']) {
      const res = await remove(admin, body)
      expect(res.status, JSON.stringify(body)).toBe(400)
      const answer = await res.json<{ error: string; fields: Record<string, string> }>()
      expect(answer.error).toBe('Some fields are missing or not valid.')
      expect(Object.keys(answer.fields).length).toBeGreaterThan(0)
    }
    const both = await (await remove(admin, { issueId: 'issue-aside', campaignId: 'campaign-one' })).json<{ fields: Record<string, string> }>()
    expect(both.fields).toEqual({ body: BOTH_OR_NEITHER })
    expect(await tables()).toEqual(before)
  })

  it('answers 400 for a body that is not JSON, and for none at all, and writes nothing', async () => {
    const { admin } = await people()
    await seedLetter({ id: 'issue-aside', setAsideAt: '2026-11-03 10:00:00' })
    const before = await tables()
    for (const rawBody of ['{"issueId": ', 'issue-aside', '']) {
      const res = await invoke(issuesDelete, { method: 'DELETE', as: admin, path: PATH, rawBody })
      expect(res.status, rawBody).toBe(400)
    }
    expect(await tables()).toEqual(before)
  })

  it('reads a key beside the one id as nothing, and moves no column it does not own', async () => {
    const { admin } = await people()
    await seedSend({ id: 'campaign-one' })
    const before = await campaignRow('campaign-one')
    const res = await remove(admin, { campaignId: 'campaign-one', status: 'sending', hidden_at: null, subject: 'Sample changed', total_recipients: 99 })
    expect(res.status).toBe(200)
    expect({ ...(await campaignRow('campaign-one')), hidden_at: null }).toEqual(before)
  })
})

describe('a removed one never comes back', () => {
  it('stays off the list however many sends follow, and the 20 refill from older ones', async () => {
    const { admin } = await people()
    for (let n = 1; n <= 22; n++) await seedSend({ id: `campaign-${String(n).padStart(2, '0')}`, at: `2026-10-${String(n).padStart(2, '0')} 15:00:00` })
    const first = ids(await listed(admin))
    expect(first).toHaveLength(20)
    expect(first[0]).toBe('campaign-22')
    expect(first.at(-1)).toBe('campaign-03')

    expect((await remove(admin, { campaignId: 'campaign-22' })).status).toBe(200)
    const refilled = ids(await listed(admin))
    expect(refilled).toHaveLength(20)
    expect(refilled).not.toContain('campaign-22')
    expect(refilled[0]).toBe('campaign-21')
    expect(refilled.at(-1)).toBe('campaign-02')

    // More sends follow, and the removed one is still not among the 20 that are newest, nor would it be among older ones.
    await seedSend({ id: 'campaign-23', at: '2026-11-01 15:00:00' })
    await seedSend({ id: 'campaign-24', at: '2026-11-02 15:00:00' })
    const later = ids(await listed(admin))
    expect(later).toHaveLength(20)
    expect(later.slice(0, 2)).toEqual(['campaign-24', 'campaign-23'])
    expect(later).not.toContain('campaign-22')
    for (let n = 3; n <= 24; n++) {
      if (n === 22) continue
      await remove(admin, { campaignId: `campaign-${String(n).padStart(2, '0')}` })
    }
    // Every other send removed, the oldest two come in, and the one removed first is still not among them.
    expect(ids(await listed(admin))).toEqual(['campaign-02', 'campaign-01'])
  })

  it('stays off after the letter\'s own list is read by a person who may not remove, who reads the same list', async () => {
    const { admin, president } = await people()
    await seedSend({ id: 'campaign-one' })
    await seedSend({ id: 'campaign-two', at: '2026-11-03 15:00:00' })
    await remove(admin, { campaignId: 'campaign-one' })
    expect(ids(await listed(president))).toEqual(['campaign-two'])
  })

  it('does not list a letter deleted before it, and keeps the order of the rest, newest first, ties in a fixed order', async () => {
    const { admin } = await people()
    await seedLetter({ id: 'issue-a', setAsideAt: '2026-11-03 10:00:00' })
    await seedLetter({ id: 'issue-b', setAsideAt: '2026-11-03 10:00:00' })
    await seedLetter({ id: 'issue-c', setAsideAt: '2026-11-03 10:00:00' })
    const all = ids(await listed(admin))
    expect([...all].sort()).toEqual(['issue-a', 'issue-b', 'issue-c'])
    const gone = all[1]
    await remove(admin, { issueId: String(gone) })
    expect(ids(await listed(admin))).toEqual(all.filter((id) => id !== gone))
  })
})

describe('?kind=tournament, on its own list', () => {
  it('takes a tournament announcement\'s letter and send off the tournament list, and leaves the newsletter\'s list as it was', async () => {
    const { admin } = await people()
    await seedLetter({ id: 'issue-news', setAsideAt: '2026-11-03 10:00:00' })
    await seedSend({ id: 'campaign-news' })
    await seedLetter({ id: 'issue-tour', listId: TOURNAMENTS_LIST_ID, setAsideAt: '2026-11-04 10:00:00' })
    await seedSend({ id: 'campaign-tour', listId: TOURNAMENTS_LIST_ID, at: '2026-11-05 15:00:00' })
    expect(ids(await listed(admin, TOURNAMENT_PATH))).toEqual(['campaign-tour', 'issue-tour'])

    const deleted = await removeTournament(admin, { issueId: 'issue-tour' })
    expect([deleted.status, await deleted.json()]).toEqual([200, { removed: 'deleted' }])
    const hidden = await removeTournament(admin, { campaignId: 'campaign-tour' })
    expect([hidden.status, await hidden.json()]).toEqual([200, { removed: 'hidden' }])

    expect(ids(await listed(admin, TOURNAMENT_PATH))).toEqual([])
    expect(ids(await listed(admin))).toEqual(['issue-news', 'campaign-news'])
    expect(await issueRow('issue-news')).not.toBeNull()
    expect((await campaignRow('campaign-news'))?.hidden_at).toBeNull()
    const rows = await auditRows()
    expect(rows.map((r) => JSON.parse(String(r.detail)).list)).toEqual([TOURNAMENTS_LIST_ID, TOURNAMENTS_LIST_ID])
  })

  it('cannot remove a newsletter-list row, by letter or by send, and the newsletter\'s own endpoint cannot remove a tournament one', async () => {
    const { admin } = await people()
    await seedLetter({ id: 'issue-news', setAsideAt: '2026-11-03 10:00:00' })
    await seedSend({ id: 'campaign-news' })
    await seedLetter({ id: 'issue-tour', listId: TOURNAMENTS_LIST_ID, setAsideAt: '2026-11-04 10:00:00' })
    await seedSend({ id: 'campaign-tour', listId: TOURNAMENTS_LIST_ID })
    const before = await tables()
    for (const body of [{ issueId: 'issue-news' }, { campaignId: 'campaign-news' }]) {
      const res = await removeTournament(admin, body)
      expect(res.status, JSON.stringify(body)).toBe(404)
      expect(await res.json()).toEqual({ error: LAST_GONE })
    }
    for (const body of [{ issueId: 'issue-tour' }, { campaignId: 'campaign-tour' }]) {
      const res = await remove(admin, body)
      expect(res.status, JSON.stringify(body)).toBe(404)
      expect(await res.json()).toEqual({ error: LAST_GONE })
    }
    expect(await tables()).toEqual(before)
  })

  it('is 404 for the tournament kind while MAIL_TOURNAMENTS_ON is unset, 400 for a kind not known, and the guard still answers first', async () => {
    const { admin, plain } = await people()
    await seedLetter({ id: 'issue-tour', listId: TOURNAMENTS_LIST_ID, setAsideAt: '2026-11-04 10:00:00' })
    const before = await tables()
    flags.tournamentsOn = false
    expect((await removeTournament(admin, { issueId: 'issue-tour' })).status).toBe(404)
    flags.tournamentsOn = true
    expect((await remove(admin, { issueId: 'issue-tour' }, { path: `${PATH}?kind=bulletin` })).status).toBe(400)
    expect((await removeTournament(plain, { issueId: 'issue-tour' })).status).toBe(403)
    expect((await removeTournament(undefined, { issueId: 'issue-tour' })).status).toBe(401)
    expect(await tables()).toEqual(before)
  })
})
