// test/integration/club-photos-child-delete.test.ts
//
// A guardian's delete of a child's unused profile (DELETE
// /api/me/children/[id]) and the club photos of migration 0077 (WS09 step
// 36). A child's profile adds no photo today, but a role can change later,
// so the delete clears club_photos.added_by as the admin's member delete
// does:
// - a child named as a photo's adder is deleted, and the photo stays on its
//   club with no name, with no log line;
// - before 0077 has run, the table missing, the delete goes on with the one
//   photos line, naming neither the child nor their email.
// Every club, person and photo here is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHILD_PHOTOS_UNCLEARED_LOG, onRequestDelete as childDelete } from '../../functions/api/me/children/[id]'
import { laggingDb } from './clubTables'
import { seedClub, seedMember } from './factories'
import { invoke, resetHarness } from './harness'

beforeEach(resetHarness)
afterEach(() => {
  vi.restoreAllMocks()
})

let seq = 0

/** A made up club, a guardian and the guardian's child profile, never used. */
async function family(): Promise<{ clubId: string; guardian: string; child: string; email: string }> {
  const n = ++seq
  const clubId = await seedClub({ id: `example-photo-family-club-${n}`, name: `Example Photo Family Club ${n}`, city: 'Example City' })
  const guardian = await seedMember({ fullName: 'Parent One', email: `parent.photos.${n}@example.org` })
  const email = `junior.photos.${n}@example.org`
  const child = await seedMember({ fullName: 'Player Junior', email })
  await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(guardian, child).run()
  return { clubId, guardian, child, email }
}

const exists = async (id: string) => (await env.DB.prepare('SELECT id FROM members WHERE id = ?').bind(id).first()) !== null

describe('a guardian\'s delete of a child profile, and the club photos (WS09 step 36)', () => {
  it('deletes a child profile named as a club photo\'s adder, and the photo stays on its club with no name', async () => {
    const { clubId, guardian, child } = await family()
    const photo = await env.DB.prepare(
      `INSERT INTO club_photos (club_id, r2_key, caption, added_by) VALUES (?, ?, 'A made up photo', ?) RETURNING id`,
    ).bind(clubId, `photos/${clubId}/${crypto.randomUUID()}.jpg`, child).first<{ id: number }>()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const res = await invoke(childDelete, { method: 'DELETE', as: guardian, params: { id: child } })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ children: [] })
    expect(await exists(child)).toBe(false)
    expect(await env.DB.prepare('SELECT club_id, caption, added_by FROM club_photos WHERE id = ?').bind(photo!.id).first())
      .toEqual({ club_id: clubId, caption: 'A made up photo', added_by: null })
    expect(warn).not.toHaveBeenCalled()
  })

  it('deletes a child profile before migration 0077 has run, with the one photos line, naming no one', async () => {
    const { guardian, child, email } = await family()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const res = await invoke(childDelete, { method: 'DELETE', as: guardian, params: { id: child }, env: { DB: laggingDb({ name: 'club_photos', kind: 'table' }) } })
    expect(res.status).toBe(200)
    expect(warn.mock.calls).toEqual([[CHILD_PHOTOS_UNCLEARED_LOG]])
    expect(JSON.stringify(warn.mock.calls)).not.toContain(child)
    expect(JSON.stringify(warn.mock.calls)).not.toContain(email)
    expect(await exists(child)).toBe(false)
  })
})
