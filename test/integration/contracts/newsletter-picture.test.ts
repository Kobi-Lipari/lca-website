// test/integration/contracts/newsletter-picture.test.ts
// POST /api/admin/mail/newsletter/picture keeps its contract (domain/contracts/newsletter.ts), through the real handler,
// with pictures switched on through a getter on the mocked switches module, and its refusals keep the error body's.
// Every address and word here is made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts, errorBodySchema } from '../../../domain/contracts'
import { onRequestPost as picturePost } from '../../../functions/api/admin/mail/newsletter/picture'
import { seedAdmin, seedMember } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

const flags = vi.hoisted(() => ({ picturesOn: true }))
vi.mock('../../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_PICTURES_ON() {
      return flags.picturesOn
    },
  }
})

/** The head of a JPEG 600 by 400 pixels: enough for the server, which reads no more. */
const JPEG = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
  0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0x90, 0x02, 0x58, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01, 0xff, 0xd9,
])

const upload = (as: string, body: Uint8Array, type = 'image/jpeg') =>
  invoke(picturePost, { method: 'POST', as, path: '/api/admin/mail/newsletter/picture', headers: { 'Content-Type': type }, rawBody: body as unknown as string })

beforeEach(() => {
  resetHarness()
  flags.picturesOn = true
})

describe('a newsletter letter\'s picture keeps its contract', () => {
  it('answers the picture\'s address and size, and its refusals in the error body', async () => {
    const admin = await seedAdmin()
    const kept = await expectContract(await upload(admin, JPEG), contracts['admin/mail/newsletter/picture'].POST.response)
    expect(kept).toMatchObject({ width: 600, height: 400 })
    const refused = await upload(admin, JPEG, 'image/png')
    expect(refused.status).toBe(400)
    expect(errorBodySchema.safeParse(await refused.json()).success).toBe(true)
    const member = await seedMember({ fullName: 'Player Two', email: 'player-two@contract-picture.test.lca' })
    const denied = await upload(member, JPEG)
    expect(denied.status).toBe(403)
    expect(errorBodySchema.safeParse(await denied.json()).success).toBe(true)
  })
})
