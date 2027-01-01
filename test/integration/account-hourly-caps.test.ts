// test/integration/account-hourly-caps.test.ts — the hourly caps on one account's membership checkouts and on the US
// Chess IDs it saves. Stripe is the harness's stand-in; every person here is made up.
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestPost as membershipCheckout, MEMBERSHIP_CHECKOUTS_AN_HOUR } from '../../functions/api/membership/checkout'
import { onRequestPatch as mePatch } from '../../functions/api/me'
import { onRequestPost as addChild } from '../../functions/api/me/children'
import { onRequestPatch as editChild } from '../../functions/api/me/children/[id]'
import { USCF_ID_SAVES_AN_HOUR } from '../../functions/utils/busy'
import { seedMember } from './factories'
import { invoke, resetHarness, stripeBehavior, stripeSessions } from './harness'

// Each payment page opened here is still open and unpaid: one that was paid is recorded and nothing more is sold.
beforeEach(() => {
  resetHarness()
  stripeBehavior.sessionPaymentStatus = 'unpaid'
  stripeBehavior.sessionStatus = 'open'
})

describe('membership checkouts', () => {
  it('stop at the hour\'s count for one account, and not for another', async () => {
    const me = await seedMember()
    const start = (as: string) => invoke(membershipCheckout, { method: 'POST', as, body: { tier: 'adult' } })
    for (let i = 0; i < MEMBERSHIP_CHECKOUTS_AN_HOUR; i++) {
      expect((await start(me)).status).toBe(200)
      // Payment ids carry the millisecond they were made in.
      await new Promise((resolve) => setTimeout(resolve, 2))
    }
    expect((await start(me)).status).toBe(429)
    expect(stripeSessions).toHaveLength(MEMBERSHIP_CHECKOUTS_AN_HOUR)
    expect((await start(await seedMember())).status).toBe(200)
  })
})

describe('new US Chess IDs', () => {
  it('stop at the hour\'s count across the profile and the children', async () => {
    await seedMember({ uscfId: '99999999' })
    const me = await seedMember()
    const save = (uscfId: string) => invoke(mePatch, { method: 'PATCH', path: '/api/me', as: me, body: { uscfId } })
    const added = await invoke(addChild, { method: 'POST', as: me, body: { fullName: 'Child Sample', uscfId: '10000000' } })
    expect(added.status).toBe(201)
    const childId = (await added.json<{ children: Array<{ id: string }> }>()).children[0].id
    const edit = (uscfId: string) => invoke(editChild, { method: 'PATCH', as: me, params: { id: childId }, body: { uscfId } })
    expect((await edit('10000001')).status).toBe(200)
    for (let i = 2; i < USCF_ID_SAVES_AN_HOUR; i++) expect((await save(`1000000${i}`)).status).toBe(200)
    expect((await save('99999999')).status).toBe(429)
    expect((await save('20000000')).status).toBe(429)
    expect((await edit('99999999')).status).toBe(429)
    expect((await invoke(addChild, { method: 'POST', as: me, body: { fullName: 'Second Sample', uscfId: '99999999' } })).status).toBe(429)
    // A save that changes no ID still goes through.
    expect((await invoke(mePatch, { method: 'PATCH', path: '/api/me', as: me, body: { fullName: 'Player Sample' } })).status).toBe(200)
  })
})
