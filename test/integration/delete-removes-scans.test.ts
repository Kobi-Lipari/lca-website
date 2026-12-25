// test/integration/delete-removes-scans.test.ts
//
// A profile that has scanned a scoresheet can still be deleted, and its scans go with it (removeScansOf,
// functions/utils/scan/remove.ts). The scanner's tables name a member with no delete action, so a parent removing a
// child who had one scanned game was answered an error and the child stayed, an LCA admin was refused the same way,
// and the photos of the child's scoresheets had no way out of the bucket. Every name is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestDelete as memberDelete } from '../../functions/api/admin/members/[id]'
import { onRequestDelete as childDelete } from '../../functions/api/me/children/[id]'
import { seedAdmin, seedMember } from './factories'
import { invoke, resetHarness } from './harness'
import { inBucket, seedChild, seedScannedGame } from './scannerFixtures'

const rows = async (sql: string, ...binds: unknown[]) => (await env.DB.prepare(sql).bind(...binds).first<{ n: number }>())!.n

beforeEach(resetHarness)

describe('deleting a profile removes what the scanner keeps about it', () => {
  it('a parent removes a child who has a scanned game: the game, its kept photo and the upload go, and the child is gone', async () => {
    const parent = await seedMember({ fullName: 'Pat Parent' })
    const child = await seedChild(parent, { fullName: 'Kit Parent' })
    const { jobId, id } = await seedScannedGame({ memberId: child, startedBy: parent, keepPhoto: true, photos: true })
    // The child's name on someone else's game, which stays.
    const other = await seedMember({ fullName: 'Olga Other' })
    const others = await seedScannedGame({ memberId: other })
    await env.DB.prepare('UPDATE scanned_games SET suggested_member_id = ?1, hidden_by = ?1 WHERE id = ?2').bind(child, others.id).run()
    expect(await inBucket(`kept/${id}/1`)).toBe(true)

    const result = await invoke(childDelete, { method: 'DELETE', as: parent, params: { id: child } })
    expect(result.status).toBe(200)
    expect(await rows('SELECT COUNT(*) AS n FROM members WHERE id = ?', child)).toBe(0)
    expect(await rows('SELECT COUNT(*) AS n FROM scanned_games WHERE member_id = ?', child)).toBe(0)
    expect(await rows('SELECT COUNT(*) AS n FROM scan_jobs WHERE id = ?', jobId)).toBe(0)
    expect(await inBucket(`kept/${id}/1`)).toBe(false)
    expect(await inBucket(`scans/${jobId}/1`)).toBe(false)
    expect(await env.DB.prepare('SELECT suggested_member_id, hidden_by FROM scanned_games WHERE id = ?').bind(others.id).first()).toEqual({ suggested_member_id: null, hidden_by: null })
  })

  it('an LCA admin deletes a member who has a scanned game', async () => {
    const admin = await seedAdmin()
    const member = await seedMember({ fullName: 'Sam Scanner' })
    const { jobId, id } = await seedScannedGame({ memberId: member, keepPhoto: true, photos: true })
    const result = await invoke(memberDelete, { method: 'DELETE', as: admin, params: { id: member } })
    expect(result.status, await result.response.clone().text()).toBe(200)
    expect(await rows('SELECT COUNT(*) AS n FROM members WHERE id = ?', member)).toBe(0)
    expect(await rows('SELECT COUNT(*) AS n FROM scanned_games WHERE id = ?', id)).toBe(0)
    expect(await rows('SELECT COUNT(*) AS n FROM scan_jobs WHERE id = ?', jobId)).toBe(0)
    expect(await inBucket(`kept/${id}/1`)).toBe(false)
  })
})
