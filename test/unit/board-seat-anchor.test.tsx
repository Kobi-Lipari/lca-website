// @vitest-environment jsdom
//
// A link from Admin's Board page list (#seat-card-<seat id>) opens the Board
// page on that seat's card, with boardBios on: the card an LCA admin edits
// carries the id, takes the focus itself (so no field is entered, and left,
// which would save it) and is scrolled into view once, even when the signed-in
// role arrives after the seats. A visitor's page has no such ids. Every name
// is made up.
import { act, cleanup, render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, boardBios: true } }
})
vi.mock('@/lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/api')>()
  const { heritageApi } = await import('./helpers/heritageAnswers')
  return { ...real, ...heritageApi, adminUpdateBoardMember: vi.fn(), adminSetBoardBio: vi.fn() }
})

const { BoardPage } = await import('@/pages/BoardPage')
const { AuthContext } = await import('@/contexts/auth-context')
const { visitor } = await import('./helpers/heritagePages')
const { adminUpdateBoardMember } = await import('@/lib/api')

let scrolled: Element[] = []
beforeEach(() => {
  scrolled = []
  // The governance tab row scrolls its current tab into view (decision 125); only a seat card's scroll is under test here.
  Element.prototype.scrollIntoView = function (this: Element) { if (!this.matches('a[aria-current="page"]')) scrolled.push(this) }
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const page = (role: 'member' | 'lca_admin') => (
  <AuthContext.Provider value={visitor(role)}>
    <MemoryRouter initialEntries={['/governance/board#seat-card-fx-treasurer']}>
      <Routes><Route path="/governance/board" element={<BoardPage />} /></Routes>
    </MemoryRouter>
  </AuthContext.Provider>
)

const settle = () => act(async () => new Promise((r) => setTimeout(r, 30)))

describe('the Board page opened on a seat card', () => {
  it('scrolls to the admin\'s card and focuses the card itself, once, when the role comes after the seats', async () => {
    let view: ReturnType<typeof render> | undefined
    await act(async () => { view = render(page('member')) })
    await settle()
    expect(document.getElementById('seat-card-fx-treasurer')).toBeNull()
    expect(scrolled).toEqual([])

    await act(async () => { view!.rerender(page('lca_admin')) })
    await settle()
    const card = document.getElementById('seat-card-fx-treasurer')!
    expect(card).not.toBeNull()
    expect(scrolled).toEqual([card])
    expect(document.activeElement).toBe(card)
    expect(card.getAttribute('tabindex')).toBe('-1')

    // Leaving the card saves nothing: no field was entered.
    await act(async () => { card.blur() })
    expect(adminUpdateBoardMember).not.toHaveBeenCalled()

    // Drawn again with the same link, it does not jump a second time.
    await act(async () => { view!.rerender(page('lca_admin')) })
    await settle()
    expect(scrolled).toHaveLength(1)
  })

  it('gives a visitor\'s page no seat card ids', async () => {
    await act(async () => { render(page('member')) })
    await settle()
    expect(document.querySelector('[id^="seat-card-"]')).toBeNull()
  })
})
