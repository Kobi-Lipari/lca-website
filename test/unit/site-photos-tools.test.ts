// Who is shown the Site photos row in Your tools (yourToolsRows in src/components/dashboard/yourTools.ts), the seats the
// session's rule reads (holdsSitePhotosSeat in src/areas/admin/roles.ts), and the Admin sidebar's row (homeGroups). The server
// reads the seats again at each request (test/integration/contracts/site-photos.test.ts); this only draws the links. Every
// person here is made up.
import { describe, expect, it } from 'vitest'
import { holdsSitePhotosSeat } from '@/areas/admin/roles'
import { homeGroups } from '@/areas/admin/adminGroups'
import { FEATURES, type Features } from '@/lib/features'
import { SITE_PHOTOS_HREF, yourToolsRows, type ToolsHolder } from '@/components/dashboard/yourTools'

const base: ToolsHolder = {
  role: 'member', accountRole: 'member', clubId: null, isBoardMember: false, president: false, archiveSeat: false, mediaManager: false, directedTournaments: [], managedClubs: 0,
}
const on = { ...FEATURES, sitePhotos: true, siteSettings: true } as Features
const off = { ...FEATURES, sitePhotos: false, siteSettings: true } as Features
const row = (holder: ToolsHolder, features: Features) => yourToolsRows(holder, features).find((r) => r.id === 'site-photos')

describe('the seats the site photos read', () => {
  it('are the President seat and the Media manager seat, by their link names', () => {
    expect(holdsSitePhotosSeat([{ slug: 'president' }])).toBe(true)
    expect(holdsSitePhotosSeat([{ slug: 'treasurer' }, { slug: 'media-manager' }])).toBe(true)
    expect(holdsSitePhotosSeat([{ slug: 'treasurer' }, { slug: 'secretary' }])).toBe(false)
    expect(holdsSitePhotosSeat([])).toBe(false)
  })
})

describe('the Site photos row of Your tools', () => {
  it('goes to an LCA admin and to the holders of the two seats, to no one else', () => {
    expect(row({ ...base, role: 'lca_admin' }, on)).toMatchObject({ name: 'Site photos', href: SITE_PHOTOS_HREF })
    expect(row({ ...base, photosSeat: true }, on)).toMatchObject({ href: '/admin/site-photos' })
    expect(row({ ...base, role: 'lca_officer', isBoardMember: true }, on)).toBeUndefined()
    expect(row({ ...base, role: 'lca_observer' }, on)).toBeUndefined()
    expect(row({ ...base, role: 'club_rep', clubId: 'c1' }, on)).toBeUndefined()
    expect(row(base, on)).toBeUndefined()
  })
  it('is not shown while its switch is off, or while Site settings, which it is kept in, is off', () => {
    expect(row({ ...base, role: 'lca_admin' }, off)).toBeUndefined()
    expect(row({ ...base, photosSeat: true }, off)).toBeUndefined()
    expect(row({ ...base, role: 'lca_admin' }, { ...on, siteSettings: false } as Features)).toBeUndefined()
  })
})

describe('the Admin sidebar', () => {
  it('has the Site photos row in the Site group only when asked for', () => {
    const items = (photos: boolean) => homeGroups('Email', true, false, false, photos).find((g) => g.label === 'Site')!.items.map((i) => i.id)
    // Site health leads the group now that controlRoom is on.
    expect(items(false)).toEqual(['site-health', 'site'])
    expect(items(true)).toEqual(['site-health', 'site', 'site-photos'])
  })
})
