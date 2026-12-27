// @vitest-environment jsdom
//
// The page header photo (switch pageHeaderPhotos).
//
// - Off, a header is drawn exactly as it was, whether or not its page names a photo: the same markup to the character, no layer, the
//   line under the title in white at 60 percent.
// - On, the pages that name a photo get the photo, an even shade below 901 pixels and a falling one from 901, and the line under the
//   title in Home's soft line color; a header that names none is unchanged, and so is its height (the layers are placed absolutely).
import './holdLookOff'
import { cleanup, render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const flags = vi.hoisted(() => ({ pageHeaderPhotos: false, pageHeaderSeal: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      get pageHeaderPhotos() { return flags.pageHeaderPhotos },
      get pageHeaderSeal() { return flags.pageHeaderSeal },
    },
  }
})

import { PageHero } from '@/components/PageHero'
import { HEADER_PHOTOS, HEADER_PHOTO_PAGES, evenShadeCss, fallShadeCss } from '@/lib/pageHeaderPhotos'
import { DECLARED_SWITCHES } from '@/lib/features'

afterEach(() => {
  cleanup()
  flags.pageHeaderPhotos = false
  flags.pageHeaderSeal = true
})

const TRAIL = [{ label: 'Home', to: '/' }, { label: 'Membership' }]
const draw = (ui: ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>).container

describe('pageHeaderPhotos', () => {
  it('ships on', () => {
    expect(DECLARED_SWITCHES.pageHeaderPhotos).toBe(true)
  })

  for (const seal of [true, false]) {
    describe(`with pageHeaderSeal ${seal ? 'on' : 'off'}`, () => {
      it('off, draws every header exactly as it was, with or without a page named', () => {
        flags.pageHeaderSeal = seal
        const base = draw(<PageHero title="Membership" subtitle="Join and support chess." trail={TRAIL} />).innerHTML
        for (const page of HEADER_PHOTO_PAGES) {
          cleanup()
          const named = draw(<PageHero photo={page} title="Membership" subtitle="Join and support chess." trail={TRAIL} />).innerHTML
          expect(named).toBe(base)
        }
        cleanup()
        const c = draw(<PageHero photo="membership" title="Membership" subtitle="Join and support chess." trail={TRAIL} />)
        expect(c.querySelector('[data-slot="header-photo"]')).toBeNull()
        expect(c.querySelector('[data-slot="header-photo-shade"]')).toBeNull()
        expect(c.querySelector('section')!.className).toBe('border-b-[3px] border-lca-gold bg-brand-navy text-white')
        expect(c.querySelector('p.max-w-xl')!.getAttribute('style')).toBeNull()
        expect(c.querySelector('p.max-w-xl')!.className).toBe(seal ? 'col-span-full max-w-xl text-sm leading-relaxed text-white/60 sm:mt-2' : 'mt-2 max-w-xl text-sm leading-relaxed text-white/60')
      })

      it('on, draws a header that names no page exactly as it was', () => {
        flags.pageHeaderSeal = seal
        const off = draw(<PageHero title="Membership" subtitle="Join and support chess." trail={TRAIL} />).innerHTML
        cleanup()
        flags.pageHeaderPhotos = true
        const on = draw(<PageHero title="Membership" subtitle="Join and support chess." trail={TRAIL} />).innerHTML
        expect(on).toBe(off)
      })
    })
  }

  it('on, puts the photo and the two shades behind the content of a header that names its page', () => {
    flags.pageHeaderPhotos = true
    for (const page of HEADER_PHOTO_PAGES) {
      cleanup()
      const c = draw(<PageHero photo={page} title="Membership" subtitle="Join and support chess." trail={TRAIL} />)
      const section = c.querySelector('section')!
      expect(section.className).toContain('relative isolate')
      // Above the list's month headings and the table's pinned cells, which would otherwise cover an open filter menu.
      expect(section.className).toContain('z-[4]')
      // The header itself never clips: its menus open past its foot. The photo's own layer holds the crop.
      expect(section.className).not.toContain('overflow-hidden')
      const layer = section.querySelector('[data-slot="header-photo"]') as HTMLElement
      expect(layer.getAttribute('data-photo-page')).toBe(page)
      expect(layer.getAttribute('aria-hidden')).toBe('true')
      expect(layer.className).toContain('absolute inset-0')
      expect(layer.className).toContain('overflow-hidden')
      const img = layer.querySelector('img') as HTMLImageElement
      expect(img.getAttribute('alt')).toBe('')
      expect(img.style.filter).toContain('blur(')
      const shades = [...section.querySelectorAll('[data-slot="header-photo-shade"]')] as HTMLElement[]
      expect(shades).toHaveLength(2)
      expect(shades.every((s) => s.className.includes('absolute inset-0'))).toBe(true)
      expect(shades[0].className).toContain('min-[901px]:hidden')
      expect(shades[1].className).toContain('max-[900.5px]:hidden')
      const flat = (el: HTMLElement) => (el.getAttribute('style') ?? '').replace(/\s/g, '')
      expect(flat(shades[0])).toContain(evenShadeCss(page))
      // jsdom does not keep a gradient written with max() in a stop, so the falling one is held by its builder alone.
      expect(fallShadeCss(page)).toMatch(HEADER_PHOTOS[page].flat
        ? /^linear-gradient\(90deg, rgba\(13,19,34,0\.\d+\) 0px, rgba\(13,19,34,0\.\d+\) 100%\)$/
        : /^linear-gradient\(90deg, rgba\(13,19,34,0\.\d+\) 0px, rgba\(13,19,34,0\.\d+\) calc\(max\(0px, \(100% - 1152px\) \/ 2\) \+ 780px\), rgba\(13,19,34,0\) 100%\)$/)
      // The layers come before the header's own content, which is what keeps the header's height.
      expect(section.firstElementChild).toBe(layer)
      // Home's soft line color, as a style, in place of white at 60 percent.
      expect((section.querySelector('p.max-w-xl') as HTMLElement).style.color).toBe('rgb(207, 214, 228)')
      expect(section.querySelector('p.max-w-xl')!.className).not.toContain('text-white/60')
      expect(section.querySelectorAll('h1')).toHaveLength(1)
    }
  })
})
