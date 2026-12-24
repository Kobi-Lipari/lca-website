// @vitest-environment jsdom
// test/unit/admin-second-step-note.test.tsx
// Sponsors and Site photos, opened by someone the server refuses for want of the second sign-in step (an LCA admin, or
// the President or Media manager seat's holder, signed in with a password alone): the page says two-factor sign-in is
// needed and links to Account security. Sponsors once said "could not be loaded. Reload the page to try again", which
// no reload could mend, and Site photos gave the server's words with no link. Any other failed load still reads as a
// failed load, and says nothing of two-factor sign-in.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/http'
import { needsSecondStep } from '@/areas/admin/secondStep'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const calls = vi.hoisted(() => ({ sponsors: null as unknown, photos: null as unknown }))
vi.mock('@/areas/admin/sponsorsApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/areas/admin/sponsorsApi')>()),
  adminGetSponsors: () => Promise.reject(calls.sponsors),
}))
vi.mock('@/areas/admin/sitePhotosApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/areas/admin/sitePhotosApi')>()),
  adminGetSitePhotos: () => Promise.reject(calls.photos),
}))

const { SponsorsSettings } = await import('@/areas/admin/SponsorsSettings')
const { SitePhotosManager } = await import('@/areas/admin/SitePhotosManager')

const refusedForSecondStep = (words: string) => new ApiError(words, 403, { body: { error: words, mfaRequired: true } })
const draw = (page: React.ReactNode) => render(<MemoryRouter>{page}</MemoryRouter>)

afterEach(() => cleanup())

describe('needsSecondStep', () => {
  it('is true only for a 403 that carries mfaRequired', () => {
    expect(needsSecondStep(refusedForSecondStep('x'))).toBe(true)
    expect(needsSecondStep(new ApiError('Forbidden', 403, { body: { error: 'Forbidden' } }))).toBe(false)
    expect(needsSecondStep(new ApiError('x', 500, { body: { mfaRequired: true } }))).toBe(false)
    expect(needsSecondStep(new Error('offline'))).toBe(false)
  })
})

describe('Sponsors', () => {
  it('says two-factor sign-in is needed, with the link to set it up, and never says to reload', async () => {
    calls.sponsors = refusedForSecondStep('Two-factor sign-in is required to manage the sponsors. Set it up in your account security settings.')
    draw(<SponsorsSettings />)
    const note = await screen.findByRole('alert')
    expect(note.textContent).toContain('Two-factor sign-in is needed to manage the sponsors.')
    expect(screen.getByRole('link', { name: 'Set it up in your account security settings' }).getAttribute('href')).toBe('/account/security')
    expect(document.body.textContent).not.toContain('Reload the page')
  })

  it('still says the sponsors could not be loaded for any other failure', async () => {
    calls.sponsors = new ApiError('Something went wrong', 500)
    draw(<SponsorsSettings />)
    const note = await screen.findByRole('alert')
    expect(note.textContent).toContain('The sponsors could not be loaded.')
    expect(screen.queryByRole('link', { name: /account security/ })).toBeNull()
  })
})

describe('Site photos', () => {
  it('says two-factor sign-in is needed, with the link to set it up', async () => {
    calls.photos = refusedForSecondStep('Two-factor sign-in is required to manage the site photos. Set it up in your account security settings.')
    draw(<SitePhotosManager />)
    const note = await screen.findByRole('alert')
    expect(note.textContent).toContain('Two-factor sign-in is needed to manage the site photos.')
    expect(screen.getByRole('link', { name: 'Set it up in your account security settings' }).getAttribute('href')).toBe('/account/security')
  })

  it('still gives the failure\'s own words for any other failure', async () => {
    calls.photos = new ApiError('Could not read the photos', 500)
    draw(<SitePhotosManager />)
    expect((await screen.findByRole('alert')).textContent).toBe('Could not read the photos')
  })
})
