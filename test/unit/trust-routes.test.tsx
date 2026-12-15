// @vitest-environment jsdom
//
// The routes this change adds, drawn through the whole app (src/App.tsx):
// - /donate (with newMembership off) lands on the home page with the Donate dialog open, once; closing the dialog takes
//   ?donate=1 out of the address; with newMembership on it still goes to the Give page;
// - /privacy, /terms and /accessibility draw their pages with legalPages on, and "Page not found" with it off;
// - an unknown address draws "Page not found".
// The home page and the Give page are stubs; their own tests draw them.
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const held = vi.hoisted(() => ({ legal: false, give: false }))

vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      newLook: true,
      newNav: true,
      themeHeritage: false,
      get legalPages() {
        return held.legal
      },
      get newMembership() {
        return held.give
      },
    },
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }) } },
}))
vi.mock('@/lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/api')>()
  return { ...real, getAnnouncements: async () => ({ announcements: [] }) }
})
vi.mock('@/pages/HomePage', () => ({ HomePage: () => <h1>Home stub</h1> }))
vi.mock('@/pages/GivePage', () => ({ GivePage: () => <h1>Give stub</h1> }))

const { default: App } = await import('@/App')
const { AuthContext } = await import('@/contexts/auth-context')
const { visitor } = await import('./helpers/heritagePages')

afterEach(cleanup)
beforeEach(() => {
  held.legal = false
  held.give = false
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})

function Where() {
  const { pathname, search } = useLocation()
  return <output data-testid="where">{pathname}{search}</output>
}

async function site(path: string) {
  await act(async () => {
    render(
      <AuthContext.Provider value={visitor()}>
        <MemoryRouter initialEntries={[path]}><App /><Where /></MemoryRouter>
      </AuthContext.Provider>,
    )
  })
  await act(async () => new Promise((r) => setTimeout(r, 50)))
}

const where = () => screen.getByTestId('where').textContent

describe('/donate', () => {
  it('opens the home page with the Donate dialog open, and closing it clears the address', async () => {
    await site('/donate')
    expect(where()).toBe('/?donate=1')
    expect(screen.getByRole('heading', { name: 'Home stub' })).toBeTruthy()
    const dialog = await screen.findByRole('dialog', {}, { timeout: 10_000 })
    expect(within(dialog).getByText('Support the Louisiana Chess Association')).toBeTruthy()

    await userEvent.keyboard('{Escape}')
    await act(async () => new Promise((r) => setTimeout(r, 50)))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(where()).toBe('/')
  }, 20_000)

  it('does not open the dialog on the home page without being asked', async () => {
    await site('/')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('keeps going to the Give page with newMembership on', async () => {
    held.give = true
    await site('/donate')
    expect(where()).toBe('/give')
    expect(screen.getByRole('heading', { name: 'Give stub' })).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('the legal pages', () => {
  it.each([['/privacy', 'Privacy'], ['/terms', 'Terms of use'], ['/accessibility', 'Accessibility']])('%s draws its page with legalPages on', async (path, title) => {
    held.legal = true
    await site(path)
    expect(await screen.findByRole('heading', { level: 1, name: title }, { timeout: 10_000 })).toBeTruthy()
    expect(document.querySelector('[data-slot="legal-updated"]')).not.toBeNull()
  }, 20_000)

  it.each(['/privacy', '/terms', '/accessibility'])('%s draws Page not found with legalPages off', async (path) => {
    await site(path)
    expect(await screen.findByRole('heading', { level: 1, name: 'Page not found' }, { timeout: 10_000 })).toBeTruthy()
    expect(document.querySelector('[data-slot="legal-updated"]')).toBeNull()
  }, 20_000)

  it('links them in the footer with legalPages on, and not with it off', async () => {
    await site('/')
    expect(screen.queryByRole('navigation', { name: 'Legal' })).toBeNull()
    cleanup()
    held.legal = true
    await site('/')
    const legal = screen.getByRole('navigation', { name: 'Legal' })
    expect(within(legal).getAllByRole('link').map((a) => a.textContent)).toEqual(['Privacy', 'Terms', 'Accessibility'])
    expect(document.querySelector('footer')!.contains(legal)).toBe(true)
  }, 20_000)

  it('always draws the copyright line in the footer', async () => {
    await site('/')
    expect(document.querySelector('footer [data-slot="footer-legal"]')!.textContent).toContain(`© ${new Date().getFullYear()} Louisiana Chess Association.`)
  })
})

describe('an unknown address', () => {
  it('draws Page not found', async () => {
    await site('/no-such-page')
    expect(await screen.findByRole('heading', { level: 1, name: 'Page not found' }, { timeout: 10_000 })).toBeTruthy()
  }, 20_000)
})
