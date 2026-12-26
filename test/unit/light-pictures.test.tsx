// @vitest-environment jsdom
//
// Slow lines: phones get the small copy of a page header photo, no header photo jumps the queue, and a club shows
// its initials until its logo has arrived.
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { PageHeaderPhoto } from '@/components/PageHeaderPhoto'
import { ClubBadge } from '@/areas/clubs/components/ClubRowParts'
import { HEADER_PHOTOS, HEADER_PHOTO_PAGES } from '@/lib/pageHeaderPhotos'

afterEach(cleanup)

describe('page header photos', () => {
  it('give a phone the 640 pixel copy, and ask for no high priority', () => {
    const seen = new Set<number>()
    for (const page of HEADER_PHOTO_PAGES) {
      const { container, unmount } = render(<PageHeaderPhoto page={page} />)
      const source = container.querySelector('source')!
      expect(source.getAttribute('media')).toBe('(max-width: 640px)')
      expect(source.getAttribute('srcset')).toContain(`LCA_Slide_${HEADER_PHOTOS[page].slide}-640.webp`)
      expect(container.querySelector('img')!.getAttribute('fetchpriority')).toBeNull()
      seen.add(HEADER_PHOTOS[page].slide)
      unmount()
    }
    expect(seen.size).toBe(5)
  })
})

describe('a club badge', () => {
  it('shows the initials until the logo arrives', () => {
    const { container } = render(<ClubBadge name="Example Chess" logo="/api/clubs/x/logo" />)
    expect(container.textContent).toBe('EC')
    fireEvent.load(container.querySelector('img')!)
    expect(container.textContent).toBe('')
    expect(container.querySelector('img')).not.toBeNull()
  })
})
