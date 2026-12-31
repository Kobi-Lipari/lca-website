// @vitest-environment jsdom
//
// The phone's row of governance tabs scrolls sideways, so the current tab is
// brought into view on load and when the route changes (decision 125): centered
// across by moving the row's own scroll, never by scrollIntoView, which would
// move the keyboard's starting point and send the first Tab past the skip link,
// with no animation when the visitor asks for reduced motion.
import './holdChampionsPageOff'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GovLayout } from '@/areas/governance/components/GovLayout'

// On since the governance tidy-up's switch-on; held off here, so the page is as it was. test/unit/governance-tidy.test.tsx holds it with it on.
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  // newAbout is held off too: with it on, /meeting draws the About page's tabs (test/unit/about-strip.test.tsx) and not this row.
  return { ...real, FEATURES: { ...real.FEATURES, governanceTidy: false, newAbout: false } }
})

const scrolled: Array<{ text: string; options: unknown }> = []
let intoView = 0

function Page() {
  const navigate = useNavigate()
  return (
    <GovLayout title="Annual meeting" subtitle="Open to all">
      <button type="button" onClick={() => navigate('/champions')}>Go to champions</button>
    </GovLayout>
  )
}

function draw(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Page />
    </MemoryRouter>,
  )
}

function reduceMotion(on: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: on && query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
    onchange: null,
  }))
}

beforeEach(() => {
  scrolled.length = 0
  intoView = 0
  Element.prototype.scrollIntoView = function () { intoView += 1 }
  // The row's own scroll: the text is the row's current tab.
  Element.prototype.scrollTo = function (this: Element, options?: ScrollToOptions | number) {
    scrolled.push({ text: this.querySelector('[aria-current="page"]')?.textContent ?? '', options })
  } as typeof Element.prototype.scrollTo
  reduceMotion(false)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the phone\'s governance tabs', () => {
  it('bring the current tab into view on load, centered across and nearest down, only for the row\'s own current tab', () => {
    draw('/meeting')
    expect(scrolled).toEqual([{ text: 'Annual meeting', options: { left: 0, behavior: 'smooth' } }])
    expect(intoView, 'scrollIntoView is never used, so the keyboard starts at the top').toBe(0)
    const tabs = screen.getByRole('navigation', { name: 'Governance' })
    expect(within(tabs).getByRole('link', { current: 'page' }).textContent).toBe('Annual meeting')
  })

  it('bring the new current tab into view when the route changes', () => {
    draw('/meeting')
    scrolled.length = 0
    fireEvent.click(screen.getByRole('button', { name: 'Go to champions' }))
    expect(scrolled.map((s) => s.text)).toEqual(['State champions'])
  })

  it('do not animate with reduced motion, and still centre the tab', () => {
    reduceMotion(true)
    draw('/meeting')
    expect(scrolled).toEqual([{ text: 'Annual meeting', options: { left: 0, behavior: 'instant' } }])
  })

  it('scroll nothing on a page that is none of the tabs', () => {
    draw('/governance/board/elsewhere')
    expect(scrolled).toEqual([])
  })
})
