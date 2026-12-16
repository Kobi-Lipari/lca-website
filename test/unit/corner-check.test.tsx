// @vitest-environment jsdom
//
// The corner check (src/areas/scanner/components/CornerCheck.tsx, WS15 part
// 1): the photo with four corner handles and "Is the whole grid in the
// frame?", with Retake and Use this photo. Each corner moves by dragging, by
// the arrow keys, and by tapping the corner and then the spot (WCAG 2.5.7),
// and what moved is said in words. Then the geometry behind it
// (src/areas/scanner/capture.ts): the arrow keys' steps kept on the photo,
// the projective map the photo is straightened with, the check that four
// corners make a sheet, the photo as taken whenever straightening cannot be
// done, and the blurry and dark readings of a grey photo.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CornerCheck } from '@/areas/scanner/components/CornerCheck'
import {
  BLURRY_BELOW,
  DARK_BELOW,
  FULL_FRAME,
  checkPhoto,
  homography,
  isFullFrame,
  judgePhoto,
  makesASheet,
  moveCorner,
  nudge,
  pointIn,
  project,
  straighten,
  straightSize,
  type Corners,
} from '@/areas/scanner/capture'

afterEach(cleanup)

/** The photo's box on the screen: 200 by 100 pixels at the top left. */
const BOX = { left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON: () => ({}) }

beforeEach(() => {
  // jsdom lays nothing out: the photo is given its box, and pointer capture is a no-op.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return this.dataset.slot === 'corner-photo' ? (BOX as DOMRect) : ({ ...BOX, width: 0, height: 0 } as DOMRect)
  })
  if (!HTMLElement.prototype.setPointerCapture) HTMLElement.prototype.setPointerCapture = () => {}
})
afterEach(() => vi.restoreAllMocks())

function open() {
  const onUse = vi.fn<(corners: Corners) => void>()
  const onRetake = vi.fn()
  render(<CornerCheck url="blob:fixture/sheet" onUse={onUse} onRetake={onRetake} covers={false} />)
  const corner = (name: string) => screen.getByRole('button', { name: `${name} corner` })
  const use = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Use this photo' }))
    return onUse.mock.calls[onUse.mock.calls.length - 1]![0]
  }
  return { onUse, onRetake, corner, use }
}

describe('the corner check', () => {
  it('asks whether the whole grid is in the frame, with four named corners, Retake and Use this photo, and the focus on its heading', () => {
    const { corner, onRetake, use } = open()
    const heading = screen.getByRole('heading', { name: 'Is the whole grid in the frame?' })
    expect(document.activeElement).toBe(heading)
    for (const name of ['Top left', 'Top right', 'Bottom right', 'Bottom left']) expect(corner(name).getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByText(/drag a corner, use the arrow keys, or tap a corner and then tap the spot/)).toBeTruthy()
    // Untouched, the corners are the photo's own, so it goes as taken.
    expect(use()).toEqual(FULL_FRAME)
    fireEvent.click(screen.getByRole('button', { name: 'Retake' }))
    expect(onRetake).toHaveBeenCalledTimes(1)
  })

  it('moves a corner by dragging it, and the click that ends the drag does not choose it', () => {
    const { corner, use } = open()
    const handle = corner('Top left')
    fireEvent.pointerDown(handle, { pointerId: 1, clientX: 0, clientY: 0 })
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 30, clientY: 10 })
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 50, clientY: 20 })
    fireEvent.pointerUp(handle, { pointerId: 1, clientX: 50, clientY: 20 })
    fireEvent.click(handle)
    expect(handle.getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('status').textContent).toBe('Top left corner moved to 25 per cent across, 20 per cent down.')
    expect(use()[0]).toEqual({ x: 0.25, y: 0.2 })
  })

  it('moves a corner by the arrow keys, 1 per cent a press and 5 with Shift, kept on the photo', () => {
    const { corner, use } = open()
    const handle = corner('Top right')
    fireEvent.keyDown(handle, { key: 'ArrowLeft' })
    fireEvent.keyDown(handle, { key: 'ArrowLeft' })
    fireEvent.keyDown(handle, { key: 'ArrowDown', shiftKey: true })
    // Already at the top: up keeps it there.
    fireEvent.keyDown(handle, { key: 'ArrowUp', shiftKey: true })
    fireEvent.keyDown(handle, { key: 'ArrowUp', shiftKey: true })
    const [, topRight] = use()
    expect(topRight.x).toBeCloseTo(0.98)
    expect(topRight.y).toBe(0)
    fireEvent.keyDown(handle, { key: 'ArrowDown' })
    expect(screen.getByRole('status').textContent).toBe('Top right corner moved to 98 per cent across, 1 per cent down.')
    // Any other key leaves it alone.
    fireEvent.keyDown(handle, { key: 'Enter' })
    expect(use()[1].y).toBeCloseTo(0.01)
  })

  it('moves a corner by a tap on it and then a tap on the spot, with no drag at all', () => {
    const { corner, use } = open()
    const handle = corner('Bottom left')
    fireEvent.click(handle)
    expect(handle.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('status').textContent).toBe('Bottom left corner chosen. Tap the spot on the photo to move it there.')
    fireEvent.click(document.querySelector('[data-slot="corner-photo"]')!, { clientX: 20, clientY: 90 })
    expect(handle.getAttribute('aria-pressed')).toBe('false')
    expect(use()[3]).toEqual({ x: 0.1, y: 0.9 })
    // A tap on the photo with no corner chosen moves nothing.
    fireEvent.click(document.querySelector('[data-slot="corner-photo"]')!, { clientX: 100, clientY: 50 })
    expect(use()[3]).toEqual({ x: 0.1, y: 0.9 })
    // A second tap on a chosen corner lets it go.
    fireEvent.click(corner('Top left'))
    fireEvent.click(corner('Top left'))
    expect(corner('Top left').getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('status').textContent).toBe('Top left corner let go.')
  })

  it('says it is straightening, with both buttons held, while the photo is worked on', () => {
    render(<CornerCheck url="blob:fixture/sheet" onUse={() => {}} onRetake={() => {}} busy="Straightening the photo…" covers={false} />)
    expect(screen.getByRole('status').textContent).toBe('Straightening the photo…')
    expect((screen.getByRole('button', { name: 'Use this photo' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Retake' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('covers the whole phone screen, the tab bar included, and sits in the page from 768 pixels up', () => {
    render(<CornerCheck url="blob:fixture/sheet" onUse={() => {}} onRetake={() => {}} />)
    const layer = document.querySelector('[data-slot="corner-check"]')!
    expect(layer.className).toContain('fixed inset-0 z-50')
    expect(layer.className).toContain('md:static')
  })

  it('names a photo the browser cannot open', () => {
    const onNotAPhoto = vi.fn()
    render(<CornerCheck url="blob:fixture/not-a-photo" onUse={() => {}} onRetake={() => {}} onNotAPhoto={onNotAPhoto} covers={false} />)
    fireEvent.error(screen.getByRole('img'))
    expect(onNotAPhoto).toHaveBeenCalledTimes(1)
  })
})

describe('the geometry', () => {
  it('keeps a moved corner and a pointer on the photo', () => {
    expect(nudge({ x: 0, y: 0.5 }, 'ArrowLeft')).toEqual({ x: 0, y: 0.5 })
    expect(nudge({ x: 0.5, y: 0.5 }, 'ArrowRight', true)).toEqual({ x: 0.55, y: 0.5 })
    expect(nudge({ x: 0.5, y: 0.5 }, 'a')).toBeNull()
    expect(pointIn({ left: 10, top: 10, width: 100, height: 50 }, 300, -20)).toEqual({ x: 1, y: 0 })
    expect(pointIn({ left: 0, top: 0, width: 0, height: 0 }, 5, 5)).toEqual({ x: 0, y: 0 })
    expect(moveCorner(FULL_FRAME, 2, { x: 2, y: -1 })[2]).toEqual({ x: 1, y: 0 })
  })

  it('maps each corner of the flat sheet onto its corner on the photo, and a point between them in between', () => {
    const sheet = [{ x: 0, y: 0 }, { x: 99, y: 0 }, { x: 99, y: 139 }, { x: 0, y: 139 }]
    const photo = [{ x: 12, y: 8 }, { x: 180, y: 20 }, { x: 170, y: 250 }, { x: 5, y: 230 }]
    const h = homography(sheet, photo)!
    expect(h).toHaveLength(9)
    sheet.forEach((p, i) => {
      const q = project(h, p.x, p.y)
      expect(q.x).toBeCloseTo(photo[i].x, 6)
      expect(q.y).toBeCloseTo(photo[i].y, 6)
    })
    // Three points in a line fix no map.
    expect(homography([{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }, { x: 3, y: 3 }], photo)).toBeNull()
    expect(straightSize(photo)).toEqual({ width: 168, height: 230 })
    expect(straightSize([{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }])).toEqual({ width: 1568, height: 1176 })
  })

  it('takes four corners in order as a sheet, and not a crossed or flattened shape', () => {
    expect(makesASheet(FULL_FRAME)).toBe(true)
    expect(makesASheet([{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.05 }, { x: 0.95, y: 0.9 }, { x: 0.05, y: 0.95 }])).toBe(true)
    // Two corners swapped: the outline crosses itself.
    expect(makesASheet([{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 0 }, { x: 0, y: 1 }])).toBe(false)
    // Three corners in a line.
    expect(makesASheet([{ x: 0, y: 0 }, { x: 0.5, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }])).toBe(false)
    expect(isFullFrame(FULL_FRAME)).toBe(true)
    expect(isFullFrame(moveCorner(FULL_FRAME, 0, { x: 0.1, y: 0 }))).toBe(false)
  })

  it('sends the photo as taken when its corners are its own, do not make a sheet, or the browser cannot straighten it', async () => {
    const photo = new Blob(['fixture image bytes'], { type: 'image/jpeg' })
    expect(await straighten(photo, FULL_FRAME)).toBe(photo)
    expect(await straighten(photo, [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 0 }, { x: 0, y: 1 }])).toBe(photo)
    // jsdom has no createImageBitmap: the fallback, never an error.
    const inset: Corners = [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.1 }, { x: 0.9, y: 0.9 }, { x: 0.1, y: 0.9 }]
    expect(await straighten(photo, inset)).toBe(photo)
    // And the photo check, which cannot read it either, never stops it.
    expect(await checkPhoto(photo)).toBe('ok')
  })

  it('reads a dark photo as dark, a flat one as blurry, and one with sharp edges in good light as fine', () => {
    const w = 40
    const h = 40
    const grey = (f: (x: number, y: number) => number) => Uint8ClampedArray.from({ length: w * h }, (_, i) => f(i % w, Math.floor(i / w)))
    const dark = judgePhoto(grey((x) => (x % 2 ? 30 : 10)), w, h)
    expect(dark.brightness).toBeLessThan(DARK_BELOW)
    expect(dark.verdict).toBe('dark')
    const flat = judgePhoto(grey((x) => 150 + x / 10), w, h)
    expect(flat.sharpness).toBeLessThan(BLURRY_BELOW)
    expect(flat.verdict).toBe('blurry')
    // Pen lines on paper: every fourth column dark.
    const lines = judgePhoto(grey((x) => (x % 4 === 0 ? 40 : 230)), w, h)
    expect(lines.verdict).toBe('ok')
  })
})
