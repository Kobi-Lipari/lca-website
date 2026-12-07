// test/integration/no-502.test.ts
//
// Answers a person reads, moved off 502 (decision 84's pattern): on the live
// domain the host puts its own page in place of a 502, so the site's words
// never reach anyone. Starting a payment while Stripe is down (Pay now, a
// donation) and the Facebook feed with nothing to fall back on answer 424
// instead, a status the host passes through, with the same plain words as
// before. Membership checkout, a new entry, a batch of entries and the
// scanner have their own cases in membership-tiers, registration-replays-edges
// and scan.
// Every name and address here is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { onRequestPost as donationPost } from '../../functions/api/donations/checkout'
import { onRequestGet as feedGet } from '../../functions/api/facebook-posts'
import { onRequestPost as registrationsPost } from '../../functions/api/registrations'
import { onRequestPost as payPost } from '../../functions/api/registrations/[id]/pay'
import { seedMember, seedTournament } from './factories'
import { invoke, resetHarness, stripeBehavior, stripeSessions } from './harness'

beforeEach(() => resetHarness())
afterEach(() => {
  stripeBehavior.succeed = true
})

describe('starting a payment while Stripe is down', () => {
  it('Pay now answers 424 with its words, and Pay now works again once Stripe is back', async () => {
    const member = await seedMember({ fullName: 'Player One' })
    const event = await seedTournament({ name: 'Sample Fall Open', sections: [{ name: 'Open', entryFee: 45 }] })
    await invoke(registrationsPost, { method: 'POST', as: member, body: { tournamentId: event, section: 'Open' } })
    const registrationId = stripeSessions[0].metadata.registration_id
    stripeBehavior.succeed = false
    const down = await invoke(payPost, { method: 'POST', as: member, params: { id: registrationId } })
    expect(down.status).toBe(424)
    expect(await down.json()).toEqual({ error: 'Could not start the payment process. Please try again.' })
    stripeBehavior.succeed = true
    expect((await invoke(payPost, { method: 'POST', as: member, params: { id: registrationId } })).status).toBe(200)
  })

  it('a donation answers 424 with its words', async () => {
    const member = await seedMember({ fullName: 'Player Two' })
    stripeBehavior.succeed = false
    const down = await invoke(donationPost, { method: 'POST', as: member, body: { amount: 20 } })
    expect(down.status).toBe(424)
    expect(await down.json()).toEqual({ error: 'Could not start the payment process. Please try again in a moment.' })
  })
})

describe('the Facebook feed with nothing to fall back on', () => {
  it('answers 424 with its words when it has no posts kept from before', async () => {
    await env.DB.prepare("UPDATE facebook_feed_cache SET posts_json = '[]', cached_at = NULL WHERE id = 1").run()
    const res = await invoke(feedGet, { method: 'GET' })
    expect(res.status).toBe(424)
    expect(await res.json()).toMatchObject({ error: expect.any(String) })
  })

  it('still answers 200 with the posts kept from before, marked stale, when it has some', async () => {
    const kept = [{ id: 'p1', message: 'Sample club news', createdAt: '2026-11-01T12:00:00+0000', permalinkUrl: 'https://example.org/p1', imageUrl: null, linkTitle: null, linkUrl: null }]
    await env.DB.prepare("UPDATE facebook_feed_cache SET posts_json = ?, cached_at = datetime('now') WHERE id = 1").bind(JSON.stringify(kept)).run()
    const res = await invoke(feedGet, { method: 'GET' })
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ posts: kept, stale: true })
    await env.DB.prepare("UPDATE facebook_feed_cache SET posts_json = '[]', cached_at = NULL WHERE id = 1").run()
  })
})
