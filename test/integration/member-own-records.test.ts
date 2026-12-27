// test/integration/member-own-records.test.ts
//
// - A first sign-in asked for twice at once makes one member record and
//   answers both, rather than failing on the record the other one wrote.
// - GET /api/me?emailChoices answers the signed-in person's own link to the
//   email choices page, and that link opens their choices.
// - The "You're registered" email links to My registrations.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestGet as meGet } from '../../functions/api/me'
import { registrationConfirmationEmail } from '../../functions/utils/email'
import { upsertMemberFromAuth } from '../../functions/utils/admin/members'
import { readLink } from '../../functions/utils/mail/links'
import type { Env } from '../../functions/types'
import { seedMember } from './factories'
import { invoke, resetHarness } from './harness'

beforeEach(() => resetHarness())

const db = () => (env as unknown as Env).DB

describe('a first sign-in', () => {
  it('asked for twice at once makes one record and answers both', async () => {
    const user = { id: 'twice-at-once', email: 'twice@example.org', user_metadata: { full_name: 'Pat Sample' } }
    const both = await Promise.all([upsertMemberFromAuth(db(), user), upsertMemberFromAuth(db(), user)])
    expect(both.map((m) => m.id)).toEqual([user.id, user.id])
    const count = await db().prepare('SELECT COUNT(*) AS n FROM members WHERE id = ?').bind(user.id).first<{ n: number }>()
    expect(count?.n).toBe(1)
  })
})

describe('the signed-in person\'s email choices', () => {
  it('are reached by a preferences link for their own address', async () => {
    const id = await seedMember({})
    const answer = await invoke(meGet, { as: id, path: '/api/me?emailChoices=1' })
    expect(answer.status).toBe(200)
    const { token } = (await answer.json()) as { token: string }
    const holder = await readLink({ current: (env as unknown as Env).MAIL_LINK_SECRET }, token, 'preferences')
    const row = await db().prepare('SELECT c.address, m.email FROM mail_contacts c, members m WHERE c.id = ? AND m.id = ?').bind(holder?.contactId, id).first<{ address: string; email: string }>()
    expect(row?.address).toBe(row?.email.trim().toLowerCase())
  })

  it('are refused to someone signed out', async () => {
    const answer = await invoke(meGet, { path: '/api/me?emailChoices=1' })
    expect(answer.status).toBe(401)
  })
})

describe('the confirmation of an entry', () => {
  it('links to My registrations', () => {
    const mail = registrationConfirmationEmail({
      siteUrl: 'https://example.org', recipientName: 'Pat Sample',
      tournament: { name: 'Sample Open', date: '2099-01-01', url: 'https://example.org/tournaments/t1' } as never,
      entries: [{ playerName: 'Pat Sample', section: 'Open' }],
    })
    expect(mail.html).toContain('href="https://example.org/dashboard#registrations"')
    expect(mail.text).toContain('My registrations: https://example.org/dashboard#registrations')
  })
})
