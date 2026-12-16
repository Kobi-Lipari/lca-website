// @vitest-environment jsdom
//
// The QR code of the live pages (WS07) really scans: its modules are read
// back by a decoder, at M with a plain centre and at H with the rook mark's
// square blanked.
import { cleanup, render } from '@testing-library/react'
import jsQR from 'jsqr'
import { afterEach, describe, expect, it } from 'vitest'
import { QrCode } from '@/areas/live/components/QrCode'
import { qrMatrix } from '@/areas/live/components/qrMatrix'

afterEach(cleanup)

const URL_TEXT = 'https://louisianachess.org/tournaments/sample-open/pairings'

function decode(level: 'M' | 'H', blankCenter: boolean): string | null {
  const m = qrMatrix(URL_TEXT, level)
  const scale = 6
  const quiet = 4
  const side = (m.size + quiet * 2) * scale
  const data = new Uint8ClampedArray(side * side * 4).fill(255)
  const hole = Math.round(m.size * 0.2)
  const lo = Math.floor((m.size - hole) / 2)
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const r = Math.floor(y / scale) - quiet
      const c = Math.floor(x / scale) - quiet
      let dark = r >= 0 && c >= 0 && r < m.size && c < m.size && m.dark(r, c)
      if (blankCenter && r >= lo && r < lo + hole && c >= lo && c < lo + hole) dark = false
      if (dark) { const i = (y * side + x) * 4; data[i] = data[i + 1] = data[i + 2] = 0 }
    }
  }
  return jsQR(data, side, side)?.data ?? null
}

describe('QrCode', () => {
  it('scans at error level M with a plain centre', () => {
    expect(decode('M', false)).toBe(URL_TEXT)
  })

  it('still scans at level H with the centre covered by the rook mark', () => {
    expect(decode('H', true)).toBe(URL_TEXT)
  })

  it('draws the rook mark only when asked', () => {
    const plain = render(<QrCode value={URL_TEXT} label="Pairings on your phone" />)
    expect(plain.container.querySelector('[data-slot="lca-mark"]')).toBeNull()
    expect(plain.container.querySelector('[data-qr-center]')?.getAttribute('data-qr-center')).toBe('plain')
    cleanup()
    const marked = render(<QrCode value={URL_TEXT} label="Pairings on your phone" centerMark />)
    expect(marked.container.querySelector('[data-slot="lca-mark"]')).not.toBeNull()
  })
})
