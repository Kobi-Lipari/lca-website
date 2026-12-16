// @vitest-environment jsdom
//
// The trust line (src/components/home/TrustLine.tsx): the items at each width, the phone's words, the links by nav id,
// no wrapping, and the fallback that drops the lowest priority item while the row overflows.
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { TrustLine } from '@/components/home/TrustLine'
import { navEntry } from '@/lib/nav'

const FIG = { champions: 88, clubs: 27 }
const draw = (width: number, figures = FIG) =>
  render(
    <MemoryRouter>
      <TrustLine figures={figures} width={width} />
    </MemoryRouter>,
  )
const items = () => screen.getAllByRole('listitem').map((li) => li.getAttribute('data-trust'))

afterEach(cleanup)

describe('TrustLine', () => {
  it.each([[1440, 6], [1200, 6], [1024, 5], [820, 4], [390, 3]])('shows the items for the width %i, which are %i, as the design checked (the volunteers words are gone)', (width, count) => {
    draw(width as number)
    expect(screen.getAllByRole('listitem')).toHaveLength(count as number)
  })

  const affiliate = () => document.querySelector('[data-trust="affiliate"]')!

  it('says the full affiliate words from 601 px and the shorter ones on a phone', () => {
    draw(820)
    expect(affiliate().textContent).toBe('✓ US Chess state affiliate')
    cleanup()
    draw(390)
    expect(affiliate().textContent).toBe('✓ US Chess affiliate')
  })

  it('draws the affiliate as the other items are drawn: leading words white, the rest in the line colour, no gold', () => {
    draw(1440)
    expect(affiliate().querySelector('b')!.textContent).toBe('US Chess')
    expect(affiliate().querySelector('b')!.className).toContain('text-white')
    expect(affiliate().innerHTML).not.toMatch(/E2C873|226,\s*200|gold/i)
    expect(document.querySelector('[data-slot="home-trust-line"]')!.outerHTML).not.toMatch(/E2C873|226,\s*200|gold/i)
  })

  it('underlines a linked word only on hover and focus, never at rest', () => {
    draw(1440)
    const linked = screen.getAllByRole('link').map((a) => a.querySelector('span span, :scope > span > span:last-child')!.className)
    expect(linked).toHaveLength(4)
    for (const cls of linked) {
      expect(cls).not.toMatch(/(^|\s)underline(\s|$)/)
      expect(cls).toContain('group-hover:underline')
      expect(cls).toContain('group-focus-visible:underline')
    }
  })

  it('links the figures through the nav table and leaves the others plain', () => {
    draw(1440)
    const link = (name: RegExp) => screen.getByRole('link', { name })
    expect(link(/members/).getAttribute('href')).toBe(navEntry('membership').href)
    expect(link(/clubs/).getAttribute('href')).toBe(navEntry('clubMap').href)
    expect(link(/state champions on record/).getAttribute('href')).toBe(navEntry('stateChampions').href)
    expect(link(/regions/).getAttribute('href')).toBe(navEntry('boardRegions').href)
    expect(screen.getAllByRole('link')).toHaveLength(4)
    expect(screen.getByText('1915').closest('a')).toBeNull()
  })

  it('shows the live figures, the clubs rounded down with a plus', () => {
    draw(1440)
    const row = screen.getByRole('list', { name: 'The LCA at a glance' })
    expect(within(row).getByText('88')).toBeTruthy()
    expect(within(row).getByText('25+')).toBeTruthy()
    expect(within(row).getByText('300+')).toBeTruthy()
    expect(within(row).getByText('5')).toBeTruthy()
  })

  it('leaves out a figure that has not loaded, without a placeholder', () => {
    draw(1440, { champions: null, clubs: null })
    expect(items()).toEqual(['affiliate', 'members', 'founded', 'regions'])
    expect(document.body.textContent).not.toMatch(/\b0\+|NaN|undefined|null/)
  })

  it('never wraps: the row is one line of clipped, unwrapped text', () => {
    draw(1440)
    const row = screen.getByRole('list', { name: 'The LCA at a glance' })
    expect(row.className).toMatch(/flex-nowrap/)
    expect(row.className).toMatch(/whitespace-nowrap/)
    expect(row.className).toMatch(/overflow-hidden/)
  })

  it('drops the lowest priority item while the row overflows, and stops when it fits', () => {
    // jsdom has no layout: say the row is 400 px wide and every item present adds 100 px.
    const scroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollWidth')
    const client = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 400 })
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
      configurable: true,
      get(this: HTMLElement) {
        return this.tagName === 'UL' ? this.querySelectorAll('li').length * 100 : 0
      },
    })
    try {
      act(() => { draw(1440) })
      expect(items()).toEqual(['affiliate', 'members', 'clubs', 'founded'])
    } finally {
      if (scroll) Object.defineProperty(HTMLElement.prototype, 'scrollWidth', scroll)
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollWidth
      if (client) Object.defineProperty(HTMLElement.prototype, 'clientWidth', client)
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth
    }
  })

  it('keeps the affiliate even when nothing fits', () => {
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1 })
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, get: () => 999 })
    try {
      act(() => { draw(1440) })
      expect(items()).toEqual(['affiliate'])
    } finally {
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollWidth
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth
    }
  })

  it('mentions no card, no dash and no monospace face', () => {
    draw(1440)
    expect(document.body.textContent).not.toMatch(/\bcard\b|print|mail/i)
    expect(document.body.innerHTML).not.toMatch(/mono/i)
    expect(document.body.textContent).not.toMatch(/[–—]/)
  })
})
