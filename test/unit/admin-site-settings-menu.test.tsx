// @vitest-environment jsdom
// test/unit/admin-site-settings-menu.test.tsx
// Site settings has a row in the Admin menu, for an LCA admin, whose page it is alone. Until it had one, the page was
// reached only by a line of words on the Audit log and one on Site health's Controls tab, so an admin looking for
// "turn a part of the site off" under Site and audit did not find it. Held here: the row is in the Site group only
// when asked for, sits under "Site and audit" in the folded menu and in the phone's picker, and opens the page's own
// address; and the Site photos page's link for sponsor logos opens Sponsors, where they are kept now.
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { foldGroups, homeGroups, homePath } from '@/areas/admin/adminGroups'
import { ADMIN_GUIDE, GUIDE_PATH } from '@/areas/admin/adminGuide'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/areas/admin/SitePhotosManager', () => ({ SitePhotosManager: () => null }))

const { AdminSidebar } = await import('@/areas/admin/components/AdminSidebar')
const { AdminSitePhotosPage } = await import('@/pages/AdminSitePhotosPage')

const siteRows = (settings: boolean) => homeGroups('Email', true, false, false, false, false, settings).find((g) => g.label === 'Site')!.items.map((i) => i.id)

afterEach(() => cleanup())

describe('the Site settings row of the Admin menu', () => {
  it('is in the Site group when asked for, after the other Site rows, and not otherwise', () => {
    expect(siteRows(true)).toContain('site-settings')
    expect(siteRows(true).at(-1)).toBe('site-settings')
    expect(siteRows(false)).not.toContain('site-settings')
    expect(homeGroups('Email', true).flatMap((g) => g.items).map((i) => i.id)).not.toContain('site-settings')
  })

  it('opens the page\'s own address, the one the guide gives', () => {
    expect(homePath('site-settings')).toBe('/admin/site-settings')
    expect(GUIDE_PATH['site-settings']).toBe('/admin/site-settings')
    expect(ADMIN_GUIDE['site-settings'].title).toBe('Site settings')
  })

  it('sits under Site and audit in the folded menu', () => {
    const area = foldGroups(homeGroups('Email', true, false, false, false, false, true)).find((a) => a.id === 'site')!
    expect(area.pages.map((p) => p.id)).toContain('site-settings')
  })

  it('is a link in the sidebar and a choice in the phone\'s picker when a Site page is open', () => {
    render(<MemoryRouter><AdminSidebar groups={homeGroups('Email', true, false, false, false, false, true)} current="site-health" needsAttention={0} /></MemoryRouter>)
    const nav = screen.getByRole('navigation', { name: 'Admin sections' })
    expect(within(nav).getByRole('link', { name: 'Site settings' }).getAttribute('href')).toBe('/admin/site-settings')
    const picker = document.getElementById('admin-section') as HTMLSelectElement
    expect([...picker.options].map((o) => o.value)).toContain('site-settings')
  })
})

describe('the Site photos page', () => {
  it('sends sponsor logos to Sponsors, which the President and Media manager can open, not to Site settings', () => {
    render(<MemoryRouter><AdminSitePhotosPage /></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'Sponsors: sponsor logos' }).getAttribute('href')).toBe('/admin/sponsors')
    expect(screen.queryByRole('link', { name: /Site settings/ })).toBeNull()
  })
})
