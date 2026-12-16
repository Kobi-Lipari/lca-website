// src/areas/scanner/components/CheatSheet.tsx
//
// The kids' notation cheat sheet (WS15 part 8): one US Letter page, in
// Scan-C's words, that teaches how to write chess moves in five steps and
// ends at the scanner. Each piece's image stands beside its letter, and
// every diagram is drawn in the cburnett piece images (KitBoard), never in
// letters. Each piece of chess shorthand gets its plain words beside it.

import type { ReactNode } from 'react'
import { KitBoard } from './KitBoard'
import { KitPage } from './KitPage'
import { KIT_PIECE_IMAGES, OPERA_FINISH, PIECE_NAMES, type PieceLetter } from './kitPieces'
import { SCANNER_ADDRESS, SCANNER_RULES } from './kitSheets'

/** A white pawn on e4, the square step 1 names. */
const E4 = '8/8/8/8/4P3/8/8/8 w - - 0 1'

const LETTERS: PieceLetter[] = ['K', 'Q', 'R', 'B', 'N', 'P']

/** One step, with its number in a ring, or a question mark for the exercise. */
function Step({ id, badge, title, children }: { id: string; badge: string; title: string; children: ReactNode }) {
  return (
    <section className="break-inside-avoid border-t border-current pt-2" aria-labelledby={`cheat-${id}`}>
      <h3 id={`cheat-${id}`} className="flex items-baseline gap-2 text-[15px] font-bold">
        <span aria-hidden="true" className="inline-flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-current text-xs">{badge}</span>
        {title}
      </h3>
      <div className="mt-1.5 text-[12px] leading-snug">{children}</div>
    </section>
  )
}

/** A piece's image, decorative beside the words that name it. */
function Piece({ code }: { code: keyof typeof KIT_PIECE_IMAGES }) {
  return <img src={KIT_PIECE_IMAGES[code]} alt="" data-piece={code} className="size-7 shrink-0" />
}

const MARKS: { mark: string; words: string; example: string }[] = [
  { mark: 'x', words: 'takes', example: 'Bxc6 · exd5' },
  { mark: '+', words: 'check', example: 'Qh5+' },
  { mark: '#', words: 'checkmate', example: 'Rd8#' },
  { mark: 'O-O', words: "castles on the King's side", example: 'O-O' },
  { mark: 'O-O-O', words: "castles on the Queen's side", example: 'O-O-O' },
  { mark: '=Q', words: 'pawn becomes a Queen', example: 'e8=Q' },
]

export function CheatSheet() {
  return (
    <div data-slot="cheat-sheet">
      <KitPage label="Notation cheat sheet for kids">
        <div className="border-b-2 border-current pb-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide">LCA Scholastic · Notation cheat sheet</p>
          <h2 className="text-2xl font-bold">How to write chess moves</h2>
          <p className="text-sm">Every move gets a short name. Learn the code in five steps.</p>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Step id="step-1" badge="1" title="Every square has a name">
            <div className="flex flex-wrap items-start gap-3">
              <KitBoard fen={E4} caption="A board with the square e4 marked, a white pawn on it" marked={['e4']} className="w-36" />
              <p className="min-w-0 flex-1">
                <strong>Letter first</strong>, for the column (a to h). <strong>Then the number</strong>, for the row (1 to 8).
                The marked square is <strong>e4</strong>. White starts on rows 1 and 2.
              </p>
            </div>
          </Step>

          <Step id="step-2" badge="2" title="Pieces use capital letters">
            <ul className="grid grid-cols-2 gap-x-3 gap-y-1">
              {LETTERS.map((letter) => (
                <li key={letter} data-letter={letter} className="flex items-center gap-2">
                  <Piece code={`w${letter}`} />
                  <span className="w-9 font-mono text-base font-bold">{letter === 'P' ? 'none' : letter}</span>
                  <span>{PIECE_NAMES[letter]}</span>
                </li>
              ))}
            </ul>
            <p className="mt-1">The Knight is N, because K is taken by the King. A pawn move is just the square: e4.</p>
          </Step>

          <Step id="step-3" badge="3" title="Piece + square = the move">
            <ul className="space-y-1">
              {([['N', 'Nf3', 'Knight to f3'], ['P', 'e4', 'pawn to e4'], ['Q', 'Qh5', 'Queen to h5']] as const).map(([letter, move, words]) => (
                <li key={move} className="flex items-center gap-2">
                  <Piece code={`w${letter}`} />
                  <span className="w-12 font-mono text-base font-bold">{move}</span>
                  <span>{words}</span>
                </li>
              ))}
            </ul>
          </Step>

          <Step id="step-4" badge="4" title="Special marks">
            <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5">
              {MARKS.map((m) => (
                <div key={m.mark} className="contents">
                  <dt className="font-mono font-bold">{m.mark}</dt>
                  <dd>{m.words}{m.example !== m.mark && <span className="font-mono"> · {m.example}</span>}</dd>
                </div>
              ))}
            </dl>
          </Step>

          <Step id="step-5" badge="5" title="Read a famous finish">
            <div className="flex flex-wrap items-start gap-3">
              <KitBoard
                fen={OPERA_FINISH}
                caption="The Opera Game after 16. Qb8+ Nxb8, White to move: 17. Rd8# is checkmate"
                marked={['d8']}
                className="w-40"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <p>The Opera Game, Paris, 1858, won by New Orleans&apos; own chess champion:</p>
                <p className="font-mono font-bold">16. Qb8+ Nxb8 17. Rd8#</p>
                <p>Queen to b8, check! The knight has to take it. Rook to d8: checkmate. The marked square is where the rook lands.</p>
              </div>
            </div>
          </Step>

          <Step id="your-turn" badge="?" title="Your turn: write these moves">
            <ol className="space-y-2">
              {['Knight to c3', 'Pawn on d takes on e5', 'Bishop takes f7, check'].map((task) => (
                <li key={task} className="flex items-end gap-2">
                  <span className="shrink-0">{task}</span>
                  <span aria-hidden="true" className="h-5 flex-1 border-b border-current" />
                </li>
              ))}
            </ol>
            <p className="mt-2 text-[10px]">Answers: Nc3 · dxe5 · Bxf7+</p>
          </Step>
        </div>

        <div className="mt-4 border-2 border-current p-3 text-[12px]">
          <p className="font-bold">Played a game?</p>
          <p>
            Write it on an LCA scoresheet, then scan it at <strong>{SCANNER_ADDRESS}</strong> and open it in lichess,
            the free chess website, to play it through.
          </p>
          <p className="mt-1 text-[10px]">{SCANNER_RULES}</p>
        </div>
      </KitPage>
    </div>
  )
}
