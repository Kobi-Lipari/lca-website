// @vitest-environment jsdom
//
// The governance side menu and its phone row of tabs name each page as the
// header and footer do (decision 119): with the new navigation on, the About
// menu's labels from src/lib/nav.ts (Board & Regions, Minutes), and State Champions as the last tab; with it off,
// today's header and footer labels (Board members, Meeting minutes).
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const flags = vi.hoisted(() => ({ newNav: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      newLook: true,
      themeHeritage: false,
      get newNav() {
        return flags.newNav
      },
    },
  }
})

const { GovLayout } = await import('@/areas/governance/components/GovLayout')
const { navLabel } = await import('@/lib/nav')

function draw() {
  render(
    <MemoryRouter initialEntries={['/governance/minutes']}>
      <GovLayout title="Meeting minutes" subtitle="Board meeting records">
        <p>Body</p>
      </GovLayout>
    </MemoryRouter>,
  )
  const tabs = screen.getByRole('navigation', { name: 'Governance' })
  return within(tabs).getAllByRole('link').map((link) => link.textContent)
}

afterEach(cleanup)

describe('the governance menu names', () => {
  it('with the new navigation on, uses the About menu\'s own labels', () => {
    flags.newNav = true
    expect(draw()).toEqual([navLabel('aboutLca'), navLabel('boardRegions'), navLabel('bylawsRules'), navLabel('minutes'), navLabel('stateChampions')])
    expect(navLabel('boardRegions')).toBe('Board & Regions')
    expect(navLabel('stateChampions')).toBe('State Champions')
    expect(navLabel('minutes')).toBe('Minutes')
  })

  it('with it off, keeps today\'s header and footer labels', () => {
    flags.newNav = false
    expect(draw()).toEqual(['About LCA', 'Board Members', 'Bylaws & Rules', 'Meeting Minutes', 'State Champions'])
  })

  it('names the side menu the same as the phone tabs', () => {
    flags.newNav = true
    const { container } = render(
      <MemoryRouter initialEntries={['/governance/board']}>
        <GovLayout title="Board" subtitle="Board"><p>Body</p></GovLayout>
      </MemoryRouter>,
    )
    const side = Array.from(container.querySelectorAll('aside nav a')).map((a) => a.textContent)
    expect(side).toEqual(['About LCA', 'Board & Regions', 'Bylaws & Rules', 'Minutes', 'State Champions'])
    expect(container.querySelector('aside nav a[aria-current="page"]')!.textContent).toBe('Board & Regions')
  })
})
