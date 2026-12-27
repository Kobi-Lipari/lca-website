// @vitest-environment jsdom
//
// With no signal: a tab keeps the page on screen and says "No connection"; a page file that cannot be fetched
// never reloads the tab into the browser's offline page; the screen it leaves says to check the connection, with
// Try again, under the header and tabs; and Go home really recovers.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ErrorBoundary } from '@/components/errors/ErrorBoundary'
import { PRELOAD_ERROR_EVENT, reloadOnStaleChunk } from '@/lib/reloadOnStaleChunk'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/contexts/auth-context', () => ({ useAuth: () => ({ user: null, loading: false, member: null, role: 'member' }) }))
const { BottomTabs } = await import('@/components/layout/BottomTabs')

const offline = () => vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
afterEach(() => { cleanup(); vi.restoreAllMocks() })

function Where() { return <output data-testid="where">{useLocation().pathname}</output> }

describe('a tab with no signal', () => {
  it('keeps the current page and says No connection', () => {
    offline()
    render(<MemoryRouter initialEntries={['/']}><BottomTabs /><Where /></MemoryRouter>)
    fireEvent.click(screen.getByRole('link', { name: 'Tournaments' }))
    expect(screen.getByTestId('where').textContent).toBe('/')
    expect(screen.getByText('No connection').getAttribute('role')).toBe('status')
  })
})

describe('the stale page guard with no signal', () => {
  it('does not reload, and spends neither mark', () => {
    offline()
    window.sessionStorage.clear()
    let listener: (e: Event) => void = () => {}
    const reload = vi.fn()
    reloadOnStaleChunk({ addEventListener: (_t, l) => { listener = l } }, () => window.sessionStorage, reload)
    const event = new Event(PRELOAD_ERROR_EVENT, { cancelable: true })
    listener(event)
    expect(reload).not.toHaveBeenCalled()
    expect(event.defaultPrevented).toBe(false)
    expect(window.sessionStorage.length).toBe(0)
  })
})

function Gone(): never { throw new TypeError('Failed to fetch dynamically imported module: https://lca.test/assets/X.js') }
function Broken(): never { throw new Error('boom') }
const app = (entry: string) => (
  <MemoryRouter initialEntries={[entry]}>
    <ErrorBoundary>
      <Routes>
        <Route path="/" element={<p>Home page</p>} />
        <Route path="/gone" element={<Gone />} />
        <Route path="/broken" element={<Broken />} />
      </Routes>
    </ErrorBoundary>
  </MemoryRouter>
)

describe('the error screen', () => {
  it('for a page file that would not come, says to check the connection and offers Try again', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    offline()
    render(app('/gone'))
    expect(screen.getByRole('alert').textContent).toContain('Check your connection')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.getByRole('alert').textContent).toContain('No connection')
  })

  it('Go home recovers', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(app('/broken'))
    fireEvent.click(screen.getByRole('link', { name: 'Go home' }))
    expect(await screen.findByText('Home page')).toBeTruthy()
  })

  it('is drawn inside the page frame, so the header and tabs stay', async () => {
    const source = (await import('node:fs')).readFileSync('src/App.tsx', 'utf8')
    expect(source).toContain('<PageBoundary>')
    expect(source.indexOf('<PageBoundary>')).toBeGreaterThan(source.indexOf('<main '))
    expect(source.indexOf('</PageBoundary>')).toBeLessThan(source.indexOf('</main>'))
  })
})
