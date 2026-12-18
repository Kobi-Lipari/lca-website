// @vitest-environment jsdom
//
// The home hero with a photo an admin chose for its top (sitePhotos): the built-in picture is drawn exactly as it was with none
// chosen or the switch off; with one chosen the hall photo is replaced by the chosen photo's sizes, at its focus point, hidden
// from a screen reader, and every shade over it, the panel's glass and the trust strip are raised to the photo's measured cover,
// so the stronger of the two stands at each point. The shades' stops are held equal to the gradients they restate.
import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { selectHomeHero } from '@domain/events/homeHero'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/areas/events/api', () => ({ getChampions: () => Promise.resolve({ champions: [], upcoming: [] }), getResults: () => Promise.resolve({ events: [], years: [], year: null }) }))
vi.mock('@/areas/clubs/api', () => ({ getClubs: () => Promise.resolve([]) }))
const held = vi.hoisted(() => ({ on: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: Object.defineProperty({ ...real.FEATURES }, 'sitePhotos', { get: () => held.on, enumerable: true }) }
})
const { HomeTopV2 } = await import('@/components/home/HomeHero')
const hero = await import('@/components/home/heroLook')
const { SITE_PHOTO_NOTE_ID, resetSitePhotos } = await import('@/lib/sitePhotos')
const { TrustLine } = await import('@/components/home/TrustLine')

const NOW = Date.parse('2026-12-11T18:00:00Z')
const PHOTO = { id: 'a'.repeat(32), type: 'webp', widths: [640, 1024, 1600], width: 1600, height: 1200, alt: 'Players at tables', focusX: 20, focusY: 85, scrim: 0.72 }
const putNote = () => {
  const el = document.createElement('script')
  el.type = 'application/json'
  el.id = SITE_PHOTO_NOTE_ID
  el.textContent = JSON.stringify({ homeTop: PHOTO })
  document.head.appendChild(el)
}
const draw = (props: { look?: boolean; photo?: boolean } = {}, trust?: React.ReactNode) =>
  render(
    <MemoryRouter>
      <HomeTopV2 pick={selectHomeHero([], NOW)} events={[]} now={NOW} trust={trust} {...props} />
    </MemoryRouter>,
  ).container

beforeEach(() => { held.on = true; resetSitePhotos(); vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined))) })
afterEach(() => { cleanup(); vi.unstubAllGlobals(); document.getElementById(SITE_PHOTO_NOTE_ID)?.remove() })

const alphas = (css: string) => [...css.matchAll(/rgba\(\d+,\s*\d+,\s*\d+,\s*([0-9.]+)\)/g)].map((m) => Number(m[1]))
const gradientOf = (container: HTMLElement, slot: string) => container.querySelector<HTMLElement>(slot)?.style.background ?? ''

describe('the shades\' stops', () => {
  it('restate the gradients they stand for, stop by stop', () => {
    const pairs: Array<[string, ReadonlyArray<{ alpha: number }>]> = [
      [hero.HERO_LOOK_SHADE, hero.HERO_LOOK_SHADE_STOPS], [hero.HERO_PHOTO_SHADE, hero.HERO_PHOTO_SHADE_STOPS], [hero.HERO_LOOK_PHOTO_SHADE, hero.HERO_LOOK_PHOTO_SHADE_STOPS],
      ['linear-gradient(90deg, rgba(13,19,34,0.93), rgba(13,19,34,0.4))', hero.HERO_SHADE_STOPS],
    ]
    for (const [css, stops] of pairs) expect(alphas(css)).toEqual(stops.map((s) => s.alpha))
    // The fade ends on the ground's own colour, which is a solid stop.
    expect(alphas(hero.HERO_LOOK_FADE_LIGHT)).toEqual(hero.HERO_LOOK_FADE_STOPS.slice(0, -1).map((s) => s.alpha))
    expect(alphas(hero.HERO_LOOK_FADE_DARK)).toEqual(hero.HERO_LOOK_FADE_STOPS.slice(0, -1).map((s) => s.alpha))
    expect(hero.HERO_LOOK_FADE_LIGHT.endsWith('#0D1322 100%)')).toBe(true)
    expect(hero.HERO_LOOK_FADE_DARK.endsWith('#0B0E15 100%)')).toBe(true)
    expect(hero.HERO_LOOK_TABLET_SHADE).toBe(hero.tabletShadeFor(0))
  })
})

describe('with no photo chosen, or the switch off', () => {
  it('draws the built-in hall photo, as it was', () => {
    for (const props of [{}, { look: true, photo: true }]) {
      const c = draw(props)
      expect(c.querySelector('picture')).not.toBeNull()
      expect(c.querySelector('[data-slot="site-photo"]')).toBeNull()
    }
  })
  it('draws the built-in hall photo while the switch is off, whatever the page names', () => {
    held.on = false
    putNote()
    const c = draw({ look: true, photo: true })
    expect(c.querySelector('picture')).not.toBeNull()
    expect(c.querySelector('[data-slot="site-photo"]')).toBeNull()
  })
})

describe('with a photo chosen', () => {
  it.each([[{}], [{ look: true }], [{ photo: true }], [{ look: true, photo: true }]])('draws it in place of the hall photo, hidden from a screen reader, at its focus point (%j)', (props) => {
    putNote()
    const c = draw(props)
    const img = c.querySelector<HTMLImageElement>('[data-slot="site-photo"]')!
    expect(img).not.toBeNull()
    expect(c.querySelector('picture')).toBeNull()
    expect(img.getAttribute('alt')).toBe('')
    expect(img.getAttribute('aria-hidden')).toBe('true')
    expect(img.getAttribute('loading')).toBe('eager')
    expect(img.style.objectPosition).toBe('20% 85%')
    expect(img.getAttribute('srcset')).toContain(`/api/site-photos/${PHOTO.id}-1600.webp 1600w`)
    expect(img.style.filter).toBe('')
    expect(img.className).toContain(props.look || props.photo ? 'max-[600px]:h-[var(--hero-photo-band)]' : 'object-cover')
  })

  it('raises every stop of the side shade to the cover, and none is lowered', () => {
    putNote()
    for (const [props, stops] of [
      [{}, hero.HERO_SHADE_STOPS], [{ look: true }, hero.HERO_LOOK_SHADE_STOPS], [{ photo: true }, hero.HERO_PHOTO_SHADE_STOPS], [{ look: true, photo: true }, hero.HERO_LOOK_PHOTO_SHADE_STOPS],
    ] as const) {
      const c = draw(props)
      const shade = [...c.querySelectorAll<HTMLElement>('[aria-hidden="true"]')].map((el) => el.style.background).find((b) => b.startsWith('linear-gradient(90deg')) ?? ''
      expect(alphas(shade)).toEqual(stops.map((s) => Math.max(s.alpha, 0.72)))
      cleanup()
    }
  })

  it('raises the phone fade from where the words begin, leaves the clear top as it was, and ends on the ground\'s own colour', () => {
    putNote()
    const c = draw({ look: true, photo: true })
    const fades = [...c.querySelectorAll<HTMLElement>('[data-slot="hero-fade"]')].map((el) => el.style.background)
    expect(fades).toHaveLength(2)
    for (const fade of fades) {
      expect(alphas(fade)).toEqual([0.12, 0.22, 0.8, 0.8, 0.72, 0.72])
    }
    // A solid stop is written as rgb() by the browser.
    expect(fades[0]).toContain('rgb(13, 19, 34) 100%')
    expect(fades[1]).toContain('rgb(11, 14, 21) 100%')
  })

  it('raises the tablet shade, the panel\'s glass and the trust strip to the cover, and never lowers them', () => {
    putNote()
    const c = draw({ look: true, photo: true }, <TrustLine figures={{ champions: 30, clubs: 25 }} />)
    expect(c.innerHTML.replace(/\s/g, '')).toContain('rgba(13,19,34,0.78)')
    expect(gradientOf(c, '[data-slot="glass-panel"]').replace(/\s/g, '')).toContain('rgba(13,19,34,0.72)')
    expect(c.querySelector<HTMLElement>('[data-slot="home-trust-line"]')!.style.background.replace(/\s/g, '')).toContain('rgba(13,19,34,0.72)')
    cleanup()
    // A weak cover never lowers what the page already had.
    document.getElementById(SITE_PHOTO_NOTE_ID)?.remove()
    resetSitePhotos()
    const el = document.createElement('script')
    el.type = 'application/json'
    el.id = SITE_PHOTO_NOTE_ID
    el.textContent = JSON.stringify({ homeTop: { ...PHOTO, scrim: 0.5 } })
    document.head.appendChild(el)
    const weak = draw({ look: true, photo: true }, <TrustLine figures={{ champions: 30, clubs: 25 }} />)
    expect(gradientOf(weak, '[data-slot="glass-panel"]').replace(/\s/g, '')).toContain('rgba(13,19,34,0.55)')
    expect(weak.querySelector<HTMLElement>('[data-slot="home-trust-line"]')!.style.background.replace(/\s/g, '')).toContain('rgba(13,19,34,0.62)')
    expect(weak.innerHTML.replace(/\s/g, '')).toContain('rgba(13,19,34,0.78)')
  })
})
