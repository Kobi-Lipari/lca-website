// @vitest-environment jsdom
//
// The directory's map on a build with a maps key asks for the provider's
// script only when it is near the window, when the visitor presses its
// placeholder, or when the page picks a club or a place. Until then the frame
// holds its final size and offers one button. No outside call is made: the
// script loader and the window's observer are stood in for here.
import './holdLookOff'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const loader = vi.hoisted(() => ({ calls: 0 }))
vi.mock('@/areas/clubs/clubMap', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/areas/clubs/clubMap')>()
  return { ...real, loadMapsScript: () => { loader.calls += 1 } }
})

const { default: DirectoryMap } = await import('@/areas/clubs/components/DirectoryMap')

const watchers: Array<(entries: Array<{ isIntersecting: boolean }>) => void> = []
class FakeObserver {
  constructor(callback: (entries: Array<{ isIntersecting: boolean }>) => void) { watchers.push(callback) }
  observe() {}
  disconnect() {}
}

function props(over: Record<string, unknown> = {}) {
  return { mode: 'directory' as const, pins: [], selectedId: null, liftedId: null, onSelect: () => {}, height: 300, ...over }
}

beforeEach(() => {
  loader.calls = 0
  watchers.length = 0
  vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', 'example-key')
  vi.stubGlobal('IntersectionObserver', FakeObserver)
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('the directory map with a maps key', () => {
  it('asks for no script at first, and holds its size with one button', () => {
    render(<DirectoryMap {...props()} />)
    expect(loader.calls).toBe(0)
    const frame = screen.getByRole('group', { name: 'Map of the clubs' })
    expect(frame.style.height).toBe('300px')
    expect(screen.getByRole('button', { name: 'Show the map' })).toBeTruthy()
  })

  it('stays unasked while the window is far from it', () => {
    render(<DirectoryMap {...props()} />)
    act(() => watchers[0]([{ isIntersecting: false }]))
    expect(loader.calls).toBe(0)
  })

  it('asks once the map is near the window and the page has settled', async () => {
    vi.useFakeTimers()
    try {
      render(<DirectoryMap {...props()} />)
      act(() => watchers[0]([{ isIntersecting: true }]))
      await act(async () => { await vi.advanceTimersByTimeAsync(2000) })
      expect(loader.calls).toBe(1)
      expect(screen.queryByRole('button', { name: 'Show the map' })).toBeNull()
      expect(screen.getByText('Loading map...')).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })

  it('asks at once when the visitor presses the button, which a keyboard reaches', () => {
    render(<DirectoryMap {...props()} />)
    const button = screen.getByRole('button', { name: 'Show the map' })
    expect(button.tabIndex).toBe(0)
    fireEvent.click(button)
    expect(loader.calls).toBe(1)
  })

  it('asks at once when the page picks a club', () => {
    const { rerender } = render(<DirectoryMap {...props()} />)
    expect(loader.calls).toBe(0)
    rerender(<DirectoryMap {...props({ selectedId: 'c-example' })} />)
    expect(loader.calls).toBe(1)
  })

  it('asks at once where the browser has no observer, so the map still comes', () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    render(<DirectoryMap {...props()} />)
    expect(loader.calls).toBe(1)
  })
})

describe('the directory map on a phone', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(max-width: 639px)', media: query, addEventListener: () => {}, removeEventListener: () => {} }))
  })

  it('waits for a tap even when it is in the window, and not even an observer is set', () => {
    render(<DirectoryMap {...props()} />)
    expect(watchers).toHaveLength(0)
    expect(loader.calls).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'Show the map' }))
    expect(loader.calls).toBe(1)
  })

  it('waits with no observer in the browser too', () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    render(<DirectoryMap {...props()} />)
    expect(loader.calls).toBe(0)
  })

  it('still asks at once when the page picks a club', () => {
    const { rerender } = render(<DirectoryMap {...props()} />)
    rerender(<DirectoryMap {...props({ selectedId: 'c-example' })} />)
    expect(loader.calls).toBe(1)
  })
})

describe('the directory map with no key', () => {
  it('draws nothing and asks for nothing, as before', () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', '')
    const { container } = render(<DirectoryMap {...props()} />)
    expect(container.innerHTML).toBe('')
    expect(loader.calls).toBe(0)
  })
})
