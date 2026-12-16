// test/integration/newsletter-page-send-audience.test.ts
//
// WS16 part two, decision 85: the page's Send widened for one send, to
// members whose membership has ended (alsoEnded) and to addresses typed or
// pasted in (extraEmails), and the count the Send's question reads
// (countOnly), through the real handler, guard and batch on the D1 database
// the migrations build. Switches are read through getters on the mocked
// functions/utils/mail/switches, as in newsletter-page-send.test.ts.
//
// - (a) who receives for each choice: the list alone; with past members
//   (since decision 86 an ended membership and an account that never had
//   one here, walk-ins left out); with typed addresses; both; each address
//   once, in any letter case.
// - (b) the gate: an 'out' on the newsletter (a spam report on the
//   newsletter writes one), the do-not-send list and a stop of all optional
//   mail leave an address out of every choice and out of the count.
// - (c) the count: countOnly answers the number the send then makes, and
//   writes nothing.
// - (d) the refusals: one address over the limit, and text that is no
//   address, each in Group email's words, nothing written.
// - (e) what is kept: the numbers by each way in filter_json and the audit
//   row, no address in the audit row; both untouched, today's rows exactly.
// Every name and address here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NEWSLETTER_LIST_ID } from '../../domain/mail/lists'
import { newsletterSendRequestSchema } from '../../domain/contracts/newsletter'
import { onRequestPut as issuePut } from '../../functions/api/admin/mail/newsletter/issue'
import { onRequestPost as sendPost } from '../../functions/api/admin/mail/newsletter/issue/send'
import { MEDIA_MANAGER_SEAT } from '../../functions/utils/admin/mediaManager'
import { seedMember, seedPresident, seedSeat } from './factories'
import { invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ pageOn: true, sendOn: true, listsOn: true, sender: 'ses' }))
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
    get MAIL_SENDER() {
      return flags.sender
    },
  }
})

type Row = Record<string, unknown>

const LETTER = '<h2>Sample heading one</h2><p>Example words for a sample letter.</p>'

let seq = 0
const address = (name: string) => `${name}-${++seq}@audience.test.lca`

async function saved(as: string): Promise<{ id: string; version: number }> {
  const body = { id: null, version: 0, monthLabel: 'December 2026', subject: 'Sample subject one', preheader: 'Sample preview line', bodyHtml: LETTER }
  const res = await invoke(issuePut, { method: 'PUT', as, body })
  expect(res.status).toBe(200)
  return res.json<{ id: string; version: number }>()
}

const sendOf = (as: string, body: unknown) => invoke(sendPost, { method: 'POST', as, body })

async function recipients(): Promise<string[]> {
  const { results } = await env.DB.prepare('SELECT email FROM email_campaign_recipients ORDER BY email').all<{ email: string }>()
  return results.map((r) => r.email)
}

async function tables() {
  const all = async (sql: string) => JSON.stringify((await env.DB.prepare(sql).all<Row>()).results)
  return {
    letters: await all('SELECT * FROM newsletter_issues ORDER BY rowid'),
    campaigns: await all('SELECT * FROM email_campaigns ORDER BY rowid'),
    recipients: await all('SELECT * FROM email_campaign_recipients ORDER BY rowid'),
    contacts: await all('SELECT * FROM mail_contacts ORDER BY rowid'),
    audit: await all('SELECT * FROM admin_audit_log ORDER BY rowid'),
  }
}

/** A contact for an address with an 'out' on the newsletter, as a spam report on it or the person's own choice writes. */
async function chosenOut(email: string) {
  await env.DB.prepare(`INSERT INTO mail_contacts (id, address) VALUES (lower(hex(randomblob(16))), ?1)`).bind(email).run()
  await env.DB.prepare(
    `INSERT INTO mail_list_choices (contact_id, list_id, choice, source) SELECT id, ?2, 'out', 'complaint' FROM mail_contacts WHERE address = ?1`,
  ).bind(email, NEWSLETTER_LIST_ID).run()
}

let admin = ''
let active = ''
let ended = ''
let never = ''

beforeEach(async () => {
  resetHarness()
  flags.pageOn = true
  flags.sendOn = true
  flags.listsOn = true
  flags.sender = 'ses'
  for (const table of ['newsletter_issues', 'email_campaign_recipients', 'email_campaigns', 'mail_list_choices', 'mail_contacts', 'mail_do_not_send', 'admin_audit_log']) {
    await env.DB.prepare(`DELETE FROM ${table}`).run()
  }
  await env.DB.prepare('DELETE FROM members').run()
  admin = address('sender')
  await seedMember({ fullName: 'Sample Sender', email: admin, role: 'lca_admin' })
  active = address('active')
  await seedMember({ fullName: 'Player One', email: active })
  ended = address('ended')
  await seedMember({ fullName: 'Player Two', email: ended, membershipStatus: 'expired' })
  never = address('none')
  await seedMember({ fullName: 'Player Three', email: never, membershipStatus: 'none' })
  await seedMember({ fullName: 'Walk In', email: address('guest'), membershipStatus: 'expired', role: 'guest' })
  await seedMember({ fullName: 'Walk In Two', email: address('guest-none'), membershipStatus: 'none', role: 'guest' })
})

const adminId = async () => (await env.DB.prepare('SELECT id FROM members WHERE email = ?1').bind(admin).first<{ id: string }>())!.id

describe('(a) the contract', () => {
  it('takes alsoEnded, extraEmails and countOnly beside the letter, and refuses them of the wrong kind', () => {
    const ok = newsletterSendRequestSchema.safeParse({ issueId: 'issue-1', version: 1, alsoEnded: true, extraEmails: ['a@b.test.lca'], countOnly: true })
    expect(ok.success).toBe(true)
    expect(newsletterSendRequestSchema.safeParse({ issueId: 'issue-1', version: 1, alsoEnded: 'yes' }).success).toBe(false)
    expect(newsletterSendRequestSchema.safeParse({ issueId: 'issue-1', version: 1, extraEmails: 'a@b.test.lca' }).success).toBe(false)
    expect(newsletterSendRequestSchema.safeParse({ issueId: 'issue-1', version: 1, countOnly: 1 }).success).toBe(false)
  })
})

describe('(a) who receives for each choice', () => {
  it.each([
    ['the list alone', {}, ['sender', 'active']],
    ['with past members, an ended membership or an account that never had one here', { alsoEnded: true }, ['sender', 'active', 'ended', 'never']],
    ['with typed addresses', { extraEmails: ['typed'] }, ['sender', 'active', 'typed']],
    ['with both', { alsoEnded: true, extraEmails: ['typed'] }, ['sender', 'active', 'ended', 'never', 'typed']],
  ] as const)('%s', async (_name, choice, expected) => {
    const typed = 'typed-one@audience.test.lca'
    const body = { ...choice, ...('extraEmails' in choice ? { extraEmails: [typed] } : {}) }
    const letter = await saved(await adminId())
    const res = await sendOf(await adminId(), { issueId: letter.id, version: letter.version, ...body })
    expect(res.status).toBe(201)
    const want = expected.map((k) => ({ sender: admin, active, ended, never, typed })[k]).sort()
    expect(await recipients()).toEqual(want)
    expect((await res.json<{ totalRecipients: number }>()).totalRecipients).toBe(want.length)
  })

  it('sends each address once, an extra that is a member already in any letter case and one typed twice', async () => {
    const letter = await saved(await adminId())
    const res = await sendOf(await adminId(), {
      issueId: letter.id, version: letter.version, alsoEnded: true,
      extraEmails: [active.toUpperCase(), ` ${ended} `, 'Twice-One@Audience.Test.Lca', 'twice-one@audience.test.lca'],
    })
    expect(res.status).toBe(201)
    expect(await recipients()).toEqual([active, admin, ended, never, 'twice-one@audience.test.lca'].sort())
  })

  it('gives a typed address that is no member a contact, so its links work', async () => {
    const letter = await saved(await adminId())
    expect((await sendOf(await adminId(), { issueId: letter.id, version: letter.version, extraEmails: ['typed-two@audience.test.lca'] })).status).toBe(201)
    const row = await env.DB.prepare(
      `SELECT r.contact_id AS rc, c.id AS cid FROM email_campaign_recipients r JOIN mail_contacts c ON c.address = r.email WHERE r.email = ?1`,
    ).bind('typed-two@audience.test.lca').first<{ rc: string; cid: string }>()
    expect(row?.rc).toBe(row?.cid)
    expect(row?.cid).toMatch(/^[0-9a-f]{32}$/)
  })
})

describe('(b) the gate on every choice', () => {
  it('leaves out an address chosen out, on the do-not-send list or stopped from all optional mail, whichever way it came, and from the count', async () => {
    const outMember = address('out-member')
    await seedMember({ fullName: 'Player Four', email: outMember })
    await chosenOut(outMember)
    const outEnded = address('out-ended')
    await seedMember({ fullName: 'Player Five', email: outEnded, membershipStatus: 'expired' })
    await chosenOut(outEnded)
    const outNever = address('out-never')
    await seedMember({ fullName: 'Player Seven', email: outNever, membershipStatus: 'none' })
    await chosenOut(outNever)
    const deadNever = address('dead-never')
    await seedMember({ fullName: 'Player Eight', email: deadNever, membershipStatus: 'none' })
    await env.DB.prepare(`INSERT INTO mail_do_not_send (address, reason, detail) VALUES (?1, 'bounce', 'General')`).bind(deadNever).run()
    const stoppedNever = address('stopped-never')
    await seedMember({ fullName: 'Player Nine', email: stoppedNever, membershipStatus: 'none' })
    await env.DB.prepare(`INSERT INTO mail_contacts (id, address, optional_off_at) VALUES (lower(hex(randomblob(16))), ?1, datetime('now'))`).bind(stoppedNever).run()
    const reporter = 'reporter@audience.test.lca'
    await chosenOut(reporter)
    const dead = 'dead@audience.test.lca'
    await env.DB.prepare(`INSERT INTO mail_do_not_send (address, reason, detail) VALUES (?1, 'bounce', 'General')`).bind(dead).run()
    const stopped = 'stopped@audience.test.lca'
    await env.DB.prepare(`INSERT INTO mail_contacts (id, address, optional_off_at) VALUES (lower(hex(randomblob(16))), ?1, datetime('now'))`).bind(stopped).run()
    const letter = await saved(await adminId())
    const body = { issueId: letter.id, version: letter.version, alsoEnded: true, extraEmails: [reporter, dead, stopped, outMember.toUpperCase()] }
    const count = await sendOf(await adminId(), { ...body, countOnly: true })
    expect(count.status).toBe(200)
    expect(await count.json()).toEqual({ willGet: 4 })
    const res = await sendOf(await adminId(), body)
    expect(res.status).toBe(201)
    expect(await recipients()).toEqual([active, admin, ended, never].sort())
  })
})

describe('(c) the count', () => {
  it('answers the number the send then makes for each choice, and writes nothing', async () => {
    const letter = await saved(await adminId())
    const before = await tables()
    const ask = async (choice: object) => {
      const res = await sendOf(await adminId(), { issueId: letter.id, version: letter.version, countOnly: true, ...choice })
      expect(res.status).toBe(200)
      return (await res.json<{ willGet: number }>()).willGet
    }
    expect(await ask({})).toBe(2)
    expect(await ask({ alsoEnded: true })).toBe(4)
    expect(await ask({ alsoEnded: true, extraEmails: ['typed-three@audience.test.lca', active] })).toBe(5)
    expect(await tables()).toEqual(before)
    const res = await sendOf(await adminId(), { issueId: letter.id, version: letter.version, alsoEnded: true, extraEmails: ['typed-three@audience.test.lca', active] })
    expect((await res.json<{ totalRecipients: number }>()).totalRecipients).toBe(5)
  })
})

describe('(d) the refusals', () => {
  it.each([
    ['one over the limit', Array.from({ length: 1001 }, (_, i) => `many-${i}@audience.test.lca`), 'At most 1,000 typed-in addresses per email'],
    ['text that is no address', ['typed-four@audience.test.lca', 'not an address'], 'Not a valid email address: not an address'],
  ])('%s, in Group email words, with nothing written, for the count and the send', async (_name, extraEmails, words) => {
    const letter = await saved(await adminId())
    const before = await tables()
    for (const countOnly of [true, false]) {
      const res = await sendOf(await adminId(), { issueId: letter.id, version: letter.version, extraEmails, countOnly })
      expect(res.status).toBe(400)
      expect(await res.json()).toEqual({ error: words })
    }
    expect(await tables()).toEqual(before)
  })

  it('takes 1,000 typed addresses, where Group email takes 200, and refuses 1,001 with the number written with a comma', async () => {
    const letter = await saved(await adminId())
    const thousand = Array.from({ length: 1000 }, (_, i) => `many-${i}@audience.test.lca`)
    const count = async (extraEmails: string[]) => sendOf(await adminId(), { issueId: letter.id, version: letter.version, extraEmails, countOnly: true })
    const alone = await (await sendOf(await adminId(), { issueId: letter.id, version: letter.version, countOnly: true })).json<{ willGet: number }>()
    const taken = await count(thousand)
    expect(taken.status).toBe(200)
    expect((await taken.json<{ willGet: number }>()).willGet).toBe(alone.willGet + 1000)
    const refused = await count([...thousand, 'many-1000@audience.test.lca'])
    expect(refused.status).toBe(400)
    expect(await refused.json()).toEqual({ error: 'At most 1,000 typed-in addresses per email' })
    // One address typed twice, in another case, is one address: 1,000 once each and a repeat are taken.
    expect((await count([...thousand, 'MANY-0@audience.test.lca '])).status).toBe(200)
    // The 1,000 are bound as one JSON value, far under a statement's limit on one value.
    expect(JSON.stringify(thousand).length).toBeLessThan(40_000)
  })

  it('refuses typed addresses from the media manager, for the count and the send, refuses an observer outright, and lets the president add them', async () => {
    const letter = await saved(await adminId())
    await env.DB.prepare(`DELETE FROM board_members WHERE id LIKE 'seat-%'`).run()
    const manager =await seedMember({ fullName: 'Player Four', email: address('manager') })
    await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [manager])
    const observer = await seedMember({ fullName: 'Player Five', email: address('observer'), role: 'lca_observer' })
    const before = await tables()
    const extraEmails = [address('typed')]
    for (const countOnly of [true, false]) {
      const res = await sendOf(manager, { issueId: letter.id, version: letter.version, extraEmails, countOnly })
      expect(res.status).toBe(403)
      expect(await res.json()).toEqual({ error: 'Only an LCA admin or the president may add extra addresses.' })
    }
    const watched = await sendOf(observer, { issueId: letter.id, version: letter.version, countOnly: true })
    expect(watched.status).toBe(403)
    expect(await tables()).toEqual(before)
    // The media manager may still count and widen to members whose membership has ended.
    const counted = await sendOf(manager, { issueId: letter.id, version: letter.version, alsoEnded: true, countOnly: true })
    expect(counted.status).toBe(200)
    const president = await seedMember({ fullName: 'Player Six', email: address('president'), role: 'lca_observer' })
    await seedPresident(president)
    const asPresident = await sendOf(president, { issueId: letter.id, version: letter.version, extraEmails, countOnly: true })
    expect(asPresident.status).toBe(200)
  })
})

describe('(e) what is kept with the send', () => {
  it('keeps the numbers by each way in filter_json and the audit row, with no address in the audit row', async () => {
    const sender = await adminId()
    const letter = await saved(sender)
    const res = await sendOf(sender, { issueId: letter.id, version: letter.version, alsoEnded: true, extraEmails: ['typed-five@audience.test.lca', active] })
    const made = await res.json<{ campaignId: string; totalRecipients: number }>()
    const campaign = await env.DB.prepare('SELECT filter_json FROM email_campaigns WHERE id = ?1').bind(made.campaignId).first<{ filter_json: string }>()
    const filter = JSON.parse(campaign!.filter_json) as Record<string, unknown>
    expect(filter.look).toBe('navy')
    expect(filter.reach).toEqual({ list: 2, ended: 2, typedIn: 1 })
    const audit = await env.DB.prepare(`SELECT detail FROM admin_audit_log WHERE action = 'group_email_sent'`).first<{ detail: string }>()
    expect(JSON.parse(audit!.detail)).toEqual({
      campaign_id: made.campaignId, recipients: 5, list: NEWSLETTER_LIST_ID, reach: { list: 2, ended: 2, typedIn: 1 },
      // decision 91: who added the typed addresses, here the LCA admin who typed them.
      extrasBy: sender,
    })
    expect(audit!.detail).not.toContain('@')
  })

  it('with both untouched, or untouched in their empty forms, writes the filter and audit of the send as it was', async () => {
    for (const extra of [{}, { alsoEnded: false, extraEmails: [] }]) {
      await env.DB.prepare('DELETE FROM newsletter_issues').run()
      await env.DB.prepare('DELETE FROM email_campaign_recipients').run()
      await env.DB.prepare('DELETE FROM email_campaigns').run()
      await env.DB.prepare('DELETE FROM admin_audit_log').run()
      const letter = await saved(await adminId())
      const res = await sendOf(await adminId(), { issueId: letter.id, version: letter.version, ...extra })
      const made = await res.json<{ campaignId: string }>()
      const campaign = await env.DB.prepare('SELECT filter_json FROM email_campaigns WHERE id = ?1').bind(made.campaignId).first<{ filter_json: string }>()
      // 'logo' since migration 0086: the newsletter shows the official logo unless a person turns it off.
      expect(Object.keys(JSON.parse(campaign!.filter_json) as object)).toEqual(['list', 'linkCheck', 'look', 'month', 'preheader', 'logo'])
      const audit = await env.DB.prepare(`SELECT detail FROM admin_audit_log WHERE action = 'group_email_sent'`).first<{ detail: string }>()
      expect(Object.keys(JSON.parse(audit!.detail) as object)).toEqual(['campaign_id', 'recipients', 'list'])
      expect(await recipients()).toEqual([active, admin].sort())
    }
  })
})
