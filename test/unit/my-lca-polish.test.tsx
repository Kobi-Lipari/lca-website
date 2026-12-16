// @vitest-environment jsdom
//
// My LCA's tidy up after the design review (decision 119):
//
// - With nothing waiting, Overview opens with one short line, not an empty
//   card; the heading stays for a screen reader. With something waiting it
//   is the card it was.
// - On the roles tab each card has one main action, the gold button, and
//   its other actions are outlined; the Admin card's title no longer repeats
//   its part's "Admin" heading.
// - The tab row's edges fade only while more tabs lie past them.
// - Switch to, in the navy heading band, is a small row with its label
//   beside the links, and keeps its name, its links and the current mark.
import { act, cleanup, render, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, familyView: true, mailTools: true } }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const { AttentionList, AdminTabHead, BoardTabHead, ClubTabHead, MailTabHead, TournamentsTabHead } = await import('@/components/dashboard/RoleTabPanels')
const { DashboardTabList } = await import('@/components/dashboard/DashboardTabList')
const { SwitchTo } = await import('@/areas/households/components/SwitchTo')

afterEach(cleanup)

const inRouter = (ui: ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>)

/** The gold primary and the outlined links of a card, by name. */
function actions(card: HTMLElement) {
  const links = within(card).getAllByRole('link').filter((l) => l.className.includes('min-h-11') && !l.className.includes('underline'))
  return {
    gold: links.filter((l) => l.className.includes('bg-lca-gold')).map((l) => l.textContent),
    outlined: links.filter((l) => !l.className.includes('bg-lca-gold')).map((l) => l.textContent),
  }
}

describe('Needs your attention', () => {
  it('with nothing waiting, is one short line with its heading for a screen reader, and no card', () => {
    inRouter(<AttentionList items={[]} />)
    const region = screen.getByRole('region', { name: 'Needs your attention' })
    expect(region.textContent).toContain('Nothing needs your attention right now.')
    expect(within(region).getByRole('heading', { level: 2 }).className).toContain('sr-only')
    expect(region.className).not.toContain('border')
    expect(region.className).not.toContain('bg-card')
  })

  it('with something waiting, is the card with its list', () => {
    inRouter(<AttentionList items={[{ id: 'tickets', tab: 'security', count: 1, words: '1 support ticket answered' }]} />)
    const region = screen.getByRole('region', { name: 'Needs your attention' })
    expect(region.className).toContain('bg-card')
    expect(within(region).getByRole('link', { name: '1 support ticket answered' })).toBeTruthy()
  })
})

describe('the roles tab cards', () => {
  it('gives the Admin card one gold action and a title that is not the part\'s heading', () => {
    inRouter(<AdminTabHead viewOnly={false} items={[]} />)
    const card = screen.getByRole('region', { name: 'Your admin tools' })
    expect(actions(card)).toEqual({ gold: ['Admin Panel'], outlined: [] })
    expect(within(card).queryByRole('heading', { name: 'Admin' })).toBeNull()
  })

  it('adds the Board inbox, outlined, to the Admin card for someone with no Board part, since the header\'s menu no longer holds it (decision 121)', () => {
    inRouter(<AdminTabHead viewOnly={false} items={[]} boardInbox />)
    const card = screen.getByRole('region', { name: 'Your admin tools' })
    expect(actions(card)).toEqual({ gold: ['Admin Panel'], outlined: ['Board inbox'] })
    expect(within(card).getByRole('link', { name: 'Board inbox' }).getAttribute('href')).toBe('/board/inbox')
  })

  it('makes the Board inbox the Board card\'s one gold action and Group email outlined', () => {
    inRouter(<BoardTabHead seats={[]} boardInbox groupEmail />)
    expect(actions(screen.getByRole('region', { name: 'Your Board seat' }))).toEqual({ gold: ['Board inbox'], outlined: ['Group email'] })
  })

  it('makes Group email the gold action when there is no Board inbox', () => {
    inRouter(<BoardTabHead seats={[]} boardInbox={false} groupEmail />)
    expect(actions(screen.getByRole('region', { name: 'Your Board seat' }))).toEqual({ gold: ['Group email'], outlined: [] })
  })

  it('gives the Tournaments, club and Mail cards one gold action each, the rest outlined', () => {
    inRouter(
      <>
        <TournamentsTabHead events={[]} standing={false} />
        <ClubTabHead clubId="club-a" creates />
        <MailTabHead items={[]} />
      </>,
    )
    expect(actions(screen.getByRole('region', { name: 'Events you direct' }))).toEqual({ gold: ['Open workspace'], outlined: [] })
    expect(actions(screen.getByRole('region', { name: 'Your club' }))).toEqual({ gold: ['Edit club page'], outlined: ['Open workspace', 'New tournament'] })
    expect(actions(screen.getByRole('region', { name: 'Your mail tools' }))).toEqual({ gold: ['Group email'], outlined: ['News posts', 'Site banners'] })
  })
})

describe('the tab row', () => {
  const TABS = [
    { id: 'overview', label: 'Overview', waiting: null },
    { id: 'roles', label: 'My roles', waiting: null },
    { id: 'profile', label: 'Profile', waiting: null },
    { id: 'security', label: 'Security & support', waiting: null },
  ] as never

  function size(el: HTMLElement, { client, scroll, left }: { client: number; scroll: number; left: number }) {
    Object.defineProperty(el, 'clientWidth', { configurable: true, value: client })
    Object.defineProperty(el, 'scrollWidth', { configurable: true, value: scroll })
    Object.defineProperty(el, 'scrollLeft', { configurable: true, writable: true, value: left })
  }

  it('fades an edge only while more tabs lie past it', () => {
    const { container } = render(<DashboardTabList tabs={TABS} current={'overview' as never} onSelect={() => {}} />)
    const before = container.querySelector('[data-slot="tabs-fade-before"]')!
    const after = container.querySelector('[data-slot="tabs-fade-after"]')!
    expect(before.getAttribute('aria-hidden')).toBe('true')
    const scroller = screen.getByRole('tablist').parentElement!
    // Room for every tab: no fade.
    size(scroller, { client: 400, scroll: 400, left: 0 })
    act(() => { scroller.dispatchEvent(new Event('scroll')) })
    expect(before.className).toContain('opacity-0')
    expect(after.className).toContain('opacity-0')
    // A phone at the start of the row: the end fades.
    size(scroller, { client: 342, scroll: 520, left: 0 })
    act(() => { scroller.dispatchEvent(new Event('scroll')) })
    expect(before.className).toContain('opacity-0')
    expect(after.className).toContain('opacity-100')
    // Scrolled to the end: the last tab shows whole, and the start fades.
    size(scroller, { client: 342, scroll: 520, left: 178 })
    act(() => { scroller.dispatchEvent(new Event('scroll')) })
    expect(before.className).toContain('opacity-100')
    expect(after.className).toContain('opacity-0')
  })
})

describe('Switch to in the heading band', () => {
  const auth = { user: { id: 'm1' }, member: { id: 'm1' }, role: 'member', loading: false, memberLoading: false, impersonating: null } as unknown as AuthContextValue
  const CHILDREN = [{ id: 'c1', full_name: 'Child One' }, { id: 'c2', full_name: 'Child Two' }]

  it('is a small row, the label beside the links, on the navy, Me marked in gold', () => {
    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter><SwitchTo children={CHILDREN} current="me" tone="hero" /></MemoryRouter>
      </AuthContext.Provider>,
    )
    const nav = screen.getByRole('navigation', { name: 'Switch to' })
    expect(nav.className).toContain('flex')
    const links = within(nav).getAllByRole('link')
    expect(links.map((l) => [l.textContent, l.getAttribute('aria-current')])).toEqual([['Me', 'page'], ['Child One', null], ['Child Two', null]])
    expect(links[0].className).toContain('bg-lca-gold')
    expect(links[0].className).toContain('text-brand-navy')
    expect(links[1].className).toContain('text-white')
    for (const link of links) expect(link.className).toContain('min-h-11')
  })
})
