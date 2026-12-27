// @vitest-environment jsdom
import { createContext } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ContentsRail } from '@/areas/governance/components/ContentsRail'
import { PreviewBanner } from '@/areas/events/components/PreviewBanner'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'

const viewer = vi.hoisted(() => ({ role: 'lca_admin', loading: false }))
vi.mock('@/contexts/auth-context', () => ({ AuthContext: createContext(null), useAuth: () => ({ member: { role: viewer.role }, loading: viewer.loading }) }))

afterEach(() => { cleanup(); viewer.role = 'lca_admin' })

describe('the hidden event strip', () => {
  const show = () => render(<MemoryRouter><PreviewBanner tournamentId="t1" visible={0} /></MemoryRouter>)

  it('offers Publish it to an admin', () => {
    show()
    expect(screen.getByRole('link', { name: 'Publish it' })).toBeTruthy()
  })

  it.each(['lca_observer', 'lca_officer'])('offers no Publish it to a view-only %s', (role) => {
    viewer.role = role
    show()
    expect(screen.queryByRole('link', { name: 'Publish it' })).toBeNull()
    expect(screen.getByText(/This event is hidden/)).toBeTruthy()
  })
})

describe('the contents rail', () => {
  it('finds sections that arrive after it does', () => {
    const items = [{ id: 'bylaws', label: 'Bylaws' }, { id: 'rules', label: 'Rules' }]
    const rules = document.createElement('section')
    rules.id = 'rules'
    document.body.append(rules)
    render(<ContentsRail items={items} />)
    const bylaws = document.createElement('section')
    bylaws.id = 'bylaws'
    document.body.prepend(bylaws)
    // Bylaws is on screen and Rules far below.
    Object.defineProperty(bylaws, 'offsetParent', { value: document.body })
    Object.defineProperty(rules, 'offsetParent', { value: document.body })
    bylaws.getBoundingClientRect = () => ({ top: 0 }) as DOMRect
    rules.getBoundingClientRect = () => ({ top: 900 }) as DOMRect
    act(() => { window.dispatchEvent(new Event('scroll')) })
    expect(screen.getByRole('link', { name: 'Bylaws' }).getAttribute('aria-current')).toBe('location')
    bylaws.remove()
    rules.remove()
  })
})

describe('the sign-in wait', () => {
  it('says so and offers Try again when it goes on', () => {
    vi.useFakeTimers()
    try {
      viewer.loading = true
      render(<MemoryRouter><ProtectedRoute><p>page</p></ProtectedRoute></MemoryRouter>)
      expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
      act(() => { vi.advanceTimersByTime(8000) })
      expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
    } finally {
      vi.useRealTimers()
      viewer.loading = false
    }
  })
})
