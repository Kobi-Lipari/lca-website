// src/areas/governance/components/PressNotices.tsx
//
// "In the press": what newspapers and magazines of the day printed about
// organized chess in Louisiana, oldest first. Each sentence says only what its
// source says, and links to the page of the scan that says it.
import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { FOUNDING_CLIPPING_ID, FOUNDING_NOTICE_HREF } from '@/lib/foundingNotice'
import { focusFromScript } from '@/lib/routeFocus'

interface PressNotice {
  says: string
  source: string
  href: string
  /** What the link is, for its accessible name, where the source and date do not say enough. */
  what?: string
}

const scan = (item: string, leaf: number) => `https://archive.org/details/${item}/page/n${leaf}/mode/1up`

const NOTICES: readonly PressNotice[] = [
  { says: 'A Louisiana State Chess Association was organized in New Orleans on December 18, 1909', source: 'Chicago Sunday Tribune, January 2, 1910', href: FOUNDING_NOTICE_HREF, what: 'the 1909 newspaper notice' },
  { says: 'The Louisiana state championship of 1915 was won with a clean score of 16 points', source: 'British Chess Magazine, 1915', href: scan('the-british-chess-magazine-volume-35-1915', 388) },
  { says: 'The 1916 state championship was held at Lafayette on August 14 and 15', source: 'British Chess Magazine, 1916', href: scan('the-british-chess-magazine-volume-36-1916', 376) },
  { says: 'The annual meeting of the Louisiana State Chess Association was set to start in New Orleans on August 20, 1917, and to run three days', source: 'New York Times, August 19, 1917', href: scan('sim_new-york-times_1917-08-19_66_21757_0', 13) },
  { says: 'The 1917 state championship was held in New Orleans', source: 'British Chess Magazine, 1917', href: scan('the-british-chess-magazine-volume-37-1917', 445) },
  { says: 'The Louisiana State Chess Federation was formally organized on July 6, 1947', source: 'Chess Life, August 20, 1947', href: scan('ChessLife1947', 60) },
]

/**
 * Brings the clipping into view, and gives it the focus, when the address names
 * it. The history above it arrives after the page does, so it is put back in
 * view whenever the words above change height, until the visitor scrolls,
 * presses or types.
 */
function useArrivalAtClipping() {
  const clipping = useRef<HTMLElement>(null)
  const { hash, key } = useLocation()
  useEffect(() => {
    const figure = clipping.current
    if (!figure || hash !== `#${FOUNDING_CLIPPING_ID}`) return
    const show = () => figure.scrollIntoView?.({ block: 'start', behavior: 'instant' })
    show()
    focusFromScript(figure)
    const words = figure.closest('section')?.parentElement
    if (!words || typeof ResizeObserver !== 'function') return
    const observer = new ResizeObserver(show)
    observer.observe(words)
    const moves = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const
    const stop = () => {
      observer.disconnect()
      for (const move of moves) window.removeEventListener(move, stop)
    }
    for (const move of moves) window.addEventListener(move, stop, { passive: true })
    return stop
  }, [hash, key])
  return clipping
}

export function PressNotices() {
  const clipping = useArrivalAtClipping()
  return (
    <section aria-labelledby="press-title" data-slot="about-press" className="mt-6 border-t border-hairline pt-5">
      <h3 id="press-title" className="mb-3 text-xs font-bold uppercase tracking-widest text-ink">In the press</h3>
      <figure ref={clipping} id={FOUNDING_CLIPPING_ID} className="mb-5 max-w-xl scroll-mt-24">
        <img
          src="/press/founding-notice-1910.webp"
          width={900}
          height={282}
          alt="Newspaper clipping, Chess Notes: The Louisiana State Chess association was organized Dec. 18 at New Orleans. Judge L. C. Labatt and H. M. McGuire were elected president and secretary respectively."
          className="h-auto w-full rounded border border-hairline"
        />
        <figcaption className="mt-2 text-sm">
          Chicago Sunday Tribune, January 2, 1910.{' '}
          <a href={FOUNDING_NOTICE_HREF} target="_blank" rel="noopener noreferrer" aria-label="See the full newspaper page (opens in a new tab)" className="underline underline-offset-4">See the full page</a>
        </figcaption>
      </figure>
      <ul className="space-y-3">
        {NOTICES.map((n) => (
          <li key={n.href}>
            {n.says} (<a href={n.href} target="_blank" rel="noopener noreferrer" aria-label={`${n.source}, ${n.what ? `${n.what} ` : ''}(opens in a new tab)`} className="underline underline-offset-4">{n.source}</a>).
          </li>
        ))}
      </ul>
    </section>
  )
}
