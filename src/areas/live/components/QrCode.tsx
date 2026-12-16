// src/areas/live/components/QrCode.tsx
//
// A QR code drawn in the browser, as one SVG path in black on white with the
// four-module quiet zone scanners need, so it prints and scans in black and
// white. With `centerMark` the LCA rook sits in a white square at its centre
// and the code is made at the highest error correction (H), which still
// scans with the middle covered; without it the code is made at M and the
// centre is plain.
import { LcaMark } from '@/components/LcaMark'
import { cn } from '@/lib/utils'

import { QUIET, qrMatrix, qrPath } from './qrMatrix'

export interface QrCodeProps {
  /** What the code opens. */
  value: string
  /** Its words for a screen reader. */
  label: string
  /** Pixel width and height. */
  size?: number
  /** The rook mark at the centre, for an LCA event's sheets; plain without it. */
  centerMark?: boolean
  className?: string
}

export function QrCode({ value, label, size = 160, centerMark = false, className }: QrCodeProps) {
  const matrix = qrMatrix(value, centerMark ? 'H' : 'M')
  const box = matrix.size + QUIET * 2
  const hole = Math.round(matrix.size * 0.2)
  return (
    <div className={cn('relative inline-block text-black', className)} style={{ width: size, height: size, backgroundColor: 'white' }} data-qr-center={centerMark ? 'mark' : 'plain'}>
      <svg role="img" aria-label={label} viewBox={`0 0 ${box} ${box}`} width={size} height={size} shapeRendering="crispEdges">
        <rect width={box} height={box} fill="#ffffff" />
        <path d={qrPath(matrix)} fill="#000000" />
      </svg>
      {centerMark && (
        <span className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center" style={{ width: (hole / box) * size, height: (hole / box) * size, backgroundColor: 'white' }}>
          <LcaMark title="" className="size-[80%]" />
        </span>
      )}
    </div>
  )
}
