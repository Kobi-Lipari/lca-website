// src/areas/scanner/components/KitBoard.tsx
//
// A board diagram for the printed notation kit (WS15 part 8): the position
// drawn in the cburnett piece images, never in letters, with the files a to
// h and the ranks 1 to 8 along its edges and any marked squares outlined.
// The squares are shaded in ink, which prints even where the printer leaves
// out background colours. The diagram is one image for a screen reader,
// named by its words, which list where every piece stands.

import { FILES, KIT_PIECE_IMAGES, pieceWords, placement } from './kitPieces'
import { cn } from '@/lib/utils'

export interface KitBoardProps {
  /** The position: a FEN, of which only the placement is read. */
  fen: string
  /** What the diagram shows, the first words a screen reader hears. */
  caption: string
  /** Squares to outline, such as ['e4']. */
  marked?: string[]
  /** The board's width; it keeps its square shape. */
  className?: string
}

export function KitBoard({ fen, caption, marked = [], className }: KitBoardProps) {
  const pieces = placement(fen)
  const listed = [...pieces.entries()].map(([square, code]) => `${pieceWords(code)} on ${square}`)
  const words = `${caption}. ${listed.length ? listed.join(', ') : 'An empty board'}.`
  return (
    <div data-slot="kit-board" role="img" aria-label={words} className={cn('w-48 shrink-0', className)}>
      <div aria-hidden="true" className="grid grid-cols-[0.9rem_repeat(8,1fr)] text-[9px] leading-none">
        {[8, 7, 6, 5, 4, 3, 2, 1].map((rank) => (
          <div key={rank} className="contents">
            <span className="flex items-center justify-center">{rank}</span>
            {FILES.map((file, f) => {
              const square = `${file}${rank}`
              const code = pieces.get(square)
              const dark = (f + rank) % 2 === 1
              return (
                <span
                  key={square}
                  data-square={square}
                  className={cn(
                    'relative aspect-square border-current [-webkit-print-color-adjust:exact] [print-color-adjust:exact]',
                    dark ? 'bg-current/25' : 'bg-transparent',
                    rank === 8 && 'border-t',
                    rank === 1 && 'border-b',
                    f === 0 && 'border-l',
                    f === 7 && 'border-r',
                  )}
                >
                  {marked.includes(square) && <span data-marked="" className="absolute inset-0 border-[3px] border-current" />}
                  {code && <img src={KIT_PIECE_IMAGES[code]} alt="" data-piece={code} className="relative size-full" />}
                </span>
              )
            })}
          </div>
        ))}
        <span />
        {FILES.map((file) => <span key={file} className="pt-0.5 text-center">{file}</span>)}
      </div>
    </div>
  )
}
