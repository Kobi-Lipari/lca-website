// test/unit/newsletter-remove-last-rules.test.ts
//
// The decision rule of removeLastIssue (functions/utils/mail/issues.ts), the
// one rule behind the page's Remove on "Your last newsletters", run on a real
// SQLite database built from the migrations (a thin D1 stand-in over node:sqlite,
// foreign keys on as on D1), so the rule's own SQL is what is tested:
// - a letter never sent (set aside) is deleted, its row gone;
// - a sent letter and a send from the plain tab are hidden (hidden_at set) and
//   nothing else changes, the send and its counts kept;
// - a send that is sending, and an open letter that holds a time, are refused
//   in words, nothing written, no activity row;
// - the open letter without a time, a saved template, a row of another list and
//   a row that is not there are not found, nothing written;
// - a second press is not found and writes no second activity row;
// - each remove that takes writes one newsletter_removed row in the member's
//   name, with the subject (or the month) and the detail the audit log reads;
// - lastIssues never lists a hidden send again, and refills from older ones.
// Who may press Remove is the endpoint's guard, held in
// test/integration/newsletter-last-remove.test.ts.
//
// Every name, address and word here is made up.
import type { DatabaseSync, SQLInputValue } from 'node:sqlite'
import { beforeEach, describe, expect, it } from 'vitest'
import { LAST_GONE, LAST_SCHEDULED, LAST_SENDING, lastIssues, removeLastIssue } from '../../functions/utils/mail/issues'
import { openMigratedDb } from './helpers/sqlite'

type Row = Record<string, unknown>
const NEWSLETTER = 'lca-newsletter'
const TOURNAMENTS = 'lca-tournaments'

/** The part of D1 the rule uses: prepare, bind, first, all and an atomic batch, over one SQLite connection. */
function d1(db: DatabaseSync): D1Database {
  const statement = (sql: string, args: SQLInputValue[] = []) => ({
    bind: (...next: SQLInputValue[]) => statement(sql, next),
    first: async () => (db.prepare(sql).get(...args) as Row | undefined) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) as Row[] }),
    run: () => {
      const r = db.prepare(sql).run(...args)
      return { meta: { changes: Number(r.changes) } }
    },
  })
  return {
    prepare: (sql: string) => statement(sql),
    batch: async (statements: Array<ReturnType<typeof statement>>) => {
      db.exec('BEGIN')
      try {
        const out = statements.map((s) => s.run())
        db.exec('COMMIT')
        return out
      } catch (err) {
        db.exec('ROLLBACK')
        throw err
      }
    },
  } as unknown as D1Database
}

let db: DatabaseSync
let d1db: D1Database
const all = (sql: string, ...args: SQLInputValue[]) => db.prepare(sql).all(...args) as Row[]
const audit = () => all("SELECT * FROM admin_audit_log WHERE action = 'newsletter_removed' ORDER BY rowid")
const issue = (id: string) => all('SELECT * FROM newsletter_issues WHERE id = ?', id)[0]
const campaign = (id: string) => all('SELECT * FROM email_campaigns WHERE id = ?', id)[0]
const remove = (ref: { issueId: string } | { campaignId: string }, listId = NEWSLETTER, by = 'mem-sample-one') => removeLastIssue(d1db, { listId, ref, by })

function seedCampaign(id: string, over: { listId?: string; status?: string; subject?: string; at?: string } = {}) {
  db.prepare(
    `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, sent_count, status, created_by, created_at, list_id)
     VALUES (?, ?, '<p>Sample words.</p>', '{}', 3, 3, ?, 'mem-sample-one', ?, ?)`,
  ).run(id, over.subject ?? 'Sample newsletter one', over.status ?? 'completed', over.at ?? '2026-11-02 15:00:00', over.listId ?? NEWSLETTER)
}
function seedLetter(id: string, over: { listId?: string; campaignId?: string | null; setAsideAt?: string | null; sendAt?: string | null; pinned?: boolean; subject?: string; month?: string; updatedAt?: string } = {}) {
  db.prepare(
    `INSERT INTO newsletter_issues (id, list_id, month_label, subject, body_html, version, created_by, updated_by, updated_at, campaign_id, set_aside_at, send_at, pinned_name, pinned_at)
     VALUES (?, ?, ?, ?, '<p>Sample words.</p>', 1, 'mem-sample-one', 'mem-sample-one', ?, ?, ?, ?, ?, ?)`,
  ).run(
    id, over.listId ?? NEWSLETTER, over.month ?? 'November 2026', over.subject ?? 'Sample subject one', over.updatedAt ?? '2026-11-01 15:00:00',
    over.campaignId ?? null, over.setAsideAt === undefined ? null : over.setAsideAt, over.sendAt ?? null,
    over.pinned ? 'Sample template' : null, over.pinned ? '2026-11-01 15:00:00' : null,
  )
}

beforeEach(() => {
  db = openMigratedDb({
    extra: `INSERT INTO members (id, email, full_name, role) VALUES ('mem-sample-one', 'sample.one@example.org', 'Sample One', 'lca_admin');`,
  })
  d1db = d1(db)
})

describe('removeLastIssue: a letter never sent', () => {
  it('deletes the row and writes one activity row in the member\'s name, with the subject and the detail', async () => {
    seedLetter('iss-a', { setAsideAt: '2026-11-03 10:00:00', subject: 'Sample subject one', month: 'November 2026' })
    seedLetter('iss-b', { setAsideAt: '2026-11-04 10:00:00' })
    expect(await remove({ issueId: 'iss-a' })).toEqual({ removed: 'deleted' })
    expect(issue('iss-a')).toBeUndefined()
    expect(issue('iss-b')).toBeDefined()
    const rows = audit()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ actor_id: 'mem-sample-one', actor_email: 'sample.one@example.org', target_member_id: null, target_label: 'Sample subject one' })
    expect(JSON.parse(rows[0].detail as string)).toEqual({ list: NEWSLETTER, issueId: 'iss-a', campaignId: null, month: 'November 2026', removed: 'deleted' })
  })

  it('labels the activity row with the month when the letter has no subject', async () => {
    seedLetter('iss-a', { setAsideAt: '2026-11-03 10:00:00', subject: '   ', month: 'October 2026' })
    expect(await remove({ issueId: 'iss-a' })).toEqual({ removed: 'deleted' })
    expect(audit()[0].target_label).toBe('October 2026')
  })
})

describe('removeLastIssue: a sent letter and a send from the plain tab', () => {
  it('hides a sent letter\'s send and changes nothing else: the letter, the send and its counts stay', async () => {
    seedCampaign('camp-a')
    seedLetter('iss-a', { campaignId: 'camp-a' })
    const before = { issue: issue('iss-a'), campaign: { ...campaign('camp-a'), hidden_at: null } }
    expect(await remove({ issueId: 'iss-a' })).toEqual({ removed: 'hidden' })
    expect(issue('iss-a')).toEqual(before.issue)
    const after = campaign('camp-a')
    expect(after.hidden_at).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
    expect({ ...after, hidden_at: null }).toEqual(before.campaign)
    expect(JSON.parse(audit()[0].detail as string)).toEqual({ list: NEWSLETTER, issueId: 'iss-a', campaignId: 'camp-a', month: 'November 2026', removed: 'hidden' })
    expect(audit()[0].target_label).toBe('Sample newsletter one')
  })

  it('hides a plain-tab send by its campaign id, with no letter behind it', async () => {
    seedCampaign('camp-a', { subject: 'Sample plain send' })
    expect(await remove({ campaignId: 'camp-a' })).toEqual({ removed: 'hidden' })
    expect(campaign('camp-a').hidden_at).not.toBeNull()
    expect(JSON.parse(audit()[0].detail as string)).toEqual({ list: NEWSLETTER, issueId: null, campaignId: 'camp-a', month: '', removed: 'hidden' })
    expect(audit()[0].target_label).toBe('Sample plain send')
  })

  it.each(['completed', 'failed'])('takes a send whose status is %s', async (status) => {
    seedCampaign('camp-a', { status })
    expect(await remove({ campaignId: 'camp-a' })).toEqual({ removed: 'hidden' })
  })
})

describe('removeLastIssue: the refusals, in words, with nothing written', () => {
  it('refuses a send that is still sending, by letter and by campaign id', async () => {
    seedCampaign('camp-a', { status: 'sending' })
    seedLetter('iss-a', { campaignId: 'camp-a' })
    seedCampaign('camp-b', { status: 'sending' })
    expect(await remove({ issueId: 'iss-a' })).toEqual({ refused: LAST_SENDING })
    expect(await remove({ campaignId: 'camp-b' })).toEqual({ refused: LAST_SENDING })
    expect(campaign('camp-a').hidden_at).toBeNull()
    expect(campaign('camp-b').hidden_at).toBeNull()
    expect(issue('iss-a')).toBeDefined()
    expect(audit()).toEqual([])
  })

  it('refuses an open letter that holds a time to be sent, and a set aside letter that still holds one', async () => {
    seedLetter('iss-open', { sendAt: '2026-12-10 15:00:00' })
    seedLetter('iss-aside', { setAsideAt: '2026-11-03 10:00:00', sendAt: '2026-12-11 15:00:00' })
    expect(await remove({ issueId: 'iss-open' })).toEqual({ refused: LAST_SCHEDULED })
    expect(await remove({ issueId: 'iss-aside' })).toEqual({ refused: LAST_SCHEDULED })
    expect(issue('iss-open')).toBeDefined()
    expect(issue('iss-aside')).toBeDefined()
    expect(audit()).toEqual([])
  })

  it('says each refusal in plain words: one or two sentences, a full stop, no old name, no 24-hour time', () => {
    for (const text of [LAST_GONE, LAST_SENDING, LAST_SCHEDULED]) {
      expect(text).toMatch(/\.$/)
      expect(text.split(/(?<=\.)\s+/).length).toBeLessThanOrEqual(2)
      expect(text).not.toMatch(new RegExp(`${'US'}${'CF'}`, 'i'))
      expect(text).not.toMatch(/\b\d{1,2}:\d{2}\b/)
      expect(text).not.toMatch(/[<>{}]/)
      expect(text.length).toBeLessThanOrEqual(160)
    }
    expect(new Set([LAST_GONE, LAST_SENDING, LAST_SCHEDULED]).size).toBe(3)
  })
})

describe('removeLastIssue: not found, with nothing written', () => {
  it('does not find the open letter without a time: it is not one of the last newsletters', async () => {
    seedLetter('iss-open')
    expect(await remove({ issueId: 'iss-open' })).toEqual({ notFound: true })
    expect(issue('iss-open')).toBeDefined()
    expect(audit()).toEqual([])
  })

  it('does not find a saved template, shown or removed', async () => {
    seedLetter('iss-tpl', { setAsideAt: '2026-11-03 10:00:00', pinned: true })
    expect(await remove({ issueId: 'iss-tpl' })).toEqual({ notFound: true })
    expect(issue('iss-tpl')).toBeDefined()
    expect(audit()).toEqual([])
  })

  it('does not find a row of another list, a letter or a send', async () => {
    seedLetter('iss-other', { listId: TOURNAMENTS, setAsideAt: '2026-11-03 10:00:00' })
    seedCampaign('camp-other', { listId: TOURNAMENTS })
    expect(await remove({ issueId: 'iss-other' })).toEqual({ notFound: true })
    expect(await remove({ campaignId: 'camp-other' })).toEqual({ notFound: true })
    expect(await remove({ issueId: 'iss-other' }, TOURNAMENTS)).toEqual({ removed: 'deleted' })
    expect(campaign('camp-other').hidden_at).toBeNull()
    expect(audit()).toHaveLength(1)
  })

  it('does not find a row that is not there', async () => {
    expect(await remove({ issueId: 'iss-none' })).toEqual({ notFound: true })
    expect(await remove({ campaignId: 'camp-none' })).toEqual({ notFound: true })
    expect(audit()).toEqual([])
  })

  it('does not find it a second time, and writes no second activity row, whether it was deleted or hidden', async () => {
    seedLetter('iss-a', { setAsideAt: '2026-11-03 10:00:00' })
    seedCampaign('camp-a')
    seedLetter('iss-b', { campaignId: 'camp-a' })
    seedCampaign('camp-c')
    expect(await remove({ issueId: 'iss-a' })).toEqual({ removed: 'deleted' })
    expect(await remove({ issueId: 'iss-a' })).toEqual({ notFound: true })
    expect(await remove({ issueId: 'iss-b' })).toEqual({ removed: 'hidden' })
    expect(await remove({ issueId: 'iss-b' })).toEqual({ notFound: true })
    expect(await remove({ campaignId: 'camp-a' })).toEqual({ notFound: true })
    expect(await remove({ campaignId: 'camp-c' })).toEqual({ removed: 'hidden' })
    expect(await remove({ campaignId: 'camp-c' })).toEqual({ notFound: true })
    expect(audit()).toHaveLength(3)
  })

  it('removes nothing and writes no activity row when the member is not there, so no remove goes unlogged', async () => {
    seedLetter('iss-a', { setAsideAt: '2026-11-03 10:00:00' })
    seedCampaign('camp-a', { at: '2026-11-02 15:00:00' })
    expect(await remove({ issueId: 'iss-a' }, NEWSLETTER, 'mem-nobody')).toEqual({ notFound: true })
    expect(await remove({ campaignId: 'camp-a' }, NEWSLETTER, 'mem-nobody')).toEqual({ notFound: true })
    expect(audit()).toEqual([])
    // Both are still on the list.
    expect((await lastIssues(d1db, NEWSLETTER)).map((r) => r.issueId ?? r.campaignId)).toEqual(['iss-a', 'camp-a'])
  })
})

describe('lastIssues after a remove', () => {
  it('never lists a hidden send again, by letter or by plain-tab send, and keeps the others', async () => {
    seedCampaign('camp-a', { at: '2026-11-02 15:00:00' })
    seedLetter('iss-a', { campaignId: 'camp-a' })
    seedCampaign('camp-b', { at: '2026-11-05 15:00:00', subject: 'Sample plain send' })
    seedLetter('iss-c', { setAsideAt: '2026-11-03 10:00:00' })
    expect((await lastIssues(d1db, NEWSLETTER)).map((r) => r.issueId ?? r.campaignId)).toEqual(['camp-b', 'iss-c', 'iss-a'])
    await remove({ issueId: 'iss-a' })
    await remove({ campaignId: 'camp-b' })
    expect((await lastIssues(d1db, NEWSLETTER)).map((r) => r.issueId ?? r.campaignId)).toEqual(['iss-c'])
    await remove({ issueId: 'iss-c' })
    expect(await lastIssues(d1db, NEWSLETTER)).toEqual([])
  })

  it('refills the list of 20 from older ones, so a removed one is not counted among them', async () => {
    for (let n = 1; n <= 22; n++) seedCampaign(`camp-${String(n).padStart(2, '0')}`, { at: `2026-10-${String(n).padStart(2, '0')} 15:00:00` })
    const before = (await lastIssues(d1db, NEWSLETTER)).map((r) => r.campaignId)
    expect(before).toHaveLength(20)
    expect(before[0]).toBe('camp-22')
    expect(before.at(-1)).toBe('camp-03')
    await remove({ campaignId: 'camp-22' })
    const after = (await lastIssues(d1db, NEWSLETTER)).map((r) => r.campaignId)
    expect(after).toHaveLength(20)
    expect(after).not.toContain('camp-22')
    expect(after[0]).toBe('camp-21')
    expect(after.at(-1)).toBe('camp-02')
  })
})
