// @vitest-environment jsdom
//
// What a change of path does to the scroll and the focus
// (src/components/RouteFocus.tsx, src/lib/routeFocus.ts), drawn in a small
// router of made-up pages:
//
// - The first page of a visit is left alone: no scroll, no focus.
// - A new path scrolls the window to the top and gives the focus to the
//   page's h1, which holds tabindex -1, data-route-focus and an outline of
//   none only while it has the focus; a heading's own tabindex and outline
//   are kept.
// - A change of the query alone, an address with a hash, a link that asks
//   to keep the focus, and a new path that keeps the same page under the
//   same heading leave the scroll and the focus where they are.
// - A page whose heading comes later (its code or data still arriving, or
//   the loading line still on screen) is given the focus when the heading
//   appears, unless the visitor has focused something else by then; a page
//   that draws no h1 in time gives the focus to its main.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useEffect, useState } from 'react'
import { Link, MemoryRouter, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RouteFocus } from '@/components/RouteFocus'
import { HEADING_WAIT_MS, ROUTE_FOCUS_ATTR } from '@/lib/routeFocus'

let scrollTo: ReturnType<typeof vi.fn>

beforeEach(() => {
  scrollTo = vi.fn()
  vi.stubGlobal('scrollTo', scrollTo)
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function Page({ title }: { title: string }) {
  return (
    <div>
      <h1>{title}</h1>
      <Link to="/b">Go to B</Link>
      <Link to="/a?x=1">Same page, new query</Link>
      <Link to="/b#part">B at a part</Link>
      <Link to="/b" state={{ keepFocus: true }}>B, keeping the focus</Link>
      <Link to="/section/two">Section two</Link>
    </div>
  )
}

/** One page for every section, so the heading stays the same node. */
function Sections() {
  const { name } = useParams()
  return (
    <div>
      <h1>Sections</h1>
      <p>Showing {name}</p>
      <Link to="/section/two">Section two</Link>
    </div>
  )
}

/** A page whose heading arrives after a wait, as a page's data does. */
function Late({ ms }: { ms: number }) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), ms)
    return () => window.clearTimeout(id)
  }, [ms])
  return ready ? <h1>Late page</h1> : <p>Loading the page</p>
}

/** A page whose loading line stays until a wait is over, with an h1 drawn elsewhere in the main. */
function Loading({ ms }: { ms: number }) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), ms)
    return () => window.clearTimeout(id)
  }, [ms])
  return ready ? <h1>Loaded page</h1> : <><div data-loading-line="">Loading…</div><h1>Not yet</h1></>
}

function GoButton({ to }: { to: string }) {
  const navigate = useNavigate()
  return <button type="button" onClick={() => navigate(to)}>Go to {to}</button>
}

function Site({ start = '/a' }: { start?: string }) {
  return (
    <MemoryRouter initialEntries={[start]}>
      <RouteFocus />
      <header>
        <GoButton to="/late" />
        <GoButton to="/loading" />
        <GoButton to="/plain" />
        <GoButton to="/own" />
        <button type="button">Elsewhere</button>
      </header>
      <main>
        <Routes>
          <Route path="/a" element={<Page title="Page A" />} />
          <Route path="/b" element={<Page title="Page B" />} />
          <Route path="/section/:name" element={<Sections />} />
          <Route path="/late" element={<Late ms={500} />} />
          <Route path="/loading" element={<Loading ms={500} />} />
          <Route path="/plain" element={<p>A page with no heading</p>} />
          <Route path="/own" element={<h1 tabIndex={0} style={{ outline: '3px dotted red' }}>Own tab stop</h1>} />
        </Routes>
      </main>
    </MemoryRouter>
  )
}

function heading(name: string) {
  return screen.getByRole('heading', { level: 1, name })
}

describe('route focus', () => {
  it('leaves the first page of a visit alone', () => {
    render(<Site />)
    expect(scrollTo).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(document.body)
    expect(heading('Page A').hasAttribute('tabindex')).toBe(false)
  })

  it('scrolls to the top and focuses the new heading, without a tab stop or a ring once it lets go', () => {
    render(<Site />)
    const link = screen.getByRole('link', { name: 'Go to B' })
    link.focus()
    fireEvent.click(link)
    const h1 = heading('Page B')
    expect(scrollTo).toHaveBeenCalledWith(0, 0)
    expect(document.activeElement).toBe(h1)
    expect(h1.getAttribute('tabindex')).toBe('-1')
    expect(h1.hasAttribute(ROUTE_FOCUS_ATTR)).toBe(true)
    expect(h1.style.getPropertyValue('outline')).toBe('none')
    // Tab moves on: the heading gives back its tabindex, its mark and its outline.
    screen.getByRole('button', { name: 'Elsewhere' }).focus()
    expect(h1.hasAttribute('tabindex')).toBe(false)
    expect(h1.hasAttribute(ROUTE_FOCUS_ATTR)).toBe(false)
    expect(h1.hasAttribute('style')).toBe(false)
  })

  it('focuses the heading when the path changes from a control outside the page', () => {
    render(<Site />)
    const button = screen.getByRole('button', { name: 'Go to /plain' })
    button.focus()
    fireEvent.click(button)
    // /plain draws no heading; go on to a page that does, from the header.
    const toB = screen.getByRole('button', { name: 'Go to /own' })
    toB.focus()
    fireEvent.click(toB)
    const h1 = heading('Own tab stop')
    expect(document.activeElement).toBe(h1)
    // Its own tab stop is kept, and kept when it lets go.
    expect(h1.getAttribute('tabindex')).toBe('0')
    screen.getByRole('button', { name: 'Elsewhere' }).focus()
    expect(h1.getAttribute('tabindex')).toBe('0')
    expect(h1.hasAttribute(ROUTE_FOCUS_ATTR)).toBe(false)
    // Its own outline comes back too.
    expect(h1.style.getPropertyValue('outline')).toBe('3px dotted red')
  })

  it('leaves the scroll and the focus alone for a new query on the same path', () => {
    render(<Site />)
    const link = screen.getByRole('link', { name: 'Same page, new query' })
    link.focus()
    fireEvent.click(link)
    expect(scrollTo).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Same page, new query' }))
  })

  it('leaves an address with a hash to the page', () => {
    render(<Site />)
    fireEvent.click(screen.getByRole('link', { name: 'B at a part' }))
    expect(heading('Page B')).toBeTruthy()
    expect(scrollTo).not.toHaveBeenCalled()
    expect(document.activeElement).not.toBe(heading('Page B'))
  })

  it('keeps the focus when the link asks to', () => {
    render(<Site />)
    fireEvent.click(screen.getByRole('link', { name: 'B, keeping the focus' }))
    expect(heading('Page B')).toBeTruthy()
    expect(scrollTo).not.toHaveBeenCalled()
    expect(document.activeElement).not.toBe(heading('Page B'))
  })

  it('keeps the scroll and the focus when the same page stays under the same heading', () => {
    render(<Site start="/section/one" />)
    const h1 = heading('Sections')
    const link = screen.getByRole('link', { name: 'Section two' })
    link.focus()
    fireEvent.click(link)
    expect(screen.getByText('Showing two')).toBeTruthy()
    expect(heading('Sections')).toBe(h1)
    expect(scrollTo).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(link)
  })

  it('focuses a heading that arrives after the path changed', async () => {
    vi.useFakeTimers()
    render(<Site />)
    const button = screen.getByRole('button', { name: 'Go to /late' })
    button.focus()
    fireEvent.click(button)
    expect(scrollTo).toHaveBeenCalledWith(0, 0)
    expect(document.activeElement).toBe(button)
    await act(async () => { await vi.advanceTimersByTimeAsync(600) })
    expect(document.activeElement).toBe(heading('Late page'))
  })

  it('waits for the loading line to go before it takes the heading', async () => {
    vi.useFakeTimers()
    render(<Site />)
    fireEvent.click(screen.getByRole('button', { name: 'Go to /loading' }))
    expect(document.activeElement).not.toBe(heading('Not yet'))
    await act(async () => { await vi.advanceTimersByTimeAsync(600) })
    expect(document.activeElement).toBe(heading('Loaded page'))
  })

  it('never takes the focus from where the visitor put it while the page arrived', async () => {
    vi.useFakeTimers()
    render(<Site />)
    fireEvent.click(screen.getByRole('button', { name: 'Go to /late' }))
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' })
    elsewhere.focus()
    await act(async () => { await vi.advanceTimersByTimeAsync(HEADING_WAIT_MS + 1000) })
    expect(document.activeElement).toBe(elsewhere)
  })

  it('gives the focus to the main when the page draws no heading in time', async () => {
    vi.useFakeTimers()
    render(<Site />)
    const button = screen.getByRole('button', { name: 'Go to /plain' })
    button.focus()
    fireEvent.click(button)
    expect(document.activeElement).toBe(button)
    await act(async () => { await vi.advanceTimersByTimeAsync(HEADING_WAIT_MS - 1) })
    expect(document.activeElement).toBe(button)
    await act(async () => { await vi.advanceTimersByTimeAsync(2) })
    const main = screen.getByRole('main')
    expect(document.activeElement).toBe(main)
    expect(main.getAttribute('tabindex')).toBe('-1')
    expect(main.hasAttribute(ROUTE_FOCUS_ATTR)).toBe(true)
  })

  it('stops waiting for the old page once another path is opened', async () => {
    vi.useFakeTimers()
    render(<Site />)
    fireEvent.click(screen.getByRole('button', { name: 'Go to /plain' }))
    const toLate = screen.getByRole('button', { name: 'Go to /late' })
    toLate.focus()
    fireEvent.click(toLate)
    await act(async () => { await vi.advanceTimersByTimeAsync(600) })
    expect(document.activeElement).toBe(heading('Late page'))
    // The first wait's fallback never fires over it.
    await act(async () => { await vi.advanceTimersByTimeAsync(HEADING_WAIT_MS + 1000) })
    expect(document.activeElement).toBe(heading('Late page'))
  })
})
