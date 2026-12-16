// test/integration/contracts/group-email-stop.test.ts
//
// Group email's own stop, POST /api/admin/campaigns/:id/stop, to its contract
// in domain/contracts/mail.ts, on the database every integration test runs
// on: the 200 with how many were not sent and how many were, and the shared
// error body for a campaign that is not sending and for one that is not
// there. The campaign is written straight into the tables, as a send that
// is going out leaves it, so nothing is sent. Every address is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { contracts, errorBodySchema } from '../../../domain/contracts'
import { onRequestPost as stopPost } from '../../../functions/api/admin/campaigns/[id]/stop'
import { seedAdmin } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'
import { stageCampaign } from '../campaignRuns'

const stop = contracts['admin/campaigns/[id]/stop'].POST

beforeEach(async () => {
  resetHarness()
  await env.DB.prepare('DELETE FROM email_campaign_recipients').run()
  await env.DB.prepare('DELETE FROM email_campaigns').run()
})

describe('POST /api/admin/campaigns/:id/stop', () => {
  it('answers to its contract', async () => {
    const admin = await seedAdmin()
    const id = await stageCampaign({ recipients: [{ email: 'player-one@contract.test.lca' }, { email: 'player-two@contract.test.lca' }] })
    await env.DB.batch([
      env.DB.prepare(`UPDATE email_campaign_recipients SET status = 'sent' WHERE id = ?`).bind(`${id}-0000`),
      env.DB.prepare('UPDATE email_campaigns SET sent_count = 1 WHERE id = ?').bind(id),
    ])
    const res = await invoke(stopPost, { as: admin, method: 'POST', params: { id } })
    expect(res.status).toBe(200)
    expect(await expectContract(res, stop.response)).toEqual({ stopped: 1, sent: 1 })
  })

  it('answers a campaign that is not sending, and one that is not there, with the error body', async () => {
    const admin = await seedAdmin()
    const id = await stageCampaign({ recipients: [] })
    await env.DB.prepare(`UPDATE email_campaigns SET status = 'completed' WHERE id = ?`).bind(id).run()
    const closed = await invoke(stopPost, { as: admin, method: 'POST', params: { id } })
    expect(closed.status).toBe(409)
    expect(await expectContract(closed, errorBodySchema)).toEqual({ error: 'This email is not sending now, so there is nothing to stop.' })
    const missing = await invoke(stopPost, { as: admin, method: 'POST', params: { id: 'campaign-no-such-one' } })
    expect(missing.status).toBe(404)
    expect(await expectContract(missing, errorBodySchema)).toEqual({ error: 'Campaign not found' })
  })
})
