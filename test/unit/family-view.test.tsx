// @vitest-environment jsdom
//
// A parent switches to a child's page (decision 104), on the page side: the
// switched view kept for the tab under its own key, the banner that says
// whose page it is, the "Switch to" control and the child's page itself.
//
// The view is set by the child's page once its read succeeds, survives a
// move to the tournaments pages, and ends with Back to my page, with Me, on
// sign out, when an impersonation starts or ends, for another member, on any
// other page and when the child is not found; never while the member is
// still loading. The page draws the child's details and membership in words,
// the coming and past entries split by a pinned clock, Pay now and Withdraw
// on the existing endpoints with the child's entry id, and an edit form with
// its own words; with the switch off, while impersonating or for a child not
// found it says "This page is not available.". The switch is set through a
// getter on the mocked FEATURES. Every name here is made up.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useEffect, type ReactNode } from 'react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({ familyView: true, nameParts: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'familyView' ? flags.familyView : key === 'nameParts' ? flags.nameParts : Reflect.get(target, key)),
    }),
  }
})
const api = vi.hoisted(() => ({
  getChildPage: vi.fn(),
  getMyChildren: vi.fn(),
  payRegistration: vi.fn(),
  updateRegistration: vi.fn(),
  updateChild: vi.fn(),
  createRegistration: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { ApiError } = await import('@/lib/api')
const { FamilyMemberPage } = await import('@/pages/FamilyMemberPage')
const { FamilyViewBanner } = await import('@/areas/households/components/FamilyViewBanner')
const { SwitchTo } = await import('@/areas/households/components/SwitchTo')
const { FAMILY_VIEW_KEY, useFamilyView } = await import('@/areas/households/familyView')

const PARENT = { id: 'p1', full_name: 'Player One', role: 'member', guardian_id: null }
const CHILDREN = [{ id: 'c1', full_name: 'Child One' }, { id: 'c2', full_name: 'Child Two' }]

type Entry = {
  id: string; tournament_id: string; section: string; payment_status: 'pending' | 'paid' | 'refunded'; withdrawn_at: string | null
  waitlisted_at: string | null; registered_at: string; tournament_name: string; tournament_date: string; tournament_end_date: string | null
  tournament_location: string | null; tournament_status: string
}
const entry = (over: Partial<Entry>): Entry => ({
  id: 'r1', tournament_id: 't1', section: 'Open', payment_status: 'paid', withdrawn_at: null, waitlisted_at: null,
  registered_at: '2026-11-01 15:00:00', tournament_name: 'Sample Winter Open', tournament_date: '2026-12-12', tournament_end_date: null,
  tournament_location: 'Example City, LA', tournament_status: 'upcoming', ...over,
})
const childOne = (over: Record<string, unknown> = {}) => ({
  id: 'c1', full_name: 'Child One', uscf_id: '12345678', uscf_rating: 1234, uscf_expiration: '2027-08-31',
  membership_status: 'active', membership_expiry: '2027-05-01', membership_type: 'family', ...over,
})
const page = (child = childOne(), registrations: Entry[] = []) => ({ child, registrations })

beforeAll(() => {
  Element.prototype.scrollIntoView = () => {}
})
beforeEach(() => {
  flags.familyView = true
  flags.nameParts = false
  sessionStorage.clear()
  // Wednesday, December 2, 2026, 12:00 PM Central.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-02T18:00:00Z'))
  api.getChildPage.mockReset().mockResolvedValue(page())
  api.getMyChildren.mockReset().mockResolvedValue(CHILDREN)
  api.payRegistration.mockReset()
  api.updateRegistration.mockReset()
  api.updateChild.mockReset()
  api.createRegistration.mockReset()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const kept = () => sessionStorage.getItem(FAMILY_VIEW_KEY)

/** Lets a test move to another page, as a link would; the router's navigate is handed over after each render. */
const steer: { to: (path: string) => void } = { to: () => {} }
const go = (path: string) => steer.to(path)
function Steer() {
  const navigate = useNavigate()
  useEffect(() => {
    steer.to = (path) => { void navigate(path) }
  }, [navigate])
  return null
}
function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}
function Probe() {
  const { viewing } = useFamilyView()
  return <p data-testid="probe">{viewing ? viewing.childName : 'none'}</p>
}

function auth(over: Partial<Record<string, unknown>> = {}): AuthContextValue {
  return {
    user: { id: PARENT.id }, member: PARENT, session: { access_token: 'sample' }, role: 'member', loading: false,
    memberLoading: false, impersonating: null, ...over,
  } as unknown as AuthContextValue
}

/** The site's frame as the view meets it: the banner first, then the pages; rerender with new sign-in state through set(). */
function frame(path: string, value: AuthContextValue = auth()) {
  const tree = (v: AuthContextValue): ReactNode => (
    <AuthContext.Provider value={v}>
      <MemoryRouter initialEntries={[path]}>
        <Steer />
        <main>
          <FamilyViewBanner />
          <Probe />
          <Where />
          <Routes>
            <Route path="/family/:childId" element={<FamilyMemberPage />} />
            <Route path="/dashboard" element={<p>Dashboard</p>} />
            <Route path="/tournaments" element={<p>Tournaments</p>} />
            <Route path="/tournaments/:id" element={<p>Event</p>} />
            <Route path="/membership" element={<p>Membership</p>} />
          </Routes>
        </main>
      </MemoryRouter>
    </AuthContext.Provider>
  )
  const view = render(tree(value))
  return { ...view, set: (next: AuthContextValue) => view.rerender(tree(next)) }
}

async function onChildPage() {
  const view = frame('/family/c1')
  await screen.findByRole('heading', { level: 1, name: 'Child One' })
  return view
}

describe('the switched view', () => {
  it('is set by the child\'s page once its read succeeds, under its own key, and the banner says whose page it is', async () => {
    const view = frame('/family/c1')
    expect(kept()).toBeNull()
    expect(screen.queryByRole('region', { name: 'Whose page' })).toBeNull()
    await screen.findByRole('heading', { level: 1, name: 'Child One' })
    expect(api.getChildPage).toHaveBeenCalledWith('c1')
    expect(JSON.parse(kept()!)).toEqual({ parentId: 'p1', childId: 'c1', childName: 'Child One' })
    expect(FAMILY_VIEW_KEY).toBe('lca_viewing_child')
    expect(FAMILY_VIEW_KEY.startsWith('lca_impersonation')).toBe(false)
    expect(Object.keys(sessionStorage)).toEqual(['lca_viewing_child'])

    const banner = screen.getByRole('region', { name: 'Whose page' })
    expect(banner.tagName).toBe('SECTION')
    expect(banner.getAttribute('data-ring-ground')).toBe('navy')
    expect(banner.getAttribute('aria-live')).toBeNull()
    expect(banner.textContent).toContain('You are on Child One\'s page.')
    const back = within(banner).getByRole('link', { name: 'Back to my page' })
    expect(back.getAttribute('href')).toBe('/dashboard')
    // The banner comes before the page's h1, and its name is not the h1's.
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(banner.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(view.container.querySelectorAll('[aria-label="Whose page"]')).toHaveLength(1)
  })

  it('survives a move to the tournaments pages, and ends on any other page', async () => {
    await onChildPage()
    act(() => go('/tournaments/t1'))
    expect(screen.getByTestId('where').textContent).toBe('/tournaments/t1')
    expect(screen.getByTestId('probe').textContent).toBe('Child One')
    expect(screen.getByRole('region', { name: 'Whose page' })).toBeTruthy()
    act(() => go('/tournaments'))
    expect(screen.getByTestId('probe').textContent).toBe('Child One')
    expect(kept()).not.toBeNull()
    act(() => go('/membership'))
    expect(screen.getByTestId('probe').textContent).toBe('none')
    expect(kept()).toBeNull()
    expect(screen.queryByRole('region', { name: 'Whose page' })).toBeNull()
  })

  it('ends with Back to my page', async () => {
    await onChildPage()
    fireEvent.click(screen.getByRole('link', { name: 'Back to my page' }))
    expect(screen.getByTestId('where').textContent).toBe('/dashboard')
    expect(kept()).toBeNull()
    expect(screen.queryByRole('region', { name: 'Whose page' })).toBeNull()
  })

  it('ends with Me in the Switch to control', async () => {
    await onChildPage()
    const nav = await screen.findByRole('navigation', { name: 'Switch to' })
    fireEvent.click(within(nav).getByRole('link', { name: 'Me' }))
    expect(screen.getByTestId('where').textContent).toBe('/dashboard')
    expect(kept()).toBeNull()
  })

  it('ends on sign out, once sign-in has finished loading, and never while the member is still loading', async () => {
    const view = await onChildPage()
    view.set(auth({ member: null, memberLoading: true }))
    expect(kept()).not.toBeNull()
    view.set(auth({ user: null, member: null, session: null, loading: true }))
    expect(kept()).not.toBeNull()
    view.set(auth({ user: null, member: null, session: null, loading: false }))
    expect(kept()).toBeNull()
  })

  it('ends when another member is in hand', async () => {
    const view = await onChildPage()
    view.set(auth({ user: { id: 'p2' }, member: { ...PARENT, id: 'p2', full_name: 'Player Two' } }))
    expect(kept()).toBeNull()
  })

  it('is not live, and ends, when another account signs in before its member has loaded', async () => {
    const view = await onChildPage()
    view.set(auth({ user: { id: 'p2' } }))
    expect(screen.queryByRole('region', { name: 'Whose page' })).toBeNull()
    expect(screen.getByTestId('probe').textContent).toBe('none')
    expect(kept()).toBeNull()
  })

  it('names no child in the banner while another child\'s page is loading', async () => {
    await onChildPage()
    let answer: (value: unknown) => void = () => {}
    api.getChildPage.mockImplementation(() => new Promise((resolve) => { answer = resolve }))
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Switch to' })).getByRole('link', { name: 'Child Two' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Whose page' })).toBeNull())
    expect(kept()).toBeNull()
    await act(async () => answer(page(childOne({ id: 'c2', full_name: 'Child Two' }))))
    await screen.findByRole('heading', { level: 1, name: 'Child Two' })
    expect(screen.getByRole('region', { name: 'Whose page' }).textContent).toContain('You are on Child Two\'s page.')
  })

  it('never names the child of a view kept for another child on this child\'s page, whether the read or the member comes first', async () => {
    const said: string[] = []
    const watch = new MutationObserver(() => {
      const text = document.body.textContent ?? ''
      if (text.includes('You are on Child One')) said.push(text)
    })
    watch.observe(document.body, { childList: true, subtree: true, characterData: true })
    try {
      // As a new tab copied from Child One's page would have it, opened on Child Two's page.
      const keepOne = () => sessionStorage.setItem(FAMILY_VIEW_KEY, JSON.stringify({ parentId: 'p1', childId: 'c1', childName: 'Child One' }))
      const two = page(childOne({ id: 'c2', full_name: 'Child Two' }))
      api.getChildPage.mockResolvedValue(two)

      // The read lands before the member.
      keepOne()
      const view = frame('/family/c2', auth({ member: null, memberLoading: true }))
      await screen.findByRole('heading', { level: 1, name: 'Child Two' })
      expect(screen.getByTestId('probe').textContent).toBe('none')
      view.set(auth())
      await waitFor(() => expect(screen.getByRole('region', { name: 'Whose page' }).textContent).toContain('You are on Child Two\'s page.'))
      expect(JSON.parse(kept()!)).toMatchObject({ childId: 'c2', childName: 'Child Two' })
      cleanup()

      // The member is in hand before the read lands.
      sessionStorage.clear()
      keepOne()
      let answer: (value: unknown) => void = () => {}
      api.getChildPage.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve }))
      frame('/family/c2')
      expect(screen.getByTestId('probe').textContent).toBe('none')
      await act(async () => answer(two))
      await screen.findByRole('heading', { level: 1, name: 'Child Two' })
      expect(screen.getByRole('region', { name: 'Whose page' }).textContent).toContain('You are on Child Two\'s page.')
    } finally {
      watch.disconnect()
    }
    expect(said).toEqual([])
  })

  it('sets the view on a reload once the member loads, from the one read already made', async () => {
    const view = frame('/family/c1', auth({ member: null, memberLoading: true }))
    await screen.findByRole('heading', { level: 1, name: 'Child One' })
    expect(kept()).toBeNull()
    expect(screen.queryByRole('region', { name: 'Whose page' })).toBeNull()
    view.set(auth())
    await waitFor(() => expect(screen.getByRole('region', { name: 'Whose page' }).textContent).toContain('You are on Child One\'s page.'))
    expect(JSON.parse(kept()!)).toEqual({ parentId: 'p1', childId: 'c1', childName: 'Child One' })
    expect(api.getChildPage).toHaveBeenCalledTimes(1)
  })

  it('reads again when the account changes while the page is open, and never draws the first account\'s child for the second', async () => {
    const drawn: string[] = []
    const view = await onChildPage()
    expect(api.getChildPage).toHaveBeenCalledTimes(1)
    let answer: (value: unknown) => void = () => {}
    api.getChildPage.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve }))
    const watch = new MutationObserver(() => {
      if (screen.queryByRole('heading', { level: 1, name: 'Child One' })) drawn.push('Child One')
    })
    watch.observe(document.body, { childList: true, subtree: true, characterData: true })
    try {
      // Straight from one account to the other, with no signed-out state between.
      view.set(auth({ user: { id: 'p2' }, member: { ...PARENT, id: 'p2', full_name: 'Player Two' } }))
      expect(screen.queryByRole('heading', { level: 1, name: 'Child One' })).toBeNull()
      await waitFor(() => expect(api.getChildPage).toHaveBeenCalledTimes(2))
      await act(async () => answer(Promise.reject(new ApiError('Not found', 404))))
      await screen.findByRole('heading', { level: 1, name: 'This page is not available.' })
    } finally {
      watch.disconnect()
    }
    expect(drawn).toEqual([])
    expect(kept()).toBeNull()
  })

  it('never sets the view from a read made for another account', async () => {
    const view = frame('/family/c1', auth({ member: null, memberLoading: true }))
    await screen.findByRole('heading', { level: 1, name: 'Child One' })
    view.set(auth({ user: { id: 'p2' }, member: { ...PARENT, id: 'p2', full_name: 'Player Two' } }))
    expect(kept()).toBeNull()
    expect(screen.queryByRole('region', { name: 'Whose page' })).toBeNull()
  })

  it('is never switched back by a read of the child before that ends after the parent moved on', async () => {
    api.getChildPage.mockResolvedValue(page(childOne(), [entry({ id: 'r-paid' })]))
    api.updateRegistration.mockResolvedValue({})
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await onChildPage()
    let late: (value: unknown) => void = () => {}
    api.getChildPage.mockImplementationOnce(() => new Promise((resolve) => { late = resolve }))
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw from Sample Winter Open' }))
    await waitFor(() => expect(api.getChildPage).toHaveBeenCalledTimes(2))
    api.getChildPage.mockResolvedValue(page(childOne({ id: 'c2', full_name: 'Child Two' })))
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Switch to' })).getByRole('link', { name: 'Child Two' }))
    await screen.findByRole('heading', { level: 1, name: 'Child Two' })
    await act(async () => late(page(childOne(), [entry({ id: 'r-paid', withdrawn_at: '2026-12-02T18:00:00.000Z' })])))
    expect(JSON.parse(kept()!)).toMatchObject({ childId: 'c2', childName: 'Child Two' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Child Two')
  })

  it('ends when an impersonation starts and when it ends, and is inert while one is under way', async () => {
    const view = await onChildPage()
    view.set(auth({ impersonating: { id: 'p9', fullName: 'Player Nine', email: 'player-nine@example.org' } }))
    expect(kept()).toBeNull()
    expect(screen.queryByRole('region', { name: 'Whose page' })).toBeNull()

    // A view kept by any means while the impersonation runs is not live, and goes when it ends.
    act(() => go('/tournaments'))
    sessionStorage.setItem(FAMILY_VIEW_KEY, JSON.stringify({ parentId: 'p1', childId: 'c1', childName: 'Child One' }))
    view.set(auth({ impersonating: { id: 'p9', fullName: 'Player Nine', email: 'player-nine@example.org' }, member: { ...PARENT } }))
    expect(screen.getByTestId('probe').textContent).toBe('none')
    view.set(auth())
    expect(kept()).toBeNull()
  })

  it('is not live while the impersonation\'s own stash is there, and never writes that key', async () => {
    sessionStorage.setItem('lca_impersonation_target', '{"id":"p9"}')
    frame('/family/c1')
    await screen.findByRole('heading', { level: 1, name: 'Child One' })
    expect(screen.getByTestId('probe').textContent).toBe('none')
    expect(kept()).toBeNull()
    expect(sessionStorage.getItem('lca_impersonation_target')).toBe('{"id":"p9"}')
  })

  it('ends when the child is not found, and the page says so with its h1 focused', async () => {
    sessionStorage.setItem(FAMILY_VIEW_KEY, JSON.stringify({ parentId: 'p1', childId: 'c9', childName: 'Child Nine' }))
    api.getChildPage.mockRejectedValue(new ApiError('Not found', 404))
    frame('/family/c9')
    const h1 = await screen.findByRole('heading', { level: 1, name: 'This page is not available.' })
    await waitFor(() => expect(document.activeElement).toBe(h1))
    expect(kept()).toBeNull()
    expect(screen.getByRole('link', { name: 'Back to my page' }).getAttribute('href')).toBe('/dashboard')
    expect(screen.queryByRole('region', { name: 'Whose page' })).toBeNull()
  })

  it('is never kept with the switch off: the page is not available and reads nothing', async () => {
    flags.familyView = false
    sessionStorage.setItem(FAMILY_VIEW_KEY, JSON.stringify({ parentId: 'p1', childId: 'c1', childName: 'Child One' }))
    frame('/family/c1')
    expect(screen.getByRole('heading', { level: 1, name: 'This page is not available.' })).toBeTruthy()
    expect(api.getChildPage).not.toHaveBeenCalled()
    expect(api.getMyChildren).not.toHaveBeenCalled()
    expect(kept()).toBeNull()
    expect(screen.queryByRole('region', { name: 'Whose page' })).toBeNull()
  })

  it('makes the page not available while an admin impersonates, with no read', () => {
    frame('/family/c1', auth({ impersonating: { id: 'p9', fullName: 'Player Nine', email: 'player-nine@example.org' } }))
    expect(screen.getByRole('heading', { level: 1, name: 'This page is not available.' })).toBeTruthy()
    expect(api.getChildPage).not.toHaveBeenCalled()
  })

  it('treats a kept value it cannot read as no view, and clears it', () => {
    sessionStorage.setItem(FAMILY_VIEW_KEY, 'not json')
    frame('/tournaments')
    expect(screen.getByTestId('probe').textContent).toBe('none')
    expect(kept()).toBeNull()
  })
})

describe('the child\'s page', () => {
  it('focuses the h1 on arrival, and holds its Help behind the mark beside it', async () => {
    await onChildPage()
    const h1 = screen.getByRole('heading', { level: 1, name: 'Child One' })
    await waitFor(() => expect(document.activeElement).toBe(h1))
    const mark = screen.getByRole('button', { name: 'Help: Child One' })
    fireEvent.click(mark)
    expect(document.body.textContent).toContain('Switching to a child shows their tournaments and details. Entries and payments made here are for that child and are paid from your account. To go back, choose Back to my page.')
  })

  it('says the child\'s details and membership in words', async () => {
    await onChildPage()
    const text = document.body.textContent ?? ''
    expect(text).toContain('Covered by your family membership until Saturday, May 1, 2027')
    expect(text).toContain('US Chess ID 12345678')
    expect(text).toContain('Rating 1234')
    expect(text).toContain('US Chess membership until Tuesday, August 31, 2027')
  })

  it('says when there is no US Chess ID and no membership', async () => {
    api.getChildPage.mockResolvedValue(page(childOne({ uscf_id: null, uscf_rating: null, uscf_expiration: null, membership_status: 'none', membership_expiry: null, membership_type: null })))
    await onChildPage()
    const text = document.body.textContent ?? ''
    expect(text).toContain('No US Chess ID yet')
    expect(text).toContain('Not a member')
  })

  it('splits the entries into coming and past by today, says each one\'s state in words, and offers Pay now and Withdraw where the endpoints allow', async () => {
    api.getChildPage.mockResolvedValue(page(childOne(), [
      entry({ id: 'r-paid', tournament_name: 'Sample Winter Open', tournament_date: '2026-12-12' }),
      entry({ id: 'r-due', tournament_id: 't2', payment_status: 'pending', tournament_name: 'Sample Spring Open', tournament_date: '2027-03-13' }),
      entry({ id: 'r-wait', tournament_id: 't3', payment_status: 'pending', waitlisted_at: '2026-11-20 15:00:00', tournament_name: 'Sample Summer Open', tournament_date: '2027-06-12' }),
      entry({ id: 'r-gone', tournament_id: 't4', withdrawn_at: '2026-11-21T15:00:00.000Z', tournament_name: 'Sample Holiday Open', tournament_date: '2026-12-26' }),
      entry({ id: 'r-past', tournament_id: 't5', tournament_name: 'Sample Fall Open', tournament_date: '2026-10-10', tournament_status: 'completed' }),
    ]))
    await onChildPage()
    const coming = screen.getByRole('region', { name: 'Coming up' })
    const past = screen.getByRole('region', { name: 'Past' })
    const names = (box: HTMLElement) => within(box).getAllByRole('heading', { level: 4 }).map((h) => h.textContent)
    expect(names(coming)).toEqual(['Sample Winter Open', 'Sample Holiday Open', 'Sample Spring Open', 'Sample Summer Open'])
    expect(names(past)).toEqual(['Sample Fall Open'])

    const row = (name: string) => within(document.body).getByRole('heading', { level: 4, name }).closest('li') as HTMLElement
    expect(row('Sample Winter Open').textContent).toContain('Paid')
    expect(row('Sample Winter Open').textContent).toContain('Saturday, December 12, 2026')
    expect(row('Sample Spring Open').textContent).toContain('Payment pending')
    expect(row('Sample Summer Open').textContent).toContain('Waitlisted')
    expect(row('Sample Holiday Open').textContent).toContain('Withdrawn')

    // Pay now: a pending payment, neither waitlisted nor withdrawn.
    expect(screen.getAllByRole('button', { name: /^Pay now/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['Pay now for Sample Spring Open'])
    // Withdraw: a coming entry not withdrawn, waitlisted ones too; never a past one.
    expect(screen.getAllByRole('button', { name: /^Withdraw/ }).map((b) => b.getAttribute('aria-label'))).toEqual([
      'Withdraw from Sample Winter Open', 'Withdraw from Sample Spring Open', 'Withdraw from Sample Summer Open',
    ])
    expect(within(past).queryByRole('button')).toBeNull()
    for (const button of screen.getAllByRole('button', { name: /^(Pay now|Withdraw)/ })) expect(button.className).toContain('h-11')
    expect(screen.getByRole('link', { name: 'Find a tournament' }).getAttribute('href')).toBe('/tournaments')
  })

  it('goes by an event\'s last day when it has one, by the pinned clock', async () => {
    // Today is Wednesday, December 2, 2026.
    api.getChildPage.mockResolvedValue(page(childOne(), [
      entry({ id: 'r-ends-today', tournament_name: 'Sample Weekend Open', tournament_date: '2026-12-01', tournament_end_date: '2026-12-02' }),
      entry({ id: 'r-ended', tournament_id: 't2', tournament_name: 'Sample Fall Open', tournament_date: '2026-11-30', tournament_end_date: '2026-12-01' }),
      entry({ id: 'r-one-day', tournament_id: 't3', tournament_name: 'Sample Quick Open', tournament_date: '2026-12-01', tournament_end_date: null }),
    ]))
    await onChildPage()
    const names = (name: string) => within(screen.getByRole('region', { name })).queryAllByRole('heading', { level: 4 }).map((h) => h.textContent)
    expect(names('Coming up')).toEqual(['Sample Weekend Open'])
    expect(names('Past')).toEqual(['Sample Quick Open', 'Sample Fall Open'])
    expect(screen.getAllByRole('button', { name: /^Withdraw/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['Withdraw from Sample Weekend Open'])
  })

  it('Pay now calls the existing endpoint with the child\'s entry id and goes to the payment page', async () => {
    api.getChildPage.mockResolvedValue(page(childOne(), [entry({ id: 'r-due', payment_status: 'pending' })]))
    api.payRegistration.mockResolvedValue({ paymentUrl: `${window.location.origin}/#checkout` })
    await onChildPage()
    fireEvent.click(screen.getByRole('button', { name: 'Pay now for Sample Winter Open' }))
    await waitFor(() => expect(api.payRegistration).toHaveBeenCalledWith('r-due'))
    expect(screen.getByText('Opening the payment page…').getAttribute('role')).toBe('status')
  })

  it('Pay now stays off once the payment page is loading, so a second press makes no second checkout, and comes back when the page is shown again from memory', async () => {
    api.getChildPage.mockResolvedValue(page(childOne(), [entry({ id: 'r-due', payment_status: 'pending' })]))
    api.payRegistration.mockResolvedValue({ paymentUrl: `${window.location.origin}/#checkout` })
    await onChildPage()
    const button = () => screen.getByRole('button', { name: 'Pay now for Sample Winter Open' }) as HTMLButtonElement
    fireEvent.click(button())
    await waitFor(() => expect(window.location.hash).toBe('#checkout'))
    expect(button().disabled).toBe(true)
    fireEvent.click(button())
    expect(api.payRegistration).toHaveBeenCalledTimes(1)
    const shown = new Event('pageshow') as PageTransitionEvent
    Object.defineProperty(shown, 'persisted', { value: true })
    fireEvent(window, shown)
    await waitFor(() => expect(button().disabled).toBe(false))
    window.location.hash = ''
  })

  it('Withdraw asks first in words that name the child and the event, then sends only withdrawn: true for the child\'s entry', async () => {
    api.getChildPage.mockResolvedValue(page(childOne(), [entry({ id: 'r-paid' })]))
    api.updateRegistration.mockResolvedValue({})
    const ask = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    await onChildPage()
    const button = screen.getByRole('button', { name: 'Withdraw from Sample Winter Open' })
    fireEvent.click(button)
    expect(ask).toHaveBeenLastCalledWith('Withdraw Child One from Sample Winter Open? Only the tournament director can put Child One back in. If an entry fee was paid, refunds are up to the organizers.')
    expect(api.updateRegistration).not.toHaveBeenCalled()
    fireEvent.click(button)
    await waitFor(() => expect(api.updateRegistration).toHaveBeenCalledWith('r-paid', { withdrawn: true }))
    await screen.findByText('Child One is withdrawn from Sample Winter Open.')
    expect(api.getChildPage).toHaveBeenCalledTimes(2)
    // The entry's buttons may be gone, so the focus goes to the list it was in.
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 3, name: 'Coming up' }))
    for (const text of ask.mock.calls.map((c) => String(c[0]))) expect(text).not.toMatch(/\byou\b/i)
  })

  it('keeps the page and says the withdrawal went through when only the read after it fails', async () => {
    api.getChildPage.mockResolvedValueOnce(page(childOne(), [entry({ id: 'r-paid' })])).mockRejectedValueOnce(new ApiError('Server error', 500))
    api.updateRegistration.mockResolvedValue({})
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await onChildPage()
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw from Sample Winter Open' }))
    await screen.findByText('Child One is withdrawn from Sample Winter Open.')
    expect(screen.queryByText(/could not be loaded/)).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Child One' })).toBeTruthy()
  })

  it('says when the page could not be loaded, and after a Try again that fails too, gives its button the focus', async () => {
    api.getChildPage.mockRejectedValue(new ApiError('Server error', 500))
    frame('/family/c1')
    const first = await screen.findByRole('button', { name: 'Try again' })
    expect(screen.getByRole('alert').textContent).toBe('This page could not be loaded. Check the connection and try again.')
    expect(document.activeElement).not.toBe(first)
    fireEvent.click(first)
    await waitFor(() => expect(api.getChildPage).toHaveBeenCalledTimes(2))
    const again = await screen.findByRole('button', { name: 'Try again' })
    await waitFor(() => expect(document.activeElement).toBe(again))
    expect(kept()).toBeNull()
  })

  it('words a withdrawal refused once pairings are out by the child\'s name, announced, with the focus on the words', async () => {
    api.getChildPage.mockResolvedValue(page(childOne(), [entry({ id: 'r-paid' })]))
    api.updateRegistration.mockRejectedValue(new ApiError('Pairings are already out. Please tell the tournament director you are withdrawing.', 403))
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await onChildPage()
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw from Sample Winter Open' }))
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe('Pairings are out. Ask the tournament director to withdraw Child One.')
    await waitFor(() => expect(document.activeElement).toBe(alert))
    expect(alert.getAttribute('tabindex')).toBe('-1')
  })

  it('moves the focus to the words that say why when Pay now fails', async () => {
    api.getChildPage.mockResolvedValue(page(childOne(), [entry({ id: 'r-due', payment_status: 'pending' })]))
    api.payRegistration.mockRejectedValue(new ApiError('Payment is not available right now.', 503))
    await onChildPage()
    const button = screen.getByRole('button', { name: 'Pay now for Sample Winter Open' })
    button.focus()
    fireEvent.click(button)
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe('Payment is not available right now.')
    await waitFor(() => expect(document.activeElement).toBe(alert))
  })

  it('says a child taken off a waitlist is off it', async () => {
    api.getChildPage.mockResolvedValue(page(childOne(), [entry({ id: 'r-wait', payment_status: 'pending', waitlisted_at: '2026-11-20 15:00:00' })]))
    api.updateRegistration.mockResolvedValue({})
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await onChildPage()
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw from Sample Winter Open' }))
    await screen.findByText('Child One is off the waitlist for Sample Winter Open.')
  })

  it('offers no Pay now on a past entry or on a cancelled event', async () => {
    api.getChildPage.mockResolvedValue(page(childOne(), [
      entry({ id: 'r-old', payment_status: 'pending', tournament_name: 'Sample Fall Open', tournament_date: '2026-10-10' }),
      entry({ id: 'r-off', tournament_id: 't2', payment_status: 'pending', tournament_name: 'Sample Holiday Open', tournament_date: '2026-12-26', tournament_status: 'cancelled' }),
      entry({ id: 'r-due', tournament_id: 't3', payment_status: 'pending', tournament_name: 'Sample Spring Open', tournament_date: '2027-03-13' }),
    ]))
    await onChildPage()
    expect(screen.getAllByRole('button', { name: /^Pay now/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['Pay now for Sample Spring Open'])
  })

  it('gives each event\'s name a link 44 pixels tall', async () => {
    api.getChildPage.mockResolvedValue(page(childOne(), [entry({})]))
    await onChildPage()
    const link = screen.getByRole('link', { name: 'Sample Winter Open' })
    expect(link.className).toContain('min-h-11')
    expect(link.className).toContain('inline-flex')
  })

  it('edits the name and US Chess ID with the existing call, checks 8 digits first, and words a refusal by its status', async () => {
    api.updateChild.mockRejectedValueOnce(new ApiError('That US Chess ID already belongs to another LCA account', 409))
      .mockResolvedValueOnce([{ ...CHILDREN[0], full_name: 'Child Uno' }, CHILDREN[1]])
    await onChildPage()
    fireEvent.click(screen.getByRole('button', { name: 'Edit name and US Chess ID' }))
    const name = screen.getByLabelText('Full name')
    expect(document.activeElement).toBe(name)
    const id = screen.getByLabelText('US Chess ID (optional)')
    // No length limit on the box: what is typed is checked, digits only, on saving.
    expect(id.getAttribute('maxlength')).toBeNull()
    expect(name.getAttribute('aria-invalid')).toBeNull()
    fireEvent.change(id, { target: { value: '1234-5678 9' } })
    expect((id as HTMLInputElement).value).toBe('123456789')
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(screen.getByRole('alert').textContent).toBe('A US Chess ID is 8 digits.')
    expect(id.getAttribute('aria-invalid')).toBe('true')
    expect(id.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id)
    expect(name.getAttribute('aria-invalid')).toBeNull()
    expect(api.updateChild).not.toHaveBeenCalled()

    fireEvent.change(id, { target: { value: '' } })
    fireEvent.change(name, { target: { value: '  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(screen.getByRole('alert').textContent).toBe('Enter a name.')
    expect(name.getAttribute('aria-invalid')).toBe('true')
    expect(name.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id)
    expect(id.getAttribute('aria-invalid')).toBeNull()

    fireEvent.change(id, { target: { value: '87654321' } })
    fireEvent.change(name, { target: { value: 'Child Uno' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect((await screen.findByRole('alert')).textContent).toBe('That US Chess ID is already on another account.')
    expect(id.getAttribute('aria-invalid')).toBe('true')
    expect(api.updateChild).toHaveBeenLastCalledWith('c1', { fullName: 'Child Uno', uscfId: '87654321' })

    api.getChildPage.mockResolvedValue(page(childOne({ full_name: 'Child Uno', uscf_id: '87654321' })))
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByRole('heading', { level: 1, name: 'Child Uno' })
    expect(screen.getByText('Saved.').getAttribute('role')).toBe('status')
    expect(JSON.parse(kept()!).childName).toBe('Child Uno')
    // "Switch to" takes the list the edit answered with.
    const nav = screen.getByRole('navigation', { name: 'Switch to' })
    expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual(['Me', 'Child Uno', 'Child Two'])
    expect(api.getMyChildren).toHaveBeenCalledTimes(1)
  })

  it('with nameParts on, asks for the first and last name, filled from the parts, and sends the two', async () => {
    flags.nameParts = true
    api.getChildPage.mockResolvedValue(page(childOne({ first_name: 'Child', last_name: 'de One' })))
    api.updateChild.mockResolvedValue(CHILDREN)
    await onChildPage()
    fireEvent.click(screen.getByRole('button', { name: 'Edit name and US Chess ID' }))
    const group = screen.getByRole('group', { name: 'Name' })
    const first = within(group).getByLabelText('First name') as HTMLInputElement
    const last = within(group).getByLabelText('Last name') as HTMLInputElement
    expect(document.activeElement).toBe(first)
    expect([first.value, last.value]).toEqual(['Child', 'de One'])
    expect(screen.queryByLabelText('Full name')).toBeNull()
    fireEvent.change(last, { target: { value: ' ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(screen.getByRole('alert').textContent).toBe('Enter a last name.')
    expect(last.getAttribute('aria-invalid')).toBe('true')
    expect(first.getAttribute('aria-invalid')).toBeNull()
    expect(api.updateChild).not.toHaveBeenCalled()
    fireEvent.change(last, { target: { value: ' One ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(api.updateChild).toHaveBeenCalledWith('c1', { firstName: 'Child', lastName: 'One', uscfId: '12345678' }))
  })

  it('with nameParts on, fills the two boxes from the guess for a name not split yet', async () => {
    flags.nameParts = true
    api.getChildPage.mockResolvedValue(page(childOne({ full_name: 'One, Child', first_name: null, last_name: null })))
    frame('/family/c1')
    await screen.findByRole('heading', { level: 1, name: 'One, Child' })
    fireEvent.click(screen.getByRole('button', { name: 'Edit name and US Chess ID' }))
    const group = screen.getByRole('group', { name: 'Name' })
    expect((within(group).getByLabelText('First name') as HTMLInputElement).value).toBe('Child')
    expect((within(group).getByLabelText('Last name') as HTMLInputElement).value).toBe('One')
  })

  it('offers no remove, no section change and no byes', async () => {
    api.getChildPage.mockResolvedValue(page(childOne(), [entry({})]))
    await onChildPage()
    const text = document.body.textContent ?? ''
    expect(text).not.toMatch(/Remove|Bye|Change section/)
    expect(document.querySelector('select')).toBeNull()
  })
})

describe('Switch to', () => {
  const drawSwitch = (children: Array<{ id: string; full_name: string }>, current = 'me', value: AuthContextValue = auth()) =>
    render(
      <AuthContext.Provider value={value}>
        <MemoryRouter><SwitchTo children={children} current={current} /></MemoryRouter>
      </AuthContext.Provider>,
    )

  it('lists Me and each child by name as links in a named nav, the current one marked', () => {
    drawSwitch(CHILDREN, 'c2')
    const nav = screen.getByRole('navigation', { name: 'Switch to' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((l) => [l.textContent, l.getAttribute('href'), l.getAttribute('aria-current')])).toEqual([
      ['Me', '/dashboard', null],
      ['Child One', '/family/c1', null],
      ['Child Two', '/family/c2', 'page'],
    ])
    expect(nav.querySelector('select')).toBeNull()
    for (const link of links) {
      expect(link.tagName).toBe('A')
      expect(link.getAttribute('tabindex')).toBeNull()
      expect(link.className).toContain('min-h-11')
      link.focus()
      expect(document.activeElement).toBe(link)
    }
  })

  it('marks Me on the dashboard', () => {
    drawSwitch(CHILDREN)
    expect(screen.getByRole('link', { name: 'Me' }).getAttribute('aria-current')).toBe('page')
  })

  it('draws nothing with the switch off, with no children, or while an admin impersonates', () => {
    flags.familyView = false
    const off = drawSwitch(CHILDREN)
    expect(off.container.innerHTML).toBe('')
    cleanup()
    flags.familyView = true
    const none = drawSwitch([])
    expect(none.container.innerHTML).toBe('')
    cleanup()
    const impersonating = drawSwitch(CHILDREN, 'me', auth({ impersonating: { id: 'p9' } }))
    expect(impersonating.container.innerHTML).toBe('')
  })
})
