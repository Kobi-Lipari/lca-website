// The annual meeting's three methods keep their contracts (domain/contracts/meeting.ts), through the real handlers.
// Every value here is made up.
import { beforeEach, describe, expect, it } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { onRequestGet as adminGet, onRequestPatch as adminPatch } from '../../../functions/api/admin/meeting'
import { onRequestGet as publicGet } from '../../../functions/api/meeting'
import { seedAdmin } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

beforeEach(() => resetHarness())

const OTHERS = { title: '', intro: '', startsAt: '', lengthMinutes: '', agenda: '', bannerLeadHours: '', banner: '' }
const SAMPLE = { ...OTHERS, joinUrl: 'https://example.zoom.us/my/lcasample', meetingId: '100 000 000', passcode: 'sample1', dialIn: '+1 555 010 0100' }

describe('the annual meeting contracts', () => {
  it('keeps the public answer, empty and filled', async () => {
    const admin = await seedAdmin()
    await expectContract(await invoke(publicGet, {}), contracts['meeting'].GET.response)
    await expectContract(await invoke(adminPatch, { method: 'PATCH', as: admin, body: { ...SAMPLE, passcode: '' } }), contracts['admin/meeting'].PATCH.response)
    const body = await expectContract(await invoke(publicGet, {}), contracts['meeting'].GET.response)
    expect(body.meeting.passcode).toBeUndefined()
  })

  it('keeps the Admin read, and the save request', async () => {
    const admin = await seedAdmin()
    expect(contracts['admin/meeting'].PATCH.request?.safeParse(SAMPLE).success).toBe(true)
    await expectContract(await invoke(adminGet, { as: admin }), contracts['admin/meeting'].GET.response)
  })
})
