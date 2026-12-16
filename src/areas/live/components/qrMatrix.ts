// src/areas/live/components/qrMatrix.ts
//
// The modules of a QR code and the one SVG path that draws them, apart from
// the component so the tests can read the matrix back with a decoder.
import qrcode from 'qrcode-generator'

export const QUIET = 4

export interface QrMatrix {
  size: number
  dark: (row: number, col: number) => boolean
}

export function qrMatrix(text: string, level: 'M' | 'H'): QrMatrix {
  const qr = qrcode(0, level)
  qr.addData(text)
  qr.make()
  return { size: qr.getModuleCount(), dark: (r, c) => qr.isDark(r, c) }
}

/** The path of every dark module, one unit square each. */
export function qrPath(matrix: QrMatrix): string {
  let d = ''
  for (let r = 0; r < matrix.size; r++) {
    let c = 0
    while (c < matrix.size) {
      if (!matrix.dark(r, c)) { c++; continue }
      const start = c
      while (c < matrix.size && matrix.dark(r, c)) c++
      d += `M${start + QUIET} ${r + QUIET}h${c - start}v1h${-(c - start)}z`
    }
  }
  return d
}

