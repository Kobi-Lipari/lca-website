// @vitest-environment jsdom
//
// The two hero switches: heroLook (the Community and energetic words, type and buttons) and heroPhoto (the lighter photo
// treatment). Each is off as shipped, works alone and with the other, and leaves the page byte for byte as it was when off.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { selectHomeHero } from '@domain/events/homeHero'
import { DECLARED_SWITCHES } from '@/lib/features'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/areas/events/api', () => ({ getChampions: () => Promise.resolve({ champions: [], upcoming: [] }) }))
vi.mock('@/areas/clubs/api', () => ({ getClubs: () => Promise.resolve([]) }))
const { HomeTopV2 } = await import('@/components/home/HomeHero')
const { HERO_LOOK_WORDS, HERO_PHOTO_BAND } = await import('@/components/home/heroLook')

const NOW = Date.parse('2026-12-11T18:00:00Z')
const draw = (props: { look?: boolean; photo?: boolean; lighter?: boolean; phone?: 'a' | 'b' | 'c' } = {}) =>
  render(
    <MemoryRouter>
      <HomeTopV2 pick={selectHomeHero([], NOW)} events={[]} now={NOW} {...props} />
    </MemoryRouter>,
  ).container.innerHTML.replace(/_r_\d+_/g, '_id_')

afterEach(cleanup)


describe('the hero switches', () => {
  it.each(['heroLook', 'heroPhoto'] as const)('%s is a boolean and is declared off', (key) => {
    expect(DECLARED_SWITCHES[key]).toBe(false)
  })

  it('draws the page as it was with both off, lighter or not', () => {
    for (const lighter of [false, true]) {
      expect(draw({ lighter, look: false, photo: false })).toBe(draw({ lighter }))
    }
    const html = draw({ lighter: true })
    expect(html).toContain('brightness(0.6) saturate(0.85)')
    expect(html).toContain('Find your next game in Louisiana.')
    expect(html).not.toContain('hero-photo-band')
  })

  it('heroLook says the headline and the line from one constant, in heavy sans type', () => {
    draw({ look: true })
    const h1 = screen.getByRole('heading', { level: 1, name: HERO_LOOK_WORDS.headline })
    expect(h1.style.fontWeight).toBe('800')
    expect(h1.style.fontFamily).toBe('')
    expect(screen.getByText(HERO_LOOK_WORDS.line)).toBeTruthy()
    expect(screen.queryByText('Find your next game in Louisiana.')).toBeNull()
    expect(document.querySelector('[data-slot="home-hero-search"]')?.className).toContain('rounded-2xl')
  })

  it('heroLook alone leaves the photo dimmed, a little less', () => {
    const html = draw({ look: true })
    expect(html).toContain('brightness(0.72)')
    expect(html).not.toContain('hero-photo-band')
  })

  it('heroPhoto alone keeps today\'s words, takes the dimming off and holds a clear band on a phone', () => {
    const html = draw({ photo: true })
    expect(html).toContain('Find your next game in Louisiana.')
    expect(html).not.toContain('brightness')
    expect(html).toContain(`--hero-photo-band: ${HERO_PHOTO_BAND}px`)
    expect(html).toContain('max-[600px]:hidden')
    expect(html).toContain('object-position: 50% 78%')
  })

  it('both together: the words of heroLook on the photo of heroPhoto', () => {
    const html = draw({ look: true, photo: true })
    expect(html).toContain(HERO_LOOK_WORDS.headline)
    expect(html).not.toContain('brightness')
    expect(html).toContain('object-position: 50% 78%')
  })

  it('leaves the Next up panel and the search words alone in every combination', () => {
    const panels = [{}, { look: true }, { photo: true }, { look: true, photo: true }].map((p) => {
      draw(p)
      const panel = document.querySelector('[data-slot="glass-panel"]')?.outerHTML
      cleanup()
      return panel
    })
    expect(new Set(panels).size).toBe(1)
  })

  it('phone option A swaps the search and chips for one big Find a club button, 44 px or taller', () => {
    const html = draw({ look: true, photo: true, lighter: true, phone: 'a' })
    expect(html).toContain('min-h-14')
    expect(screen.getAllByRole('link', { name: 'Find a club' }).some((l) => l.className.includes('min-h-14'))).toBe(true)
    expect(screen.getByRole('link', { name: 'All tournaments' }).className).toContain('min-h-11')
    expect(document.querySelector('[data-slot="home-top-chips"]')?.className).toContain('max-[600px]:hidden')
  })

  it('phone option B puts the Next up panel before the headline in the page order and hides the photo on a phone', () => {
    draw({ look: true, lighter: true, phone: 'b' })
    const panel = document.querySelector('[data-slot="glass-panel"]')!
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(panel.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(document.querySelector('img')?.className).toContain('max-[600px]:hidden')
  })

  it('phone option C fades the photo band into the navy under the headline', () => {
    const html = draw({ look: true, lighter: true, phone: 'c' })
    expect(html).toContain('--hero-photo-band: 250px')
    expect(html).toContain('min-[601px]:hidden')
    expect(html).not.toContain('pt-[calc(var(--hero-photo-band)+28px)]')
  })

})
