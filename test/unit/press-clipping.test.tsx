// @vitest-environment jsdom
//
// The founding notice's clipping on About LCA: src/areas/governance/components/PressNotices.tsx.
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PressNotices } from '@/areas/governance/components/PressNotices'
import { FOUNDING_CLIPPING_PATH, FOUNDING_NOTICE_HREF } from '@/lib/foundingNotice'

const draw = (path: string) => render(<MemoryRouter initialEntries={[path]}><PressNotices /></MemoryRouter>)

afterEach(() => {
  cleanup()
  delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
})

describe('the clipping of the founding notice', () => {
  it('is the figure the homepage links to, with its picture and the link to the scanned page', () => {
    const { container } = draw('/about')
    const figure = container.querySelector(`figure#${FOUNDING_CLIPPING_PATH.split('#')[1]}`)!
    const image = figure.querySelector('img')!
    expect(existsSync(join(resolve(__dirname, '../../public'), image.getAttribute('src')!))).toBe(true)
    expect(image.getAttribute('alt')).toContain('organized Dec. 18 at New Orleans')
    const link = screen.getByRole('link', { name: 'See the full newspaper page (opens in a new tab)' })
    expect(link.getAttribute('href')).toBe(FOUNDING_NOTICE_HREF)
    expect(link.getAttribute('target')).toBe('_blank')
  })

  it('is brought into view and given the focus when the address names it, and not otherwise', () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    draw('/about')
    expect(scroll).not.toHaveBeenCalled()
    cleanup()
    const { container } = draw(FOUNDING_CLIPPING_PATH)
    expect(scroll).toHaveBeenCalled()
    expect(document.activeElement).toBe(container.querySelector('figure'))
  })
})
