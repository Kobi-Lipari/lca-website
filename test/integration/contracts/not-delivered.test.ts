// test/integration/contracts/not-delivered.test.ts
// GET /api/admin/mail/not-delivered and POST /api/admin/mail/not-delivered/clear keep their contracts
// (domain/contracts/notDelivered.ts), through the real handlers, with the mail tools' switch set through a getter on
// the mocked switches module, and their refusals keep the error body's. Every address here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts, errorBodySchema, fieldErrorBodySchema } from '../../../domain/contracts'
import { onRequestGet as listGet } from '../../../functions/api/admin/mail/not-delivered'
import { onRequestPost as clearPost } from '../../../functions/api/admin/mail/not-delivered/clear'
import { seedAdmin, seedMember } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

const flags = vi.hoisted(() => ({ toolsOn: true }))
vi.mock('../../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_TOOLS_ON() {
      return flags.toolsOn
    },
  }
})

beforeEach(async () => {
  resetHarness()
  flags.toolsOn = true
  await env.DB.prepare('DELETE FROM mail_do_not_send').run()
})

describe('the Not delivered list keeps its contracts', () => {
  it('answers the list, empty and with rows, and a clear', async () => {
    const admin = await seedAdmin()
    await expectContract(await invoke(listGet, { as: admin }), contracts['admin/mail/not-delivered'].GET.response)
    await env.DB.prepare(`INSERT INTO mail_do_not_send (address, reason, detail, created_at) VALUES ('gone@sample.test.lca', 'bounce', 'General', '2026-12-01 12:00:00')`).run()
    await env.DB.prepare(`INSERT INTO mail_contacts (id, address, complained_at) VALUES ('contact-contract-1', 'spam@sample.test.lca', '2026-12-01T13:00:00.000Z') ON CONFLICT DO NOTHING`).run()
    const listed = await expectContract(await invoke(listGet, { as: admin }), contracts['admin/mail/not-delivered'].GET.response)
    expect(listed.addresses.length).toBeGreaterThan(0)
    expect(contracts['admin/mail/not-delivered/clear'].POST.request.safeParse({ address: 'gone@sample.test.lca' }).success).toBe(true)
    const cleared = await invoke(clearPost, { method: 'POST', as: admin, body: { address: 'gone@sample.test.lca' } })
    expect(cleared.status).toBe(200)
    await expectContract(cleared, contracts['admin/mail/not-delivered/clear'].POST.response)
  })

  it('answers a refusal, a missing address and the switch unset with an error body, and a bad body with its fields', async () => {
    const admin = await seedAdmin()
    await expectContract(await invoke(listGet, { as: await seedMember() }), errorBodySchema)
    await expectContract(await invoke(clearPost, { method: 'POST', as: admin, body: { address: 'never@sample.test.lca' } }), errorBodySchema)
    await expectContract(await invoke(clearPost, { method: 'POST', as: admin, body: {} }), fieldErrorBodySchema)
    flags.toolsOn = false
    await expectContract(await invoke(listGet, { as: admin }), errorBodySchema)
  })

  it('the contract is strict: a key it does not name and a reason it does not know are refused', () => {
    const answer = contracts['admin/mail/not-delivered'].GET.response
    const row = { address: 'gone@sample.test.lca', reason: 'bounce', detail: null, at: '2026-12-01 12:00:00', clearable: true }
    const body = { since: '2026-11-28 03:29:00', addresses: [row], more: false, bounceRate: { bounces: 1, sent: 10, percent: 10 } }
    expect(answer.safeParse(body).success).toBe(true)
    expect(answer.safeParse({ ...body, addresses: [{ ...row, memberId: 'm-1' }] }).success).toBe(false)
    expect(answer.safeParse({ ...body, addresses: [{ ...row, reason: 'unknown' }] }).success).toBe(false)
  })
})
