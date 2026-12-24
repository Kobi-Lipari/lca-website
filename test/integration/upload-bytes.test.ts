// test/integration/upload-bytes.test.ts — a picture upload is read by its first bytes, not by what the request calls it.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { invoke, resetHarness } from './harness'
import { seedAdmin, seedClub } from './factories'
import { onRequestPost as logoPost } from '../../functions/api/admin/clubs/[id]/logo'
import { onRequestPost as officerPost } from '../../functions/api/admin/officer-photo'
import { pictureTypeOf } from '../../functions/utils/imageBytes'

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])
const NOT_A_PICTURE = '<svg xmlns="http://www.w3.org/2000/svg"></svg>'

beforeEach(resetHarness)

const send = (handler: typeof logoPost, as: string, rawBody: unknown, extra: { params?: Record<string, string>; path?: string }) =>
  invoke(handler, { method: 'POST', as, headers: { 'Content-Type': 'image/jpeg' }, rawBody: rawBody as string, ...extra })

describe('picture uploads', () => {
  it('reads the four picture types by their opening bytes and nothing else', () => {
    const of = (bytes: number[]) => pictureTypeOf(new Uint8Array(bytes).buffer)
    const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0))
    expect(of([0xff, 0xd8, 0xff])).toBe('image/jpeg')
    expect(of([...PNG])).toBe('image/png')
    expect(of(ascii('RIFF0000WEBP'))).toBe('image/webp')
    expect(of(ascii('GIF89a'))).toBe('image/gif')
    for (const other of ['', 'RIFF0000WAVE', '%PDF-1.7', NOT_A_PICTURE]) expect(of(ascii(other))).toBeNull()
  })

  it('refuses a club logo or officer photo that is no picture, and keeps one under the type it is', async () => {
    const admin = await seedAdmin()
    const clubId = await seedClub()
    const logo = (body: unknown) => send(logoPost, admin, body, { params: { id: clubId } })
    expect((await logo(NOT_A_PICTURE)).status).toBe(400)
    expect(await env.CLUB_LOGOS.head(`clubs/${clubId}/logo.jpg`)).toBeNull()
    expect((await logo(PNG)).status).toBe(200)
    expect((await env.CLUB_LOGOS.head(`clubs/${clubId}/logo.jpg`))?.httpMetadata?.contentType).toBe('image/png')
    const officer = await send(officerPost, admin, NOT_A_PICTURE, { path: `/api/admin/officer-photo?member=${admin}` })
    expect(officer.status).toBe(400)
  })
})
