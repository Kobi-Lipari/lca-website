// @vitest-environment jsdom
//
// The homepage hero (WS01 step 29; acceptance criterion 4: nothing on the
// site moves on by itself), once the slideshow is deleted (WS03).
//
// - The hero is one still picture in every look. The page starts no timer at
//   all, and after 60 seconds of fake time the hero is the same to the
//   attribute. The picture is slide 1 as a <picture>, its AVIF and WebP files
//   at 640, 1024 and 1600 pixels, the photo's own shape (2048 by 1237) as its
//   width and height, fetched first and never lazy, with the JPEG as the
//   img's own src for a browser that shows neither format, under the slide's
//   darkening, tint, gradient and label; the words, the two buttons and the
//   three figures are over it, in the one element marked data-ground="dark",
//   with no slide control.
// - With newLook on the words are the new look's (no since-1915 pill, Find a
//   club for the second button, the regions for the third figure); with it
//   off they are today's (the pill, Join LCA, years of history).
//
// The switch is flipped inside this one file, through a getter on the mocked
// FEATURES, so both looks are drawn from the same code. The page's two lists
// are answered with empty ones and the Facebook band is left out: only the
// hero is read here.
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({ newLook: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      newHome: false,
      get newLook() {
        return flags.newLook
      },
    },
  }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
// The Facebook band fetches from the server; the hero is what is read here.
vi.mock('@/components/FacebookFeed', () => ({ FacebookFeed: () => null }))
vi.mock('@/components/SocialFeed', () => ({ SocialFeed: () => null }))

const { HomePage } = await import('@/pages/HomePage')

/** A visitor who is not signed in. */
const SIGNED_OUT = { user: null, member: null, session: null, role: 'member', loading: false } as unknown as AuthContextValue

/** The darkening the slideshow gives each photo, which the still picture keeps. */
const SHADE = 'filter: grayscale(35%) brightness(0.55) contrast(1.05); transform: scale(1.04);'
const FILES = '/src/assets/generated/LCA_Slide_1'
/** Slide 1's photo as the repository holds it, the img's own src. */
const SLIDE_1 = '/src/assets/LCA_Slide_1.jpg'
const srcset = (format: string) => [640, 1024, 1600].map((w) => `${FILES}-${w}.${format} ${w}w`).join(', ')

/** Draws the page with newLook on or off and lets its two list requests settle. */
async function drawHome(newLook: boolean) {
  flags.newLook = newLook
  const view = render(
    <AuthContext.Provider value={SIGNED_OUT}>
      <MemoryRouter initialEntries={['/']}>
        <HomePage />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await act(async () => {})
  const hero = () => view.container.querySelector('[data-ground="dark"]') as HTMLElement
  return { ...view, hero }
}

/** Moves the fake clock on, inside act so the page draws what it changes. */
async function wait(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms)
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const body = String(url).startsWith('/api/clearinghouse') ? { tournaments: [] } : []
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  flags.newLook = false
})

describe('the homepage hero with newLook on: one still picture, nothing on a timer', () => {
  it('draws no slideshow and starts no timer, so after 60 seconds the hero is the same to the attribute', async () => {
    const interval = vi.spyOn(globalThis, 'setInterval')
    const timeout = vi.spyOn(globalThis, 'setTimeout')
    const { container, hero } = await drawHome(true)
    expect(container.querySelectorAll('[data-ground="dark"]')).toHaveLength(1)
    expect(interval).not.toHaveBeenCalled()
    expect(timeout).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
    const before = hero().outerHTML
    await wait(60_000)
    expect(hero().outerHTML).toBe(before)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('has no slide control, no track that moves and no slide but the first', async () => {
    const { hero } = await drawHome(true)
    expect(screen.queryByRole('button', { name: /slide/i })).toBeNull()
    expect(hero().querySelectorAll('button')).toHaveLength(0)
    expect(hero().querySelector('[style*="translateX"]')).toBeNull()
    expect(hero().querySelector('[style*="background-image"]')).toBeNull()
    expect(hero().querySelectorAll('img')).toHaveLength(1)
    expect(hero().textContent).toContain('Louisiana Chess Community')
    for (const label of ['Club tournaments across the state', 'Scholastic chess in Louisiana', 'Players across the Pelican State', 'Chess for every generation']) {
      expect(hero().textContent, label).not.toContain(label)
    }
  })

  it('draws slide 1 as a picture: AVIF and WebP at three widths, its own shape, fetched first, its JPEG the fallback, and decoration', async () => {
    const { hero } = await drawHome(true)
    const picture = hero().querySelector(':scope > picture') as HTMLElement
    expect(picture).not.toBeNull()
    const sources = [...picture.querySelectorAll('source')].map((s) => ({ type: s.getAttribute('type'), srcset: s.getAttribute('srcset'), sizes: s.getAttribute('sizes') }))
    expect(sources).toEqual([
      { type: 'image/avif', srcset: srcset('avif'), sizes: '(max-width: 695px) 696px, 100vw' },
      { type: 'image/webp', srcset: srcset('webp'), sizes: '(max-width: 695px) 696px, 100vw' },
    ])
    const img = picture.querySelector('img') as HTMLImageElement
    // The photo's own shape, which test/unit/image-budget.test.ts reads from LCA_Slide_1.jpg's header.
    expect([img.getAttribute('width'), img.getAttribute('height')]).toEqual(['2048', '1237'])
    expect(img.getAttribute('fetchpriority')).toBe('high')
    expect(img.getAttribute('loading')).toBe('eager')
    expect(img.getAttribute('alt')).toBe('')
    // Its own src, which only a browser that can show neither AVIF nor WebP takes, is slide 1's JPEG.
    expect(img.getAttribute('src')).toBe(SLIDE_1)
    expect(img.hasAttribute('srcset')).toBe(false)
    expect(img.getAttribute('class')).toBe('absolute inset-0 h-full w-full object-cover')
    expect(img.getAttribute('style')).toBe(SHADE)
  })

  it('keeps the tint, the gradient and the label over the picture, and the new look\'s words, buttons and figures over them', async () => {
    const { hero } = await drawHome(true)
    const still = [...hero().children]
    expect(still.map((el) => el.tagName.toLowerCase())).toEqual(['picture', 'div', 'div', 'div', 'div'])
    expect(still[1].className).toBe('absolute inset-0 bg-brand-navy/55 mix-blend-multiply')
    expect(still[2].className).toBe('absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-black/10')
    expect(still[3].className).toBe('absolute right-4 top-4 rounded-full bg-black/30 px-3 py-1 text-xs text-white/70 backdrop-blur-sm')
    expect(still[3].textContent).toBe('Louisiana Chess Community')
    // Decision 119 leaves out the since 1915 pill, which the footer says, takes the hero's second button to the clubs,
    // since the header and the footer carry Join LCA, makes the third figure the regions, and gives both buttons the one action height.
    expect(screen.getByRole('heading', { level: 1, name: 'Play. Compete. Connect.' })).toBeTruthy()
    expect(still[4].querySelector('p')!.textContent).toBe('Tournaments, scholastic programs, and clubs across the Pelican State.')
    expect(still[4].textContent).not.toContain('since 1915')
    expect(screen.getByRole('link', { name: 'Find a tournament' }).getAttribute('href')).toBe('/tournaments')
    expect(screen.getByRole('link', { name: 'Find a club' }).getAttribute('href')).toBe('/clubs')
    expect(within(still[4] as HTMLElement).queryByRole('link', { name: 'Join LCA' })).toBeNull()
    for (const name of ['Find a tournament', 'Find a club']) expect(screen.getByRole('link', { name }).className.split(' ')).toContain('h-11')
    expect(hero().textContent).toContain('300+')
    expect(still[4].textContent).toContain('regions')
    expect(still[4].textContent).not.toContain('years of history')
  })
})

describe('the homepage hero with newLook off: the same still picture, today\'s words and buttons', () => {
  it('starts no timer, draws no slide control and keeps the one picture, so after 60 seconds the hero is the same to the attribute', async () => {
    const interval = vi.spyOn(globalThis, 'setInterval')
    const timeout = vi.spyOn(globalThis, 'setTimeout')
    const { hero } = await drawHome(false)
    expect(interval).not.toHaveBeenCalled()
    expect(timeout).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
    expect(screen.queryByRole('button', { name: /slide/i })).toBeNull()
    expect(hero().querySelectorAll('button')).toHaveLength(0)
    expect(hero().querySelectorAll('picture')).toHaveLength(1)
    const before = hero().outerHTML
    await wait(60_000)
    expect(hero().outerHTML).toBe(before)
  })

  it('says today\'s words: the since 1915 pill, Join LCA for the second button and years of history for the third figure', async () => {
    const { hero } = await drawHome(false)
    expect(hero().textContent).toContain('Louisiana\'s chess community since 1915')
    expect(screen.getByRole('heading', { level: 1, name: 'Play. Compete. Connect.' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Find a tournament' }).getAttribute('href')).toBe('/tournaments')
    expect(screen.getByRole('link', { name: 'Join LCA' }).getAttribute('href')).toBe('/membership')
    expect(screen.queryByRole('link', { name: 'Find a club' })).toBeNull()
    expect(hero().textContent).toContain('years of history')
    expect(hero().textContent).not.toContain('regions')
    for (const name of ['Find a tournament', 'Join LCA']) expect(screen.getByRole('link', { name }).className.split(' ')).not.toContain('h-11')
  })
})
