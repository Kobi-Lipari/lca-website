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
import { getChampions } from '@/areas/events/api'
import { getClubs } from '@/areas/clubs/api'
import { navEntry } from '@/lib/nav'
import { cn } from '@/lib/utils'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { ClubPicker, NextEventChip, type TrustVariant } from '@/components/home/TrustSide'
import { LINE_ON_PHOTO, hairline } from '@/components/home/topStyle'
import {
  TABLET_FROM, itemsAtWidth, separatorPx, stateChampionCount, type TrustFigures, type TrustItem,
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

function ItemBody({ item, phone, lighter }: { item: TrustItem; phone: boolean; lighter: boolean }) {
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
      <b className={cn('text-sm font-bold tabular-nums text-white', !lighter && 'min-[601px]:text-lg')}>{item.figure}</b>
      <span className={cn(item.link && LINKED_WORDS)}>{words}</span>
    </span>
  )
}

const ITEM_BOX = 'inline-flex min-h-11 items-center leading-6'
const LINK_RING = 'rounded-sm focus-visible:outline-offset-[-2px]'

/** The widths the wide layouts apply to: from here up. Under it, and on a phone, the line is as it always was. */
export const TRUST_VARIANT_FROM = 1024

export function TrustLine({ figures, width, lighter = false, variant, event }: { figures: TrustFigures; width?: number; lighter?: boolean; variant?: TrustVariant; event?: UnifiedTournament | null }) {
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
  const items = itemsAtWidth(figures, w, dropped, lighter)
  // The wide layouts (heroLook, being compared): from 1024 pixels only; the split one needs an event to show.
  const wide = variant !== undefined && w >= TRUST_VARIANT_FROM && (variant !== 'split' || !!event)
  const centered = wide && variant === 'centered'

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
          className={cn('m-0 flex list-none flex-nowrap items-center overflow-hidden whitespace-nowrap p-0', centered && 'justify-center', lighter ? 'text-sm' : 'text-[13px] min-[601px]:text-sm')}
          style={{ color: LINE_ON_PHOTO }}
        >
          {items.map((item, i) => {
            // The lighter line is plain words: the header and the bands below already link to each of its pages.
            const entry = item.link && !lighter ? navEntry(item.link) : null
            const href = entry?.href ?? null
            const asRight = item.right && !centered
            const body = <ItemBody item={item} phone={phone} lighter={lighter} />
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
      style={{ borderTop: hairline(0.14), background: 'rgba(13,19,34,0.62)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
    >
      <div ref={outerRef} className="mx-auto w-full max-w-[1200px] px-3 min-[601px]:px-7 min-[901px]:px-10">
        {wide && !centered && (
          <div className="flex items-center gap-8">
            <div className="min-w-0 flex-[0_0_52%]">{list}</div>
            <div className="min-w-0 flex-1">{variant === 'split' && event ? <NextEventChip event={event} /> : <ClubPicker />}</div>
          </div>
        )}
        {centered && <div className="mx-auto w-full max-w-[960px]">{list}</div>}
        {!wide && list}
      </div>
    </div>
  )
}

/** The trust line with its figures read live: the champions list and the club list. */
export function LiveTrustLine({ lighter = false, variant, event }: { lighter?: boolean; variant?: TrustVariant; event?: UnifiedTournament | null }) {
  const [figures, setFigures] = useState<TrustFigures>({ champions: null, clubs: null })
  useEffect(() => {
    let live = true
    getChampions().then((d) => live && setFigures((f) => ({ ...f, champions: stateChampionCount(d.champions) }))).catch(() => undefined)
    getClubs().then((c) => live && setFigures((f) => ({ ...f, clubs: c.length }))).catch(() => undefined)
    return () => { live = false }
  }, [])
  return <TrustLine figures={figures} lighter={lighter} variant={variant} event={event} />
}
