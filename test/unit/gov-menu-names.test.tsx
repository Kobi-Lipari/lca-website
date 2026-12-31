// @vitest-environment jsdom
//
// The governance side menu and its phone row of tabs name each page as the
// header and footer do (decision 119): with the new navigation on, the About
// menu's labels from src/lib/nav.ts (Board and regions, Minutes), and Annual meeting and State champions as the last two tabs (decision 123); with it off,
// today's header and footer labels (Board members, Meeting minutes).
import './holdChampionsPageOff'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const flags = vi.hoisted(() => ({ newNav: true, newAbout: false, aboutChampions: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      // On since the governance tidy-up's switch-on; held off here, so the pages are as they were. test/unit/governance-tidy.test.tsx holds them with it on.
      governanceTidy: false,
      // The About page's tabs (newAbout and aboutChampions) are on since their switch-on; held off here, so the menu is the governance pages' own, as it was.
      // The last test below holds the menu with them on.
      get newAbout() {
        return flags.newAbout
      },
      get aboutChampions() {
        return flags.aboutChampions
      },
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

afterEach(() => {
  cleanup()
  flags.newAbout = false
  flags.aboutChampions = false
})

describe('the governance menu names', () => {
  it('with the new navigation on, uses the About menu\'s own labels', () => {
    flags.newNav = true
    expect(draw()).toEqual([navLabel('aboutLca'), navLabel('boardRegions'), navLabel('bylawsRules'), navLabel('minutes'), navLabel('annualMeeting'), navLabel('stateChampions')])
    expect(navLabel('boardRegions')).toBe('Board and regions')
    expect(navLabel('stateChampions')).toBe('State champions')
    expect(navLabel('minutes')).toBe('Minutes')
    expect(navLabel('annualMeeting')).toBe('Annual meeting')
  })

  it('marks Annual meeting as the current tab on /meeting, in the side menu and the phone tabs, as every other tab is marked', () => {
    flags.newNav = true
    const { container } = render(
      <MemoryRouter initialEntries={['/meeting']}>
        <GovLayout title="Annual meeting" subtitle="Open to all"><p>Body</p></GovLayout>
      </MemoryRouter>,
    )
    const current = Array.from(container.querySelectorAll('a[aria-current="page"]'))
    expect(current.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([['Annual meeting', '/meeting'], ['Annual meeting', '/meeting']])
  })

  it('with it off, keeps today\'s header and footer labels', () => {
    flags.newNav = false
    expect(draw()).toEqual(['About LCA', 'Board Members', 'Bylaws & Rules', 'Meeting Minutes', 'Annual Meeting', 'State Champions'])
  })

  it('names the side menu the same as the phone tabs', () => {
    flags.newNav = true
    const { container } = render(
      <MemoryRouter initialEntries={['/governance/board']}>
        <GovLayout title="Board" subtitle="Board"><p>Body</p></GovLayout>
      </MemoryRouter>,
    )
    const side = Array.from(container.querySelectorAll('aside nav a')).map((a) => a.textContent)
    expect(side).toEqual(['About LCA', 'Board and regions', 'Bylaws and rules', 'Minutes', 'Annual meeting', 'State champions'])
    expect(container.querySelector('aside nav a[aria-current="page"]')!.textContent).toBe('Board and regions')
  })
  it('with newAbout on, names the side menu and the phone tabs the same, at the About page\'s own addresses, with State champions among them', () => {
    flags.newNav = true
    flags.newAbout = true
    flags.aboutChampions = true
    const { container } = render(
      <MemoryRouter initialEntries={['/meeting']}>
        <GovLayout title="Annual meeting" subtitle="Open to all"><p>Body</p></GovLayout>
      </MemoryRouter>,
    )
    const read = (selector: string) => Array.from(container.querySelectorAll(selector)).map((a) => [a.textContent, a.getAttribute('href')])
    const want = [['About LCA', '/about'], ['Our history', '/history'], ['Board and regions', '/about/board'], ['Bylaws and rules', '/about/bylaws'], ['Minutes', '/about/minutes'], ['Annual meeting', '/meeting'], ['State champions', '/about/champions']]
    expect(read('aside nav a')).toEqual(want)
    expect(read('nav[aria-label="Governance"] a')).toEqual(want)
    expect(container.querySelector('aside nav a[aria-current="page"]')!.textContent).toBe('Annual meeting')
    expect(container.querySelector('nav[aria-label="Governance"] a[aria-current="page"]')!.textContent).toBe('Annual meeting')
  })
})
