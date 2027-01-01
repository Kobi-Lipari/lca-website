// @vitest-environment jsdom
//
// WS14: the About page's tabs with newAbout on: addresses, the old
// governance addresses redirecting, aria-current, one main, "Last updated"
// under each tab's title, State champions as the last tab (aboutChampions is on), and
// no em or en dash or old initials in the pages' words.
import './holdChampionsPageOff'
import './holdRecordsPageOff'
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, newAbout: true, themeHeritage: false } }
})
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }) } },
}))
vi.mock('@/lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/api')>()
  const { heritageApi } = await import('./helpers/heritageAnswers')
  return { ...real, ...heritageApi, getAnnouncements: async () => ({ announcements: [] }) }
})

const { default: App } = await import('@/App')
const { AuthContext } = await import('@/contexts/auth-context')
const { visitor } = await import('./helpers/heritagePages')
const { ABOUT_TABS, aboutTabs } = await import('@/areas/governance/aboutTabs')

afterEach(cleanup)

async function site(path: string) {
  let view!: ReturnType<typeof render>
  await act(async () => {
    view = render(
      <AuthContext.Provider value={visitor()}>
        <MemoryRouter initialEntries={[path]}><App /></MemoryRouter>
      </AuthContext.Provider>,
    )
  })
  await screen.findByRole('navigation', { name: 'About' }, { timeout: 10_000 })
  await act(async () => new Promise((r) => setTimeout(r, 50)))
  return view.container
}

const TABS: Array<[string, string]> = [['/about', 'About'], ['/about/board', 'Board and regions'], ['/about/bylaws', 'Bylaws and rules'], ['/about/minutes', 'Minutes'], ['/about/champions', 'State champions']]

describe('the tabs', () => {
  it('are six, at their own addresses, and the Champions tab takes the last place with aboutChampions on', () => {
    expect(ABOUT_TABS.map((t) => t.href)).toEqual(['/about', '/history', '/about/board', '/about/bylaws', '/about/minutes', '/meeting'])
    expect(aboutTabs().map((t) => t.href)).toEqual(['/about', '/history', '/about/board', '/about/bylaws', '/about/minutes', '/meeting', '/about/champions'])
  })

  it.each(TABS)('%s marks its tab, shows Last updated, and has one main', async (path, name) => {
    const c = await site(path)
    const row = screen.getByRole('navigation', { name: 'About' })
    const current = row.querySelectorAll('[aria-current="page"]')
    expect(current).toHaveLength(1)
    expect(current[0].textContent).toBe(name)
    expect(row.querySelectorAll('a')).toHaveLength(7)
    // The Champions tab has no records of its own to date the page by, and says so.
    expect(c.querySelector('[data-slot="last-updated"]')!.textContent).toMatch(path === '/about/champions' ? /^Last updated: not yet recorded$/ : /^Last updated /)
    expect(c.querySelectorAll('main')).toHaveLength(1)
  }, 20_000)

  it.each(['/governance', '/governance/board', '/governance/bylaws', '/governance/minutes', '/governance/rules'])('%s redirects to a tab', async (path) => {
    await site(path)
    expect(screen.getByRole('navigation', { name: 'About' }).querySelector('[aria-current="page"]')).not.toBeNull()
  }, 20_000)

  it('an old address keeps the part of the page it named', async () => {
    let at = ''
    function Where() {
      const { pathname, hash } = useLocation()
      at = `${pathname}${hash}`
      return null
    }
    await act(async () => {
      render(
        <AuthContext.Provider value={visitor()}>
          <MemoryRouter initialEntries={['/governance/board#seat-card-example']}><App /><Where /></MemoryRouter>
        </AuthContext.Provider>,
      )
    })
    await screen.findByRole('navigation', { name: 'About' }, { timeout: 10_000 })
    expect(at).toBe('/about/board#seat-card-example')
  }, 20_000)
})

describe('the words', () => {
  it.each(TABS)('%s holds no em or en dash and no old initials', async (path) => {
    const c = await site(path)
    const text = c.querySelector('main')!.textContent ?? ''
    expect(text).not.toMatch(/[–—]/)
    expect(text).not.toMatch(/\bUSCF\b/)
  }, 20_000)
})

describe('the bylaws reader', () => {
  it('has a contents rail with the tournament rules and a phone contents button', async () => {
    const c = await site('/about/bylaws')
    expect(c.querySelector('nav[aria-label="Contents"] a[href="#tournament-rules"]')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Contents' })).toBeTruthy()
    expect(c.querySelector('#tournament-rules')).not.toBeNull()
  }, 20_000)
})

describe('the minutes search', () => {
  it('shows the matching sentence and a count line', async () => {
    const { fireEvent } = await import('@testing-library/react')
    await site('/about/minutes')
    fireEvent.change(screen.getByLabelText('Search minutes, bylaws and rules'), { target: { value: 'board met' } })
    await act(async () => new Promise((r) => setTimeout(r, 30)))
    expect(screen.getByRole('status').textContent).toBe('1 match: 1 in minutes, 0 in bylaws, 0 in rules')
    expect(document.querySelector('mark')).not.toBeNull()
  }, 20_000)
})
