// @vitest-environment jsdom
//
// The one face of a person on the Board page (src/areas/governance/components/OfficerPhoto.tsx):
// initials in a box of the size the caller gives, with the photo over them.
// With no photo, while one loads, and when one cannot be loaded, the initials
// show (no blank grey square), and the box is the same size in each case, so
// the page does not move while photos arrive.
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const { OfficerPhoto, OfficerPortrait } = await import('@/areas/governance/components/OfficerPhoto')

afterEach(cleanup)

describe('OfficerPhoto', () => {
  it('leaves a chess title or a form of address before the name out of the initials', () => {
    const drawn = (name: string) => {
      const { container, unmount } = render(<OfficerPhoto name={name} size={56} />)
      const text = (container.firstElementChild as HTMLElement).textContent
      unmount()
      return text
    }
    expect(drawn('FM Player One')).toBe('PO')
    expect(drawn('Dr. Player One')).toBe('PO')
    expect(drawn('WGM Dr Player One')).toBe('PO')
    expect(drawn('Player One')).toBe('PO')
    // A first name that only looks like such a word is still read when nothing follows it, and a later one is a name.
    expect(drawn('Im')).toBe('I')
    expect(drawn('Player Im')).toBe('PI')
    expect(drawn('  ')).toBe('?')
  })

  it('draws the initials in a box of the given size when there is no photo', () => {
    const { container } = render(<OfficerPhoto name="Player One" size={56} />)
    const box = container.firstElementChild as HTMLElement
    expect(box.textContent).toBe('PO')
    expect(box.style.width).toBe('56px')
    expect(box.style.height).toBe('56px')
    expect(container.querySelector('img')).toBeNull()
  })

  it('keeps the same box, with the initials under the photo, while the photo loads', () => {
    const { container } = render(<OfficerPhoto name="Player One" size={56} photoUrl="/p.jpg" />)
    const box = container.firstElementChild as HTMLElement
    expect(box.style.width).toBe('56px')
    expect(box.textContent).toBe('PO')
    expect(container.querySelector('img')!.getAttribute('alt')).toBe('Player One')
    expect(box.className).toContain('bg-brand-navy')
  })

  it('falls back to the initials, in the same box, when the photo cannot be loaded', async () => {
    const { container } = render(<OfficerPhoto name="Player One" size={44} photoUrl="/gone.jpg" />)
    await act(async () => { fireEvent.error(container.querySelector('img')!) })
    expect(container.querySelector('img')).toBeNull()
    expect((container.firstElementChild as HTMLElement).style.width).toBe('44px')
    expect(container.textContent).toBe('PO')
  })
})

describe('OfficerPortrait', () => {
  it('has the caller\'s box and the initials with no photo, with a photo loading and with one that fails', async () => {
    const box = 'aspect-square w-48 max-w-full rounded-full'
    const none = render(<OfficerPortrait name="Player One" className={box} />)
    expect(none.container.firstElementChild!.className).toContain('w-48')
    expect(none.container.textContent).toBe('PO')
    cleanup()
    const loading = render(<OfficerPortrait name="Player One" photoUrl="/p.jpg" className={box} />)
    expect(loading.container.firstElementChild!.className).toContain('w-48')
    expect(loading.container.textContent).toBe('PO')
    expect(loading.container.querySelector('img')!.className).not.toMatch(/bg-ink/)
    await act(async () => { fireEvent.error(loading.container.querySelector('img')!) })
    expect(loading.container.querySelector('img')).toBeNull()
    expect(loading.container.firstElementChild!.className).toContain('w-48')
  })

  it('names no one twice: the initials are hidden from a screen reader and the picture has no alt', () => {
    const { container } = render(<OfficerPortrait name="Player One" photoUrl="/p.jpg" className="size-20" />)
    expect(container.querySelector('[aria-hidden="true"]')!.textContent).toBe('PO')
    expect(container.querySelector('img')!.getAttribute('alt')).toBe('')
  })
})
