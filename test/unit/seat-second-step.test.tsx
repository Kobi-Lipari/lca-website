// The authenticator switch's words: who is told what, and nobody it does not ask.
import { describe, expect, it } from 'vitest'

import { secondStepOpens, switchCovers } from '@/areas/admin/secondStepNeeded'
import { yourToolsRows, type ToolsHolder } from '@/components/dashboard/yourTools'
import { FEATURES } from '@/lib/features'

const seat = (slug: string) => [{ slug }]

describe('who the authenticator switch covers', () => {
  it('is the President, the Secretary - Treasurer, the Media manager and the read-only roles, never an LCA admin', () => {
    expect(switchCovers('member', seat('president'))).toBe(true)
    expect(switchCovers('member', seat('secretary-treasurer'))).toBe(true)
    expect(switchCovers('lca_observer', [])).toBe(true)
    expect(switchCovers('lca_officer', [])).toBe(true)
    expect(switchCovers('lca_admin', seat('president'))).toBe(false)
    expect(switchCovers('member', seat('media-manager'))).toBe(true)
    for (const slug of ['vice-president', 'scholastic-director']) expect(switchCovers('member', seat(slug))).toBe(false)
  })

  it('names nothing while the switch is off, and each seat’s own parts while it is on', () => {
    for (const slug of ['president', 'secretary-treasurer', 'media-manager']) expect(secondStepOpens('member', seat(slug), false), slug).toBeNull()
    expect(secondStepOpens('lca_observer', [], false)).toBeNull()
    expect(secondStepOpens('member', seat('president'), true)).toContain('mail archive, sponsors and site photos')
    expect(secondStepOpens('member', seat('secretary-treasurer'), true)).toContain('member list')
    expect(secondStepOpens('member', seat('media-manager'), true)).toBe('change sponsors and site photos')
    expect(secondStepOpens('member', [], true)).toBeNull()
  })
})

describe('every page a seat opens has a row on My LCA', () => {
  const holder: ToolsHolder = {
    role: 'member', accountRole: 'member', clubId: null, isBoardMember: true, president: false, archiveSeat: false,
    mediaManager: false, directedTournaments: [], managedClubs: 0,
  }
  const ids = (over: Partial<ToolsHolder>) => yourToolsRows({ ...holder, ...over }, FEATURES).map((r) => r.id)

  it('for a plain member who holds the seat', () => {
    expect(ids({ president: true, archiveSeat: true, sponsorSeat: true, photosSeat: true })).toEqual(['email', 'meeting', 'documents', 'mail-archive', 'sponsors', 'site-photos', 'board-inbox'])
    expect(ids({ treasurerSeat: true, archiveSeat: true })).toEqual(['documents', 'mail-archive', 'member-list', 'board-inbox'])
    expect(ids({ mediaManager: true, sponsorSeat: true, photosSeat: true })).toEqual(['email', 'news-posts', 'meeting', 'sponsors', 'site-photos', 'board-inbox'])
    expect(ids({ regionalSeat: true })).toEqual(['board-inbox', 'my-region'])
    expect(ids({})).toEqual(['board-inbox'])
  })
})
