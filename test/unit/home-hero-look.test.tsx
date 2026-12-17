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
const { HERO_LOOK_BAND, HERO_LOOK_WORDS, HERO_PHOTO_BAND } = await import('@/components/home/heroLook')

const NOW = Date.parse('2026-12-11T18:00:00Z')
const draw = (props: { look?: boolean; photo?: boolean; lighter?: boolean; title?: 'a' | 'b' | 'c' } = {}) =>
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
    expect(html).not.toContain('brightness(0.6)')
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

  it('leaves the Next up panel as it was with heroPhoto, and with heroLook changes only its phone padding, least height and gaps', () => {
    const panelOf = (p: { look?: boolean; photo?: boolean }) => {
      draw(p)
      const panel = document.querySelector('[data-slot="glass-panel"]')?.outerHTML
      cleanup()
      return panel
    }
    const off = panelOf({})
    expect(panelOf({ photo: true })).toBe(off)
    const look = panelOf({ look: true })
    expect(look).not.toBe(off)
    expect(panelOf({ look: true, photo: true })).toBe(look)
    expect(look).toContain('max-[600px]:p-4')
    expect(look).toContain('max-[600px]:min-h-[14.5rem]')
    // Every new class is for a phone; the panel's words are the same.
    const strip = (h: string | undefined) => (h ?? '').replace(/ ?max-\[600px\]:[^\s"]+/g, '')
    expect(strip(look)).toBe(strip(off))
  })

  it('on a phone heroLook is a faded photo band behind the headline alone: the line is left out, from 601 it stays', () => {
    const html = draw({ look: true, lighter: true })
    const line = screen.getByText(HERO_LOOK_WORDS.line)
    expect(line.className).toContain('max-[600px]:hidden')
    expect(line.className).toContain('min-[601px]:max-w-[56ch]')
    expect(screen.getByRole('heading', { level: 1 }).className).toContain('max-[600px]:text-[28px]')
    expect(html).toContain(`--hero-photo-band: ${HERO_LOOK_BAND}px`)
    // No padding for a clear band above the words (that is heroPhoto's phone layout): the headline sits on the band.
    expect(html).not.toContain('pt-[calc(var(--hero-photo-band)+28px)]')
    expect(html).toContain('max-[600px]:object-[50%_78%]')
  })

  it('draws the fade in the light ground\'s navy and, in dark, the dark ground\'s, each hidden from 601', () => {
    draw({ look: true, lighter: true })
    const fades = [...document.querySelectorAll('[data-slot="hero-fade"]')] as HTMLElement[]
    expect(fades).toHaveLength(2)
    expect(fades[0].className).toContain('dark:hidden')
    expect(fades[0].style.background).toContain('13, 19, 34')
    expect(fades[1].className).toContain('hidden')
    expect(fades[1].className).toContain('dark:block')
    expect(fades[1].style.background).toContain('11, 14, 21')
    for (const f of fades) expect(f.className).toContain('min-[601px]')
  })

  it('heroPhoto alone still pads the words under its clear band, and heroLook takes that padding off', () => {
    expect(draw({ photo: true })).toContain('pt-[calc(var(--hero-photo-band)+28px)]')
    expect(draw({ look: true, photo: true })).not.toContain('pt-[calc(var(--hero-photo-band)+28px)]')
  })

  it('from 901 px heroLook leaves the words column as it was: left aligned, no centering, only the chips get a faint fill', () => {
    const html = draw({ look: true, lighter: true })
    expect(html).not.toContain('27rem')
    expect(html).not.toContain('min-[901px]:text-center')
    expect(html).not.toContain('min-[901px]:my-auto')
    expect(html).not.toContain('text-balance max-[600px]')
    expect(html).toContain('min-[901px]:py-[65px]')
  })

  it('heroPhoto alone still pads the words under its clear band, and heroLook takes that padding off', () => {
    expect(draw({ photo: true })).toContain('pt-[calc(var(--hero-photo-band)+28px)]')
    expect(draw({ look: true, photo: true })).not.toContain('pt-[calc(var(--hero-photo-band)+28px)]')
  })

  it('on a phone the headline sits centered both ways in a 150 px block, with a little room under it', () => {
    draw({ look: true, lighter: true })
    const block = screen.getByRole('heading', { level: 1 }).parentElement!
    for (const c of ['max-[600px]:min-h-[150px]', 'max-[600px]:flex-col', 'max-[600px]:justify-center', 'max-[600px]:text-center', 'max-[600px]:mb-1.5']) expect(block.className).toContain(c)
    expect(screen.getByRole('heading', { level: 1 }).className).toContain('max-[600px]:mb-0')
  })

  it('heroLook draws the search field and chips outline only: a clear field, light lines, a soft halo, no fill', () => {
    const html = draw({ look: true, lighter: true })
    const form = document.querySelector('[data-slot="home-hero-search"]')!
    expect(form.className).toContain('!bg-transparent')
    expect(form.className).toContain('!border-white/60')
    expect(form.className).toContain('max-[600px]:!py-1.5')
    expect(form.className).toContain('min-[901px]:mt-9')
    expect(html).toContain('text-shadow:0_0_6px')
    expect(html).not.toContain('bg-white/25')
    expect(html).not.toContain('bg-[rgba(13,19,34,0.55)]')
    expect(html).not.toContain('backdrop-blur-md')
    // Off: the field and chips are as they were.
    cleanup()
    const off = draw({ lighter: true })
    expect(off).not.toContain('!bg-transparent')
    expect(off).not.toContain('text-shadow')
  })

  it('from 901 px heroLook gives the headline, line, search and chips more room between them, left aligned', () => {
    const html = draw({ look: true, lighter: true })
    expect(screen.getByRole('heading', { level: 1 }).className).toContain('min-[901px]:mb-5')
    expect(html).toContain('min-[901px]:mt-4')
    expect(html).toContain('min-[901px]:mt-9')
    expect(html).not.toContain('min-[901px]:text-center')
  })

  it('from 601 px the search field outline is 2 px and 85 percent white, the chips match in opacity, and a phone keeps 1 px', () => {
    draw({ look: true, lighter: true })
    const form = document.querySelector('[data-slot="home-hero-search"]')!
    expect(form.className).toContain('min-[601px]:!border-2')
    expect(form.className).toContain('min-[601px]:!border-white/85')
    expect(form.className).toContain('!border-white/60')
    expect(document.querySelector('[data-slot="home-top-chips"] span')?.className).toContain('min-[601px]:!border-white/85')
  })

  it('heroLook shades the photo evenly from 601 to 900 px, where the words fill the width, and with the gradient only from 901', () => {
    const html = draw({ look: true, lighter: true })
    expect(html).toContain('min-[601px]:max-[900.5px]:block')
    expect(html).toContain('max-[900.5px]:hidden')
  })

  it('the phone headline options keep the words, and break lines only on a phone', () => {
    const words = HERO_LOOK_WORDS.headline
    for (const t of ['a', 'b', 'c'] as const) {
      draw({ look: true, lighter: true, title: t })
      const h1 = screen.getByRole('heading', { level: 1 })
      expect(h1.textContent).toBe(words)
      expect(h1.querySelectorAll('span').length).toBeGreaterThan(1)
      for (const sp of h1.querySelectorAll('span')) expect(sp.className).toContain('max-[600px]:block')
      cleanup()
    }
    draw({ look: true, lighter: true, title: 'b' })
    expect(screen.getByRole('heading', { level: 1 }).className).toContain('max-[600px]:text-[34px]')
    cleanup()
    draw({ look: true, lighter: true, title: 'c' })
    expect(screen.getByText('Louisiana chess').className).toContain('min-[601px]:hidden')
    cleanup()
    draw({ look: true, lighter: true })
    expect(screen.getByRole('heading', { level: 1 }).querySelectorAll('span')).toHaveLength(0)
    expect(screen.queryByText('Louisiana chess')).toBeNull()
  })
})
