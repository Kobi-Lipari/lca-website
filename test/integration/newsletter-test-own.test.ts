// test/integration/newsletter-test-own.test.ts
//
// The newsletter's test, POST /api/admin/mail/newsletter/test, goes only to the signed-in account's own address, for
// everyone it lets in: an LCA admin, the president and the media manager. No address is read from the request, and a
// request that carries an address, a subject and words in place of the letter is refused with nothing sent or written.
// Every name, address and subject is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestPost as testPost } from '../../functions/api/admin/mail/newsletter/test'
import { MEDIA_MANAGER_SEAT } from '../../functions/utils/admin/mediaManager'
import { LIST_MAILERS_ONLY } from '../../functions/utils/auth'
import { LINK_KEY_MISSING, TEST_TO_OWN_ADDRESS } from '../../functions/utils/mail/newsletterAnswers'
import { seedAdmin, seedMember, seedPresident, seedSeat } from './factories'
import { letterFor } from './letterTest'
import { emailOutbox, invoke, resetHarness } from './harness'

const SAMPLE = { subject: 'Sample newsletter one', bodyHtml: '<p>Example words for a sample newsletter.</p>' }
let seq = 0
const address = (name: string) => `${name}-${++seq}@own.test.lca`
const count = async (table: string) => (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())!.n
/** What a refused test must leave as it was: the contacts, the choices, the activity log and the outbox. */
const traces = async () => ({
  contacts: await count('mail_contacts'), choices: await count('mail_list_choices'), audit: await count('admin_audit_log'),
  campaigns: await count('email_campaigns'), sent: emailOutbox.length,
})

/** An LCA admin, the president and the two kinds of media manager. */
async function senders(): Promise<string[]> {
  const president = await seedMember({ fullName: 'Player Three', email: address('president'), role: 'lca_observer' })
  await seedPresident(president)
  const [member, officer] = [await seedMember({ email: address('holder') }), await seedMember({ email: address('holder'), role: 'lca_officer' })]
  await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [member, officer])
  return [await seedAdmin(), president, member, officer]
}

beforeEach(async () => {
  resetHarness()
  await env.DB.prepare(`DELETE FROM board_members WHERE id LIKE 'seat-%'`).run()
  for (const table of ['newsletter_issues', 'email_campaign_recipients', 'email_campaigns', 'mail_list_choices', 'mail_contacts']) {
    await env.DB.prepare(`DELETE FROM ${table}`).run()
  }
})

describe('a request with a typed address', () => {
  it('is refused for everyone who may send a test, whatever address it carries, sending nothing and writing nothing', async () => {
    for (const who of await senders()) {
      const own = (await env.DB.prepare('SELECT email FROM members WHERE id = ?').bind(who).first<{ email: string }>())!.email
      const before = await traces()
      for (const to of [own, address('other'), `${own},${address('other')}`]) {
        for (const extra of [{}, { service: 'ses' }, { role: 'lca_admin' }]) {
          const res = await invoke(testPost, { as: who, method: 'POST', body: { to, ...SAMPLE, ...extra } })
          expect(res.status, `${who} ${to}`).toBe(400)
          expect(((await res.json()) as { fields: object }).fields).toHaveProperty('issueId')
        }
      }
      expect(await traces()).toEqual(before)
    }
  })
})

describe('a test of the letter', () => {
  it('goes to the account\'s own address for everyone, even with another in the request', async () => {
    for (const who of await senders()) {
      const own = address('own')
      const res = await invoke(testPost, { as: who, method: 'POST', body: { ...(await letterFor(who, { to: own, ...SAMPLE })), to: address('other'), email: address('other') } })
      expect(res.status, who).toBe(200)
      expect(await res.json()).toEqual({ sent: true, to: own })
      expect(emailOutbox.at(-1)!.to).toBe(own)
    }
    expect(emailOutbox).toHaveLength(4)
  })

  it('goes to an address stored with capitals and spaces as the mail tables keep it', async () => {
    const admin = await seedAdmin()
    const written = address('written')
    const body = await letterFor(admin, { to: `  ${written.toUpperCase()} `, ...SAMPLE })
    expect((await invoke(testPost, { as: admin, method: 'POST', body })).status).toBe(200)
    expect(emailOutbox.map((e) => e.to)).toEqual([written])
  })

  it('is refused for an account with no usable address, before the link key is read, writing nothing', async () => {
    const admin = await seedAdmin()
    const body = await letterFor(admin, { to: 'player.one@sample.invalid', ...SAMPLE })
    const before = await traces()
    const res = await invoke(testPost, { as: admin, method: 'POST', body, env: { MAIL_LINK_SECRET: undefined } })
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: TEST_TO_OWN_ADDRESS })
    const keyless = await invoke(testPost, { as: admin, method: 'POST', body: await letterFor(admin, { to: address('own'), ...SAMPLE }), env: { MAIL_LINK_SECRET: undefined } })
    expect([keyless.status, await keyless.json()]).toEqual([503, { error: LINK_KEY_MISSING }])
    expect(await traces()).toEqual(before)
  })

  it('is refused for a member, an officer and a former seat holder, and for a visitor, with no word of the address', async () => {
    const plain = await seedMember({ email: address('plain') })
    const officer = await seedMember({ email: address('officer'), role: 'lca_officer' })
    const former = await seedMember({ email: address('former'), role: 'lca_officer' })
    await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [former])
    await env.DB.prepare(`UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE member_id = ?`).bind(former).run()
    for (const who of [plain, officer, former]) {
      const res = await invoke(testPost, { as: who, method: 'POST', body: await letterFor(who, { to: address('own'), ...SAMPLE }) })
      expect([res.status, await res.json()]).toEqual([403, { error: LIST_MAILERS_ONLY }])
    }
    expect((await invoke(testPost, { method: 'POST', body: { issueId: 'any', version: 1 } })).status).toBe(401)
    expect(emailOutbox).toEqual([])
  })
})
