// @vitest-environment jsdom
//
// The phone's row of governance tabs scrolls sideways, so the current tab is
// brought into view on load and when the route changes (decision 125): centered
// across and nearest down, so only the row moves and never the page, with no
// animation when the visitor asks for reduced motion.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GovLayout } from '@/areas/governance/components/GovLayout'

const scrolled: Array<{ text: string; options: unknown }> = []

function Page() {
  const navigate = useNavigate()
  return (
    <GovLayout title="Annual business meeting" subtitle="Open to all">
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
  Element.prototype.scrollIntoView = function (this: Element, options?: boolean | ScrollIntoViewOptions) {
    scrolled.push({ text: this.textContent ?? '', options })
  }
  reduceMotion(false)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the phone\'s governance tabs', () => {
  it('bring the current tab into view on load, centered across and nearest down, only for the row\'s own current tab', () => {
    draw('/meeting')
    expect(scrolled).toEqual([{ text: 'Annual Meeting', options: { inline: 'center', block: 'nearest', behavior: 'smooth' } }])
    const tabs = screen.getByRole('navigation', { name: 'Governance' })
    expect(within(tabs).getByRole('link', { current: 'page' }).textContent).toBe('Annual Meeting')
  })

  it('bring the new current tab into view when the route changes', () => {
    draw('/meeting')
    scrolled.length = 0
    fireEvent.click(screen.getByRole('button', { name: 'Go to champions' }))
    expect(scrolled.map((s) => s.text)).toEqual(['State Champions'])
  })

  it('do not animate with reduced motion, and still centre the tab', () => {
    reduceMotion(true)
    draw('/meeting')
    expect(scrolled).toEqual([{ text: 'Annual Meeting', options: { inline: 'center', block: 'nearest', behavior: 'instant' } }])
  })

  it('scroll nothing on a page that is none of the tabs', () => {
    draw('/governance/board/elsewhere')
    expect(scrolled).toEqual([])
  })
})
