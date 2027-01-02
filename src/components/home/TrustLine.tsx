// src/components/home/TrustLine.tsx
//
// The trust line (build spec 5.3): a see-through strip on the bottom edge of
// the homepage photo, always one line. Items appear in priority order as the
// window widens (trustFigures.ts holds the table), none of them wraps, and
// the row clips what does not fit. Real text can run longer than the design's,
// so after each draw the line is measured and, while it overflows, drops its
// lowest priority item instead of wrapping. The count of upcoming events is
// not here: it changes every week and has the status line above the headline.
//
// Every link comes from src/lib/nav.ts by id. The figures come from the live
// champions and club lists (LiveTrustLine); a figure that has not loaded, or
// failed to, is left out, never replaced by a made-up one.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { navEntry } from '@/lib/nav'
import { cn } from '@/lib/utils'
import { TrustRight } from '@/components/home/TrustRight'
import { useLiveFigures } from '@/components/home/useLiveFigures'
import { useTrustChoice, type TrustSideData } from '@/components/home/useTrustChoice'
import { LINE_ON_PHOTO, hairline } from '@/components/home/topStyle'
import {
  TABLET_FROM, itemsAtWidth, separatorPx, type TrustFigures, type TrustItem,
} from '@/components/home/trustFigures'

/** The window's width, kept up to date; the breakpoints are the window's, as the page's media queries are. */
function useWindowWidth(): number {
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 1200 : window.innerWidth))
  useEffect(() => {
    const read = () => setWidth(window.innerWidth)
    window.addEventListener('resize', read)
    read()
    return () => window.removeEventListener('resize', read)
  }, [])
  return width
}

/** A linked word is not underlined at rest; the line appears under the pointer and on keyboard focus (the link is the `group`). */
const LINKED_WORDS = 'decoration-[1.5px] underline-offset-4 decoration-white/80 group-hover:underline group-focus-visible:underline'

function ItemBody({ item, phone }: { item: TrustItem; phone: boolean }) {
  const words = phone && item.phoneWords ? item.phoneWords : item.words
  if (item.key === 'affiliate') {
    // The same treatment as the figures: the leading words in white, the rest in the line's light grey.
    const lead = 'US Chess'
    const rest = words.startsWith(lead) ? words.slice(lead.length) : words
    return (
      <span>
        <span aria-hidden="true">✓ </span>
        {words.startsWith(lead) && <b className="font-bold text-white">{lead}</b>}
        {rest}
      </span>
    )
  }
  if (!item.figure) return <span>{words}</span>
  return (
    <span className="inline-flex items-baseline gap-1 min-[601px]:gap-1.5">
      <b className="text-sm font-bold tabular-nums text-white min-[601px]:text-lg">{item.figure}</b>
      <span className={cn(item.link && LINKED_WORDS)}>{words}</span>
    </span>
  )
}

const ITEM_BOX = 'inline-flex min-h-11 items-center leading-6'
const LINK_RING = 'rounded-sm focus-visible:outline-offset-[-2px]'

/** The widths the wide layouts apply to: from here up. Under it, and on a phone, the line is as it always was. */
export const TRUST_VARIANT_FROM = 1024

export function TrustLine({ figures, width, side, cover }: { figures: TrustFigures; width?: number; side?: TrustSideData; cover?: number }) {
  const windowWidth = useWindowWidth()
  const w = width ?? windowWidth
  const phone = w < TABLET_FROM
  const sep = separatorPx(w)
  const outerRef = useRef<HTMLDivElement>(null)
  const rowRef = useRef<HTMLUListElement>(null)
  // How many items the fallback has dropped, for one width and one set of figures; a new width or new figures start again.
  const [tick, setTick] = useState(0)
  const key = `${w}|${figures.clubs}|${figures.champions}|${tick}`
  const [drop, setDrop] = useState({ key, count: 0 })
  const dropped = drop.key === key ? drop.count : 0
  const items = itemsAtWidth(figures, w, dropped)
  // heroLook, from 1024 pixels: the figures on the left, and on the right what the rule chooses (trustRule.ts). With nothing to say the line is as it always was.
  const half = useTrustChoice(w >= TRUST_VARIANT_FROM ? side : undefined)
  const wide = half !== null

  useLayoutEffect(() => {
    const row = rowRef.current
    if (!row || items.length <= 1) return
    if (row.scrollWidth > row.clientWidth + 1) setDrop({ key, count: dropped + 1 })
  }, [key, dropped, items.length])

  // The text can grow once the fonts are in, and the strip can change width without the window doing so.
  useEffect(() => {
    const again = () => setTick((n) => n + 1)
    void document.fonts?.ready.then(again)
    const outer = outerRef.current
    if (!outer || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(again)
    observer.observe(outer)
    return () => observer.disconnect()
  }, [])

  const list = (
        <ul
          ref={rowRef}
          aria-label="The LCA at a glance"
          className="m-0 flex list-none flex-nowrap items-center overflow-hidden whitespace-nowrap p-0 text-[13px] min-[601px]:text-sm"
          style={{ color: LINE_ON_PHOTO }}
        >
          {items.map((item, i) => {
            const entry = item.link ? navEntry(item.link) : null
            const href = entry?.href ?? null
            const asRight = item.right
            const body = <ItemBody item={item} phone={phone} />
            return (
              <li
                key={item.key}
                data-trust={item.key}
                className={cn('flex-none', asRight && 'ml-auto')}
                style={
                  asRight
                    ? { paddingLeft: sep }
                    : i === 0
                      ? undefined
                      : { borderLeft: hairline(0.22), paddingLeft: sep, marginLeft: sep }
                }
              >
                {href ? (
                  <Link to={href} className={cn(ITEM_BOX, LINK_RING, 'group')}>{body}</Link>
                ) : (
                  <span className={ITEM_BOX}>{body}</span>
                )}
              </li>
            )
          })}
        </ul>
  )

  return (
    <div
      data-slot="home-trust-line"
      data-ring-ground="navy"
      className="relative py-0.5 min-[601px]:py-1"
      style={{ borderTop: hairline(0.14), background: `rgba(13,19,34,${Math.max(0.62, cover ?? 0)})`, backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
    >
      <div ref={outerRef} className="mx-auto w-full max-w-[1200px] px-4 min-[601px]:px-7 min-[901px]:px-10">
        {wide && (
          <div className="flex items-center gap-8">
            <div className="min-w-0 flex-[0_0_52%]">{list}</div>
            <div className="flex min-w-0 flex-1 justify-end"><TrustRight half={half} /></div>
          </div>
        )}
        {!wide && list}
      </div>
    </div>
  )
}

/** The trust line with its figures read live. */
export function LiveTrustLine({ side, cover }: { side?: TrustSideData; cover?: number }) {
  return <TrustLine figures={useLiveFigures()} side={side} cover={cover} />
}
