// test/integration/campaign-failed-masked.test.ts — the Media manager seat's holder is shown a send's failed recipients masked.
// Every person, club and event here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { invoke, resetHarness } from './harness'
import { seedAdmin, seedMember, seedSeat } from './factories'
import { onRequestGet as readCampaign } from '../../functions/api/admin/campaigns/[id]'

beforeEach(resetHarness)

describe('a send\'s failed recipients', () => {
  it('are shown masked to the Media manager seat\'s holder and whole to an LCA admin', async () => {
    const admin = await seedAdmin()
    const holder = await seedMember()
    await seedSeat({ slug: 'media-manager' }, [holder])
    await env.DB.prepare(
      `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, status, created_by) VALUES ('camp-mask', 'S', '<p>x</p>', '{}', 1, 'completed', ?)`,
    ).bind(holder).run()
    await env.DB.prepare(
      `INSERT INTO email_campaign_recipients (id, campaign_id, email, status, error) VALUES ('rec-mask', 'camp-mask', 'private.person@test.lca', 'failed', 'bounced')`,
    ).run()
    const seat = await invoke(readCampaign, { as: holder, aal: 'aal1', params: { id: 'camp-mask' } })
    expect(seat.status).toBe(200)
    expect(JSON.stringify(await seat.json())).not.toContain('private.person@test.lca')
    const whole = await invoke(readCampaign, { as: admin, params: { id: 'camp-mask' } })
    expect((await whole.json<{ failedRecipients: Array<{ email: string }> }>()).failedRecipients[0].email).toBe('private.person@test.lca')
  })
})
