// @vitest-environment jsdom
//
// The colophon footer is the home page's alone: with footerColophon on, "/" draws it and every other page keeps the new
// footer with all its links (build spec 5.10 asks for the colophon on the homepage; the inner pages' footer links, such as
// Scanner, Calendar, Results, Club map, Minutes and the help pages, stay where decision 121 put them).
import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.DECLARED_SWITCHES, homeV2: false, navyFamily: false, newLook: true, newNav: true, footerColophon: true } }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const { Footer } = await import('@/components/layout/Footer')
const auth = { user: null, member: null, role: 'member', managedClubs: [] } as unknown as AuthContextValue

function at(path: string) {
  return render(<AuthContext.Provider value={auth}><MemoryRouter initialEntries={[path]}><Footer /></MemoryRouter></AuthContext.Provider>)
}
afterEach(cleanup)

describe('the colophon footer', () => {
  it('is drawn on the home page', () => {
    const { container } = at('/')
    expect(container.querySelector('[data-slot="site-footer"][data-variant="colophon"]')).not.toBeNull()
  })

  it.each(['/about', '/tournaments', '/contact', '/champions'])('is not drawn on %s, which keeps the new footer', (path) => {
    const { container } = at(path)
    expect(container.querySelector('[data-slot="site-footer"]')).not.toBeNull()
    expect(container.querySelector('[data-variant="colophon"]')).toBeNull()
  })
})
