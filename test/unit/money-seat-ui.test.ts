// The Money page's link: an LCA admin and the Secretary-Treasurer seat's holder, and no one else.
import { describe, expect, it } from 'vitest'
import { holdsMoneySeat } from '@/areas/admin/roles'
import { MONEY_HREF, yourToolsRows, type ToolsHolder } from '@/components/dashboard/yourTools'

const holder: ToolsHolder = {
  role: 'member', accountRole: 'member', clubId: null, isBoardMember: false, president: false, archiveSeat: false,
  mediaManager: false, directedTournaments: [], managedClubs: 0,
}
const hrefs = (h: Partial<ToolsHolder>) => yourToolsRows({ ...holder, ...h }).map((r) => r.href)

describe('who is offered Money', () => {
  it('is an LCA admin or the President or Secretary-Treasurer seat', () => {
    expect(holdsMoneySeat([{ slug: 'secretary-treasurer' }])).toBe(true)
    expect(holdsMoneySeat([{ slug: 'president' }])).toBe(true)
    expect(holdsMoneySeat([{ slug: 'vice-president' }])).toBe(false)
    expect(hrefs({ moneySeat: true })).toContain(MONEY_HREF)
    expect(hrefs({ role: 'lca_admin' })).toContain(MONEY_HREF)
    expect(hrefs({})).not.toContain(MONEY_HREF)
    expect(hrefs({ role: 'lca_observer' })).not.toContain(MONEY_HREF)
  })
})
