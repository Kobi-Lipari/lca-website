// test/integration/media-manager-chosen-people.test.ts
//
// A letter to chosen people from the Media manager seat (decision 110, S2 of ws16-mail-page-plan-v2.md section 8):
// the campaign endpoints admit the newsletter's senders. The seat's holder sends to members picked by name, is refused
// typed addresses, tests to their own address alone, and sees the newsletter's and announcements' sends and their own
// letters, never another person's, in the list and by id. LCA admins keep every send and typed addresses. With
// MAIL_LISTS_ON unset the seat is refused as before. Every name and address here is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet as campaignsGet, onRequestPost as campaignsPost } from '../../functions/api/admin/campaigns'
import { onRequestGet as campaignGet } from '../../functions/api/admin/campaigns/[id]'
import { onRequestPost as campaignTestPost } from '../../functions/api/admin/campaigns/test'
import { SEAT_TEST_OWN_ONLY, SEAT_TYPED_REFUSED } from '../../functions/utils/admin/chosenPeople'
import { MEDIA_MANAGER_SEAT } from '../../functions/utils/admin/mediaManager'
import { NEWSLETTER_LIST_ID } from '../../domain/mail/lists'
import { seedAdmin, seedMember, seedPresident, seedSeat } from './factories'
import { emailOutbox, flushWaitUntil, invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ listsOn: true }))
vi.mock('../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_LISTS_ON() {
      return flags.listsOn
    },
  }
})

const SAMPLE = { subject: 'Sample note to two players', bodyHtml: '<p>Example words for a sample note.</p>' }

let seq = 0
const address = (name: string) => `${name}-${++seq}@example.org`

async function seatHolder(): Promise<{ id: string; email: string }> {
  const email = address('media-manager')
  const id = await seedMember({ email, fullName: 'Player One' })
  await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [id])
  return { id, email }
}

/** A send already on record: a list send (the newsletter's), or a letter to chosen people by `createdBy`. */
async function storedSend(id: string, createdBy: string | null, listId: string | null) {
  await env.DB.prepare(
    `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, created_by, list_id, status)
     VALUES (?, ?, '<p>Example.</p>', '{}', 1, ?, ?, 'completed')`,
  ).bind(id, `Sample send ${id}`, createdBy, listId).run()
}

beforeEach(() => {
  resetHarness()
  flags.listsOn = true
})
afterEach(async () => {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM email_campaign_recipients'),
    env.DB.prepare('DELETE FROM email_campaigns'),
    env.DB.prepare('DELETE FROM board_seat_assignments'),
    env.DB.prepare(`DELETE FROM board_members WHERE slug = ?`).bind(MEDIA_MANAGER_SEAT),
  ])
})

describe('the Media manager seat writes to chosen people', () => {
  it('sends to members picked by name, as their own letter, with the audit line', async () => {
    const seat = await seatHolder()
    const pickedEmail = address('player')
    const picked = await seedMember({ email: pickedEmail, fullName: 'Player Two' })
    const res = await invoke(campaignsPost, { method: 'POST', as: seat.id, body: { ...SAMPLE, includeMemberIds: [picked], onlySelected: true } })
    expect(res.status).toBe(201)
    const { campaignId, totalRecipients } = await res.json<{ campaignId: string; totalRecipients: number }>()
    expect(totalRecipients).toBe(1)
    await flushWaitUntil()
    const row = await env.DB.prepare('SELECT created_by, list_id FROM email_campaigns WHERE id = ?').bind(campaignId).first()
    expect(row).toEqual({ created_by: seat.id, list_id: null })
    // The letter reached the member picked, and no one else.
    expect(emailOutbox.map((e) => e.to)).toEqual([pickedEmail])
    expect(emailOutbox[0].subject).toBe(SAMPLE.subject)
    const audit = await env.DB.prepare(`SELECT action, actor_id FROM admin_audit_log WHERE action = 'group_email_sent' AND actor_id = ?`).bind(seat.id).first()
    expect(audit).toEqual({ action: 'group_email_sent', actor_id: seat.id })
  })

  it('is refused an extraEmails that is not a list, with words, before anything else is read', async () => {
    const seat = await seatHolder()
    const res = await invoke(campaignsPost, { method: 'POST', as: seat.id, body: { ...SAMPLE, extraEmails: {}, onlySelected: true } })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'extraEmails must be a list of addresses' })
  })

  it('is refused typed addresses, with words, and nothing is stored or sent', async () => {
    const seat = await seatHolder()
    const picked = await seedMember({ email: address('player'), fullName: 'Player Two' })
    const res = await invoke(campaignsPost, {
      method: 'POST', as: seat.id,
      body: { ...SAMPLE, includeMemberIds: [picked], extraEmails: ['typed-one@example.org'], onlySelected: true },
    })
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: SEAT_TYPED_REFUSED })
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM email_campaigns').first()).toEqual({ n: 0 })
    expect(emailOutbox).toEqual([])
  })

  it('tests to their own address alone', async () => {
    const seat = await seatHolder()
    const own = await invoke(campaignTestPost, { method: 'POST', as: seat.id, body: { email: seat.email.toUpperCase(), ...SAMPLE } })
    expect(own.status).toBe(200)
    const other = await invoke(campaignTestPost, { method: 'POST', as: seat.id, body: { email: 'someone-else@example.org', ...SAMPLE } })
    expect(other.status).toBe(403)
    expect(await other.json()).toEqual({ error: SEAT_TEST_OWN_ONLY })
    expect(emailOutbox.map((e) => e.to)).toEqual([seat.email.toUpperCase()])
  })
})

describe('what the seat sees', () => {
  it('lists the list sends and their own letters, never another person\'s', async () => {
    const seat = await seatHolder()
    const admin = await seedAdmin()
    await storedSend('campaign-newsletter', admin, NEWSLETTER_LIST_ID)
    await storedSend('campaign-own', seat.id, null)
    await storedSend('campaign-other', admin, null)
    const res = await invoke(campaignsGet, { as: seat.id })
    expect(res.status).toBe(200)
    const ids = (await res.json<{ campaigns: Array<{ id: string }> }>()).campaigns.map((c) => c.id).sort()
    expect(ids).toEqual(['campaign-newsletter', 'campaign-own'])
  })

  it('reads a list send and their own letter by id, and another person\'s answers as not there', async () => {
    const seat = await seatHolder()
    const admin = await seedAdmin()
    await storedSend('campaign-newsletter', admin, NEWSLETTER_LIST_ID)
    await storedSend('campaign-own', seat.id, null)
    await storedSend('campaign-other', admin, null)
    for (const id of ['campaign-newsletter', 'campaign-own']) {
      expect((await invoke(campaignGet, { as: seat.id, params: { id } })).status, id).toBe(200)
    }
    const other = await invoke(campaignGet, { as: seat.id, params: { id: 'campaign-other' } })
    expect(other.status).toBe(404)
    expect(JSON.stringify(await other.json())).not.toContain('Sample send campaign-other')
  })
})

describe('those who send everything are never held to the seat\'s rules', () => {
  const cases: Array<[string, () => Promise<string>]> = [
    ['the President seat\'s holder who is a plain member', async () => {
      const id = await seedMember({ email: address('president'), fullName: 'Player Three' })
      await seedPresident(id)
      return id
    }],
    ['someone who holds both the President and the Media manager seats', async () => {
      const id = (await seatHolder()).id
      await seedPresident(id)
      return id
    }],
    ['an LCA admin who also holds the Media manager seat', async () => {
      const id = await seedAdmin()
      await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [id])
      return id
    }],
  ]
  it.each(cases)('%s types addresses, and reads another person\'s letter in the list and by id', async (_, make) => {
    const sender = await make()
    const author = await seedAdmin()
    await storedSend('campaign-another', author, null)
    const list = await invoke(campaignsGet, { as: sender })
    expect((await list.json<{ campaigns: Array<{ id: string }> }>()).campaigns.map((c) => c.id)).toContain('campaign-another')
    expect((await invoke(campaignGet, { as: sender, params: { id: 'campaign-another' } })).status).toBe(200)
    const sent = await invoke(campaignsPost, { method: 'POST', as: sender, body: { ...SAMPLE, extraEmails: ['typed-two@example.org'], onlySelected: true } })
    expect(sent.status).toBe(201)
    await flushWaitUntil()
  })
})

describe('everyone else, as before', () => {
  it('gives an LCA admin every send and lets them type addresses', async () => {
    const admin = await seedAdmin()
    const seat = await seatHolder()
    await storedSend('campaign-own', seat.id, null)
    await storedSend('campaign-other', admin, null)
    const list = await invoke(campaignsGet, { as: admin })
    expect((await list.json<{ campaigns: Array<{ id: string }> }>()).campaigns.map((c) => c.id).sort()).toEqual(['campaign-other', 'campaign-own'])
    const sent = await invoke(campaignsPost, { method: 'POST', as: admin, body: { ...SAMPLE, extraEmails: ['typed-one@example.org'], onlySelected: true } })
    expect(sent.status).toBe(201)
    await flushWaitUntil()
  })

  it('refuses the seat every campaign method while the lists are off', async () => {
    flags.listsOn = false
    const seat = await seatHolder()
    const picked = await seedMember({ email: address('player'), fullName: 'Player Two' })
    const answers = [
      await invoke(campaignsGet, { as: seat.id }),
      await invoke(campaignsPost, { method: 'POST', as: seat.id, body: { ...SAMPLE, includeMemberIds: [picked], onlySelected: true } }),
      await invoke(campaignGet, { as: seat.id, params: { id: 'campaign-sample' } }),
      await invoke(campaignTestPost, { method: 'POST', as: seat.id, body: { email: seat.email, ...SAMPLE } }),
    ]
    // The seat's holder is a plain member, so with the lists off the guard answers as requireMailer did: Forbidden.
    for (const res of answers) {
      expect(res.status).toBe(403)
      expect(await res.json()).toEqual({ error: 'Forbidden' })
    }
    expect(emailOutbox).toEqual([])
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM email_campaigns').first()).toEqual({ n: 0 })
  })
})
