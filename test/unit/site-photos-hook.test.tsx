// @vitest-environment jsdom
// What a page draws for a site photo (src/lib/sitePhotos.ts and src/components/SitePhotoImage.tsx): the photo the page's function
// named in the head at the first draw, one picked from GET /api/site-photos when there is no note (the first of the list, or a
// random one), the built-in picture (null) when the switch is off, when nothing is chosen, when the request fails and when the
// photo's file will not load, and the words an image carries: empty alt and hidden for a photo behind words.
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const held = vi.hoisted(() => ({ on: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: Object.defineProperty({ ...real.FEATURES }, 'sitePhotos', { get: () => held.on, enumerable: true }) }
})

import { SITE_PHOTO_NOTE_ID, photoCover, resetSitePhotos, sitePhotoFailed, useSitePhoto } from '@/lib/sitePhotos'
import { SitePhotoImage } from '@/components/SitePhotoImage'
import { photoSrcSet, SCRIM_DEFAULT } from '@domain/settings/sitePhotos'

const A = { id: 'a'.repeat(32), type: 'webp' as const, widths: [640, 1024, 1600] as Array<640 | 1024 | 1600>, width: 1600, height: 1200, alt: 'Players at tables', focusX: 30, focusY: 80, scrim: 0.7 }
const B = { ...A, id: 'b'.repeat(32), alt: 'Two boards' }

function answer(slot: unknown) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ slots: { homeTop: slot } }), { status: 200 })))
}
const putNote = (value: unknown) => {
  const el = document.createElement('script')
  el.type = 'application/json'
  el.id = SITE_PHOTO_NOTE_ID
  el.textContent = JSON.stringify(value)
  document.head.appendChild(el)
}

beforeEach(() => { held.on = true; resetSitePhotos() })
afterEach(() => { cleanup(); vi.unstubAllGlobals(); document.getElementById(SITE_PHOTO_NOTE_ID)?.remove() })

describe('which photo a place draws', () => {
  it('draws the one the page\'s function named, at the first draw, before any request is answered', () => {
    putNote({ homeTop: A })
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)))
    const { result } = renderHook(() => useSitePhoto('homeTop'))
    expect(result.current).toEqual(A)
  })

  it('keeps the named photo when the list answers with another', async () => {
    putNote({ homeTop: A })
    answer({ randomOrder: true, photos: [B] })
    const { result } = renderHook(() => useSitePhoto('homeTop'))
    await act(async () => { await Promise.resolve() })
    expect(result.current).toEqual(A)
  })

  it('takes the first photo of the list with no note, or a random one when the place says so', async () => {
    answer({ randomOrder: false, photos: [A, B] })
    const first = renderHook(() => useSitePhoto('homeTop'))
    expect(first.result.current).toBeNull()
    await waitFor(() => expect(first.result.current).toEqual(A))
    first.unmount()

    resetSitePhotos()
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    answer({ randomOrder: true, photos: [A, B] })
    const second = renderHook(() => useSitePhoto('homeTop'))
    await waitFor(() => expect(second.result.current).toEqual(B))
  })

  it.each([
    ['nothing is chosen', () => answer(null)],
    ['the request fails', () => vi.stubGlobal('fetch', vi.fn(async () => new Response('x', { status: 500 })))],
    ['the request cannot be made', () => vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))],
  ])('draws the built-in picture when %s', async (_what, set) => {
    set()
    const { result } = renderHook(() => useSitePhoto('homeTop'))
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    expect(result.current).toBeNull()
  })

  it('draws the built-in picture, and asks for nothing, while the switch is off', async () => {
    held.on = false
    putNote({ homeTop: A })
    const fetcher = vi.fn()
    vi.stubGlobal('fetch', fetcher)
    const { result } = renderHook(() => useSitePhoto('homeTop'))
    expect(result.current).toBeNull()
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('goes back to the built-in picture when the photo\'s file will not load', async () => {
    putNote({ homeTop: A })
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)))
    const { result } = renderHook(() => useSitePhoto('homeTop'))
    expect(result.current).toEqual(A)
    act(() => sitePhotoFailed(A.id))
    expect(result.current).toBeNull()
  })

  it('ignores a note that is not JSON', () => {
    const el = document.createElement('script')
    el.type = 'application/json'
    el.id = SITE_PHOTO_NOTE_ID
    el.textContent = '{not json'
    document.head.appendChild(el)
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)))
    expect(renderHook(() => useSitePhoto('homeTop')).result.current).toBeNull()
  })
})

describe('the picture', () => {
  it('draws its sizes, its shape and its focus point, with the description as alt where it carries content', () => {
    render(<SitePhotoImage photo={A} sizes="100vw" />)
    const img = screen.getByRole('img', { name: 'Players at tables' })
    expect(img.getAttribute('srcset')).toBe(photoSrcSet(A))
    expect(img.getAttribute('src')).toBe(`/api/site-photos/${A.id}-1600.webp`)
    expect(img.getAttribute('width')).toBe('1600')
    expect(img.getAttribute('height')).toBe('1200')
    expect(img.style.objectPosition).toBe('30% 80%')
    expect(img.getAttribute('loading')).toBe('lazy')
  })
  it('is hidden from a screen reader, with empty alt, behind words; and is fetched ahead when it is the first picture', () => {
    const { container } = render(<SitePhotoImage photo={A} sizes="100vw" decorative priority />)
    const img = container.querySelector('img')!
    expect(img.getAttribute('alt')).toBe('')
    expect(img.getAttribute('aria-hidden')).toBe('true')
    expect(img.getAttribute('loading')).toBe('eager')
    expect(img.getAttribute('fetchpriority')).toBe('high')
  })
  it('tells the page when its file fails to load', () => {
    putNote({ homeTop: A })
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)))
    const { result } = renderHook(() => useSitePhoto('homeTop'))
    const { container } = render(<SitePhotoImage photo={A} sizes="100vw" decorative />)
    act(() => { fireEvent.error(container.querySelector('img')!) })
    expect(result.current).toBeNull()
  })
  it('gives the cover as a navy at the measured strength, and the safe strength for a bad one', () => {
    expect(photoCover(0.7)).toBe('rgba(13,19,34,0.7)')
    expect(photoCover(undefined)).toBe(`rgba(13,19,34,${SCRIM_DEFAULT})`)
    expect(photoCover(0.1)).toBe(`rgba(13,19,34,${SCRIM_DEFAULT})`)
  })
})
