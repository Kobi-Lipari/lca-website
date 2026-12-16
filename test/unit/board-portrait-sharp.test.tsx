// @vitest-environment jsdom
//
// The Board page's large picture stays sharp (spot-check, Friday, December
// 11, 2026): the featured officer's photo is shown whole in a round frame, as it is stored square,
// and once loaded is never drawn wider than half the photo's own width in
// pixels, so a screen with two pixels to each of the page's never stretches
// it. The photos are stored at up to 720 pixels square, never enlarged from
// a smaller original (squareSide).
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const { OfficerPortrait } = await import('@/areas/governance/components/OfficerPhoto')
const { squareSide } = await import('@/lib/resizeImage')

afterEach(cleanup)

/** Draws the portrait and loads its picture as one of the given width. */
async function loaded(width: number, capToPhoto: boolean) {
  const { container } = render(<OfficerPortrait name="Player One" photoUrl="/api/officer-photos/member-1?v=1" capToPhoto={capToPhoto} className="aspect-square w-48 max-w-full" />)
  const img = container.querySelector('img')!
  Object.defineProperty(img, 'naturalWidth', { configurable: true, value: width })
  await act(async () => { fireEvent.load(img) })
  return img
}

describe('the featured officer\'s photo', () => {
  it('is drawn no wider than half its own pixels once it has loaded', async () => {
    expect((await loaded(480, true)).style.maxWidth).toBe('240px')
    cleanup()
    expect((await loaded(200, true)).style.maxWidth).toBe('100px')
  })

  it('leaves a photo shown small, such as a card\'s, as it was', async () => {
    const img = await loaded(480, false)
    expect(img.style.maxWidth).toBe('')
    expect(img.getAttribute('data-photo-width')).toBeNull()
  })

  it('is round and whole on the Board page, not a taller frame that would enlarge it', async () => {
    const { readFileSync } = await import('node:fs')
    const page = readFileSync('src/pages/BoardPage.tsx', 'utf8')
    expect(page).toContain("'aspect-square w-48 max-w-full rounded-full ring-2 ring-lca-gold/40'")
    expect(page).toContain('<OfficerPortrait eager capToPhoto ')
    expect(page).not.toContain('aspect-[4/5]')
  })
})

describe('the side a portrait is stored at', () => {
  it('is the photo\'s own square side up to 720, never more', () => {
    expect(squareSide(4000, 3000, 720)).toBe(720)
    expect(squareSide(600, 900, 720)).toBe(600)
    expect(squareSide(150, 150, 720)).toBe(150)
    expect(squareSide(0, 0, 720)).toBe(1)
  })
})
