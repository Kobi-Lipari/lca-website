// @vitest-environment jsdom
// test/unit/club-map-deferred.test.tsx
//
// One club's map (LCAMap, mode "single") asks for Google's script only once
// the map is near the window.
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LCAMap } from '@/areas/clubs/components/LCAMap'

let seen: (entries: Array<{ isIntersecting: boolean }>) => void
const script = () => document.querySelector('script[data-lca-maps]')

beforeEach(() => {
  vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', 'example-key')
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: typeof seen) { seen = callback }
    observe() {}
    disconnect() {}
  })
})

afterEach(() => {
  cleanup()
  script()?.remove()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('one club\'s map', () => {
  it('asks for no script until the map is near the window, then asks once', () => {
    render(<LCAMap mode="single" clubName="Sample Club" places={[{ name: 'Sample Hall', lat: 30, lng: -91 }]} directions={false} />)
    expect(script()).toBeNull()
    act(() => seen([{ isIntersecting: false }]))
    expect(script()).toBeNull()
    act(() => seen([{ isIntersecting: true }]))
    expect(document.querySelectorAll('script[data-lca-maps]')).toHaveLength(1)
  })
})
