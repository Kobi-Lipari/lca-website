// test/integration/membership-refund-take-back.test.ts
//
// A membership payment refunded in full, or lost to a dispute, takes back the time it bought and nothing else
// (functions/utils/membership/membershipTerms.ts, reached from the Stripe webhook). Payments are activated by the site's
// own code, so what is taken back is what was really added. Every name is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { emailOutbox, invoke, resetHarness, signStripePayload } from './harness'
import { seedMember } from './factories'
import { onRequestPost as webhookPost } from '../../functions/api/stripe/webhook'
import { activateMembershipPayment, renewalExpiry } from '../../functions/utils/membership/membershipActivation'
import { syncFamilyCoverage } from '../../functions/utils/family'
import { scanDay } from '../../domain/scanner/scanDay'

beforeEach(resetHarness)

let n = 0
async function send(type: string, object: Record<string, unknown>, id = `evt_take_${++n}`) {
  const rawBody = JSON.stringify({ id, type, data: { object } })
  return invoke(webhookPost, { method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) } })
}
const refund = (intent: string, dollars = 30, id?: string) =>
  send('charge.refunded', { id: `ch_${intent}`, payment_intent: intent, amount: dollars * 100, amount_refunded: dollars * 100, refunded: true }, id)

/** Pays for a membership the way the site records one, and answers the charge's payment intent. */
async function buy(memberId: string, tier = 'adult', intent = `pi_take_${++n}`): Promise<string> {
  const id = `pay-take-${++n}`
  await env.DB.prepare("INSERT INTO payments (id, member_id, amount, type, reference_id, status) VALUES (?, ?, 30, 'membership', ?, 'pending')").bind(id, memberId, tier).run()
  expect(await activateMembershipPayment(env.DB, { paymentId: id, memberId, paymentIntent: intent })).toBe('activated')
  return intent
}
const day = (offset: number) => new Date(Date.parse(scanDay()) + offset * 86_400_000).toISOString().slice(0, 10)
const held = async (id: string) =>
  (await env.DB.prepare('SELECT membership_status AS status, membership_expiry AS expiry, membership_type AS type FROM members WHERE id = ?').bind(id)
    .first<{ status: string; expiry: string | null; type: string | null }>())!
const set = (id: string, status: string, expiry: string | null, type: string | null = null) =>
  env.DB.prepare('UPDATE members SET membership_status = ?, membership_expiry = ?, membership_type = ? WHERE id = ?').bind(status, expiry, type, id).run()
const note = () => emailOutbox.filter((m) => m.to === 'contact@louisianachess.org').at(-1)!.text
const logged = async (id: string) =>
  ((await env.DB.prepare("SELECT detail, actor_label FROM admin_audit_log WHERE action = 'membership_refunded' AND target_member_id = ?").bind(id).all<{ detail: string; actor_label: string }>()).results)
async function child(guardian: string, fullName: string) {
  const id = await seedMember({ fullName, membershipStatus: 'none' })
  await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(guardian, id).run()
  return id
}

describe('a first membership refunded in full', () => {
  it('ends, is logged, and the email says so, once however often Stripe sends the event', async () => {
    const id = await seedMember({ fullName: 'Ada Sample', membershipStatus: 'none' })
    const intent = await buy(id)
    expect((await held(id)).status).toBe('active')
    expect((await refund(intent, 30, 'evt_take_same')).status).toBe(200)
    expect(await held(id)).toEqual({ status: 'none', expiry: null, type: null })
    expect(note()).toContain('Ada Sample: the membership time this payment bought was taken back, and the membership has ended.')
    const rows = await logged(id)
    expect(rows).toHaveLength(1)
    expect(rows[0].actor_label).toBe('the site')
    expect(JSON.parse(rows[0].detail)).toEqual({ from: { status: 'active', expiry: renewalExpiry(null) }, to: { status: 'none', expiry: null }, why: 'refund' })

    // The same event again, then a dispute over the same charge: nothing more is taken.
    const sent = emailOutbox.length
    await refund(intent, 30, 'evt_take_same')
    expect(emailOutbox).toHaveLength(sent)
    await buy(id)
    const after = await held(id)
    await refund(intent, 30, 'evt_take_same')
    await send('charge.dispute.closed', { id: 'dp_take', payment_intent: intent, amount: 3000, status: 'lost' })
    expect(await held(id)).toEqual(after)
    expect(note()).toContain('was already taken back')
    expect(await logged(id)).toHaveLength(1)
  })

  it('goes back to the term held before it, or to expired when that has passed', async () => {
    const early = await seedMember({ fullName: 'Early Renewer' })
    await set(early, 'active', day(40), 'adult')
    await refund(await buy(early, 'senior'))
    expect(await held(early)).toEqual({ status: 'active', expiry: day(40), type: 'adult' })
    expect(note()).toContain('The rest of the membership runs until')

    const lapsed = await seedMember({ fullName: 'Late Renewer' })
    await set(lapsed, 'active', day(-10), 'adult')
    await refund(await buy(lapsed))
    expect(await held(lapsed)).toEqual({ status: 'expired', expiry: day(-10), type: 'adult' })
  })

  it('is taken back after the nightly run has ended it', async () => {
    const id = await seedMember({ membershipStatus: 'none' })
    const intent = await buy(id)
    await env.DB.prepare('UPDATE membership_terms SET day = ?, after_expiry = ? WHERE member_id = ?').bind(day(-370), day(-5), id).run()
    await set(id, 'expired', day(-5), 'adult')
    await refund(intent)
    expect(await held(id)).toEqual({ status: 'none', expiry: null, type: null })
  })
})

describe('time bought separately', () => {
  it('stays, whichever of two payments is refunded, and both refunded leave nothing', async () => {
    for (const order of [[0, 1], [1, 0]]) {
      const id = await seedMember({ membershipStatus: 'none' })
      const paid = [await buy(id), await buy(id)]
      expect((await held(id)).expiry).toBe(renewalExpiry(renewalExpiry(null)))
      await refund(paid[order[0]])
      expect(await held(id)).toEqual({ status: 'active', expiry: renewalExpiry(null), type: 'adult' })
      await refund(paid[order[1]])
      expect(await held(id)).toEqual({ status: 'none', expiry: null, type: null })
    }
  })

  it('bought after a gap starts from the day it was paid', async () => {
    const id = await seedMember({ membershipStatus: 'none' })
    const first = await buy(id)
    // As if the first was paid 300 days ago, the second 100 days ago.
    const a1 = renewalExpiry(null, new Date(`${day(-300)}T18:00:00Z`))
    await env.DB.prepare('UPDATE membership_terms SET day = ?, after_expiry = ? WHERE member_id = ?').bind(day(-300), a1, id).run()
    await set(id, 'active', a1, 'adult')
    await buy(id)
    await env.DB.prepare('UPDATE membership_terms SET day = ? WHERE member_id = ? AND before_expiry = ?').bind(day(-100), id, a1).run()
    await refund(first)
    expect((await held(id)).expiry).toBe(renewalExpiry(null, new Date(`${day(-100)}T18:00:00Z`)))
  })
})

describe('a Family payment', () => {
  it('is taken back from everyone on it, and a child keeps what is theirs', async () => {
    const parent = await seedMember({ fullName: 'Pat Parent', membershipStatus: 'none' })
    const [one, two] = [await child(parent, 'Child One'), await child(parent, 'Child Two')]
    await buy(two, 'scholastic')
    const own = await held(two)
    const intent = await buy(parent, 'family')
    // A child added later is covered by the same payment.
    const three = await child(parent, 'Child Three')
    await syncFamilyCoverage(env.DB, parent)
    for (const id of [one, two, three]) expect(await held(id)).toMatchObject({ status: 'active', type: 'family' })

    await refund(intent)
    expect(await held(parent)).toEqual({ status: 'none', expiry: null, type: null })
    expect(await held(one)).toEqual({ status: 'none', expiry: null, type: null })
    expect(await held(three)).toEqual({ status: 'none', expiry: null, type: null })
    expect(await held(two)).toEqual(own)
    for (const name of ['Pat Parent', 'Child One', 'Child Two', 'Child Three']) expect(note()).toContain(`${name}: the membership time this payment bought was taken back`)
    expect(await logged(one)).toHaveLength(1)
  })

  it('refunded once of two leaves the family the year the other bought', async () => {
    for (const which of [0, 1]) {
      const parent = await seedMember({ membershipStatus: 'none' })
      const kid = await child(parent, 'Child Four')
      const paid = [await buy(parent, 'family'), await buy(parent, 'family')]
      await refund(paid[which])
      expect(await held(parent)).toEqual({ status: 'active', expiry: renewalExpiry(null), type: 'family' })
      expect(await held(kid)).toEqual({ status: 'active', expiry: renewalExpiry(null), type: 'family' })
    }
  })

  it('and a child\'s own payment on one charge are both taken back', async () => {
    const parent = await seedMember({ membershipStatus: 'none' })
    const kid = await child(parent, 'Child Five')
    await buy(kid, 'scholastic', 'pi_take_shared')
    await buy(parent, 'family', 'pi_take_shared')
    await refund('pi_take_shared', 60)
    expect(await held(parent)).toEqual({ status: 'none', expiry: null, type: null })
    expect(await held(kid)).toEqual({ status: 'none', expiry: null, type: null })
  })

  it('leaves a child whose date was set by hand, and says so, while the others are changed', async () => {
    const parent = await seedMember({ membershipStatus: 'none' })
    const [one, two] = [await child(parent, 'Child Six'), await child(parent, 'Child Seven')]
    const intent = await buy(parent, 'family')
    await set(two, 'active', day(500), 'family')
    await refund(intent)
    expect((await held(one)).status).toBe('none')
    expect(await held(two)).toEqual({ status: 'active', expiry: day(500), type: 'family' })
    expect(note()).toContain('Child Seven: the membership was not changed, because it was changed another way after this payment')
  })
})

describe('what cannot be worked out is left alone', () => {
  it('an expiry changed by hand since, and everyone covered by it', async () => {
    const parent = await seedMember({ fullName: 'Hand Edited', membershipStatus: 'none' })
    const kid = await child(parent, 'Child Eight')
    const intent = await buy(parent, 'family')
    await set(parent, 'active', day(800), 'family')
    const before = [await held(parent), await held(kid)]
    await refund(intent)
    expect([await held(parent), await held(kid)]).toEqual(before)
    expect(note()).toContain('Hand Edited: the membership was not changed')
    expect(note()).toContain('Child Eight: the membership was not changed')
    expect(note()).toContain('change it on the member\'s admin page')
    expect(await logged(parent)).toHaveLength(0)
  })

  it('a date changed by hand between two payments, when the earlier one is refunded', async () => {
    const id = await seedMember({ membershipStatus: 'none' })
    const first = await buy(id)
    await set(id, 'active', day(700), 'adult')
    const second = await buy(id)
    const before = await held(id)
    await refund(first)
    expect(await held(id)).toEqual(before)
    // The later one is certain: it took the hand-set date and added a year.
    await refund(second)
    expect(await held(id)).toEqual({ status: 'active', expiry: day(700), type: 'adult' })
  })
})

describe('what does not take anything back', () => {
  it('a part refund, a dispute opened, won, or lost over a part', async () => {
    const id = await seedMember({ membershipStatus: 'none' })
    const intent = await buy(id)
    const before = await held(id)
    await send('charge.refunded', { id: 'ch_p', payment_intent: intent, amount: 3000, amount_refunded: 1000, refunded: false })
    await send('charge.dispute.created', { id: 'dp_o', payment_intent: intent, amount: 3000, status: 'needs_response' })
    await send('charge.dispute.closed', { id: 'dp_w', payment_intent: intent, amount: 3000, status: 'won' })
    await send('charge.dispute.closed', { id: 'dp_l', payment_intent: intent, amount: 1000, status: 'lost' })
    expect(await held(id)).toEqual(before)
    await send('charge.dispute.closed', { id: 'dp_all', payment_intent: intent, amount: 3000, status: 'lost' })
    expect((await held(id)).status).toBe('none')
    expect(JSON.parse((await logged(id))[0].detail)).toMatchObject({ why: 'dispute' })
  })
})

describe('a database without the terms table yet', () => {
  it('still turns a membership on and covers the children, and a refund leaves them and says so', async () => {
    await env.DB.prepare('ALTER TABLE membership_terms RENAME TO membership_terms_away').run()
    try {
      const parent = await seedMember({ fullName: 'Early Build', membershipStatus: 'none' })
      const kid = await child(parent, 'Child Nine')
      const intent = await buy(parent, 'family')
      expect((await held(kid)).status).toBe('active')
      await refund(intent)
      expect((await held(parent)).status).toBe('active')
      expect(note()).toContain('Early Build: the membership was not changed, nor any child\'s on it')
    } finally {
      await env.DB.prepare('ALTER TABLE membership_terms_away RENAME TO membership_terms').run()
    }
  })
})
