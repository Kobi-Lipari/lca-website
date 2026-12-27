// src/areas/clubs/components/ClubDirectory.tsx
//
// The Clubs directory (WS09 step 33): /clubs in the new layout, drawn only
// while the new club pages are on (clubPagesOn) and the list's answer has
// the directory's shape (src/pages/ClubsIndexPage.tsx chooses). A chunk of
// its own, which today's Clubs page never fetches.
//   - The title strip: "Clubs", and the count of clubs and
//     of the regions with a club among them, both counted from the answer,
//     drawn as the site's navy page hero with the Home > Clubs trail.
//   - On first paint every club, A to Z, with no location read. The address
//     holds the page's choices as step 32 writes them (a ZIP code, the order
//     and the filters) and the page applies them (WS09 step 34): a link
//     someone shares opens the list as they saw it.
//   - The field and Near me (PlaceField), the two orders, A to Z and
//     Nearest, and the Filters panel (ClubFilters), WS09 step 34. A ZIP code
//     or a Louisiana town orders the list nearest first, with "about N mi",
//     the divider "Farther than 75 miles" and, after the last club with a
//     distance, "Distance not known" over the clubs with no point; a name
//     narrows the list; the filters narrow the list and the pins together.
//     No order removes a club. The address keeps only a ZIP code, never what
//     was typed and never the device's own point, and the page asks the
//     server nothing when a place is typed, found or cleared.
//   - One live region over the list, the caption, says each change once: an
//     order, a narrowing, a clearing, and the field's states in words. What
//     is typed is read when the typing pauses, or at once on Enter, so a new
//     count is said once, never on every key.
//   - The caption, then the cards, one link each (ClubCard).
//   - At wide widths the list is a drawer 460 pixels wide beside the map,
//     which is 780 pixels tall at most and stays in view as the list
//     scrolls. The list comes first in the reading and the tab order, with a
//     link before it that skips to the map. Below that width, see the phone
//     layout further down.
//   - The map's pins (LCAMap's mode "directory"): a card's pointer or focus
//     lifts its pin; a pin's press selects it and brings its card into view,
//     at once where the visitor asks for less motion. A place moves the map
//     to it and its nearest clubs.
//   - With no map (no maps key), the list stands alone with one line saying so.
//   - On a phone (WS09 step 35), below the 1024 pixels at which the list is a
//     drawer beside the map, and only with a map to draw: the field, Near me,
//     the orders and Filters at the top, then a link that skips to the list,
//     then the map, filling the room under the site's header, and the list in
//     a sheet along the window's foot. The sheet has two rests, low (its
//     button, the caption and the first card) and full (the whole list), and
//     is moved between them by its one button, "Show the list" at the low
//     rest and "Map" at the full one, never by a drag. A pin's press raises
//     the sheet to its card, marks it and moves the focus to it. The sheet is
//     not a dialog and holds no focus: when the focus leaves it at the full
//     rest for something the sheet would cover, it goes back to its low rest.
//     It sits above the site's dock at the window's foot, whose height the
//     dock writes, and never under or over it. It moves without animation.
//     The Filters panel is a sheet of its own there (ClubFilters, `sheet`).
//     With no map, the list stands alone as at wide widths.
//   - Under the list at every width, "Not here?": three tiles, to Suggest a
//     club, to Start a club, and one sentence on how a club's own page takes
//     an update.
//   - With clubsListFirst, below 640 pixels, the phone layout above is not drawn and the page opens on the list: one row
//     with the field and Near me, one row with the List and Map chips and, at the right, one menu button ("A to Z · Filters")
//     that opens a sheet of the order and the filters (ClubFilters, `sheet`, `lead`). Map shows the map at a height of its
//     own under the same controls, drawn only while it is chosen, so it is never made in a box with no size; a pin's press
//     goes back to the list at its card. The line "Press Near me, or type a place" shows only while Nearest is chosen and no
//     place is set. From 640 to 1023 pixels the layout is the one above.
//   - With clubCards, each club is a row to scan (ClubRow: its badge, name, town and short labels for when it meets) in one
//     panel, the caption is "25 clubs · A to Z", and the two lines of help over the list are in the field's Help instead (on
//     a phone, in the order menu).
//   - With clubsOwnMap, the map is the site's own drawing of Louisiana with a numbered pin for each town (ClubStateMap.tsx),
//     which needs no maps key, and the street map is a press away once a town is in view.
// Nothing here names who keeps a club, a region's representative or a seat,
// and no address of a club is shown (decision 12).
import { startTransition, useEffect, useId, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Check, Map as MapIcon, PanelBottomOpen } from 'lucide-react'

import { CLEAR_FILTERS, DIVIDER_WORDS, NO_FILTER_MATCH, SHOW_ALL, directoryView, nearestFirst, type DirectoryFilters } from '@domain/clubs/order'
import { readDirectoryAddress, writeDirectoryAddress, type DirectoryAddress } from '@domain/clubs/directoryAddress'
import { placeFor, townOfZip, zipPoint } from '@domain/clubs/nearZip'
import type { ApiClubDirectoryItem } from '@/areas/clubs/api'
import { ClubCard } from '@/areas/clubs/components/ClubCard'
import { ClubRow } from '@/areas/clubs/components/ClubRow'
import { ClubFilters } from '@/areas/clubs/components/ClubFilters'
import { LCAMap } from '@/areas/clubs/components/LCAMap'
import { PlaceField, type DeviceAnswer } from '@/areas/clubs/components/PlaceField'
import { mapSource, pinsInOrder, type MapFocus } from '@/areas/clubs/directoryPins'
import {
  A_TO_Z, CONFIRM_FIRST, DIRECTORY_TITLE, FIELD_HELP, FINDING, LIST_A_TO_Z, LIST_NEAREST, LIST_SHEET, LIST_VIEW, MAP_KEY, MAP_VIEW, MISSING_CLUB, NEAREST, NEAREST_WHY, NO_CLUB_NEAR, NO_CLUBS, NO_DISTANCE, NO_MAP,
  NO_SUPPORT, NOT_FOUND, NOT_HERE, ORDER_LABEL, OWN_MAP_KEY, ORDER_MENU_TITLE, OUT_OF_DATE, OUT_OF_DATE_HOW, OUTSIDE, SHOW_LIST, SHOW_MAP, SKIP_TO_LIST, SKIP_TO_MAP, START_A_CLUB, START_ONE,
  SUGGEST_A_CLUB, SUGGEST_HINT, TOO_LONG, TYPING_PAUSE_MS, VIEW_LABEL, filtersOn, listCaption, nearestCaption, noClubIn, orderMenuButton, regionsWithClubs, stripLine, townWords,
} from '@/areas/clubs/directoryWords'
import { TIMES_TERM, scanCaption } from '@/areas/clubs/profileWords'
import { useNarrowScreen, usePhoneWidth } from '@/areas/clubs/narrowScreen'
import { START_QUERY } from '@/areas/clubs/suggestClub'
import { PageHero } from '@/components/PageHero'
import { FEATURES } from '@/lib/features'
import { pageTrail } from '@/lib/pageNames'
import { cn } from '@/lib/utils'

const lessMotion = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The form that suggests a club, as step 30 addresses it: the address with no kind. */
const SUGGEST_A_CLUB_HREF = '/clubs/suggest'

/** The form that starts a club, as step 30 addresses it. */
const START_A_CLUB_HREF = `${SUGGEST_A_CLUB_HREF}?kind=${START_QUERY}`

/** The sheet's two rests on a phone: low, its button, the caption and the first card; full, the whole list. */
type Rest = 'low' | 'full'

/** The low rest's height: as measured (16rem until it is), and never more than half the window. */
const LOW_HEIGHT = 'min(var(--sheet-low, 16rem), 50dvh)'

/** The room kept under the first card at the low rest, in pixels. */
const LOW_ROOM = 12

/** The least share of the room between the site's header and its dock that the full sheet holds. */
const FULL_SHARE = 0.6

/** The height of the site's sticky header, as the header writes it; none in the reflow fallback, where it scrolls away. */
const headerHeight = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 0

/**
 * Over the low sheet, a control the keyboard moves to (in the controls, a
 * pin, All of Louisiana) is scrolled clear of the sheet as well as of the
 * dock: the page keeps the dock's height as room at its foot (src/index.css),
 * and each such control the low sheet's height as a margin of its own. The
 * sheet's own controls keep none, so moving into the sheet never scrolls the
 * page.
 */
const CLEAR_OF_SHEET = '[&_:is(a,button,input)]:scroll-mb-[min(var(--sheet-low,16rem),50dvh)]'

/** The room, in pixels, kept between a control that has the focus and the low sheet's top. */
const CLEAR_GAP = 8

/** The same room for "Skip to the list", which sits between the controls and the map, on a link of its own. */
const SKIP_LINK_CLEAR = 'scroll-mb-[min(var(--sheet-low,16rem),50dvh)]'

/** A link that skips to the map or the list: out of sight until it takes the focus. */
const SKIP_LINK = 'sr-only rounded-md text-sm font-semibold text-ink underline underline-offset-2 outline-none focus:not-sr-only focus:mt-2 focus:inline-flex focus:min-h-11 focus:items-center focus-visible:ring-3 focus-visible:ring-focus'

/** The referrer policy while the directory is drawn: the site's origin alone, on this site and off it. */
const REFERRER = 'strict-origin'

/** The policy a browser keeps when a page names none. */
const BROWSERS_OWN_REFERRER = 'strict-origin-when-cross-origin'

/** How many of the nearest clubs the map frames beside a place. */
const FRAMED_CLUBS = 3

/** A state of the field, said in words over the list. */
type Note =
  | { kind: 'finding' | 'not_found' | 'no_support' | 'too_long' | 'outside' }
  | { kind: 'no_club'; town: string }

const NOTE_WORDS: Record<Exclude<Note['kind'], 'no_club'>, string> = {
  finding: FINDING,
  not_found: NOT_FOUND,
  no_support: NO_SUPPORT,
  too_long: TOO_LONG,
  outside: OUTSIDE,
}

/** With clubCards: the lines of help that stood over the list, said in the field's Help instead. */
const LIST_HELP = [[TIMES_TERM, CONFIRM_FIRST], [OUT_OF_DATE, SUGGEST_HINT]] as const

const CLUBS_TRAIL = pageTrail('clubs')

/**
 * The title strip: the page's one heading and the line under it, in the
 * site's navy page hero with its trail, as wide as the directory under it.
 */
function TitleStrip({ line, className, dense, wide = true }: { line: string; className?: string; dense?: boolean; wide?: boolean }) {
  return <PageHero photo="clubs" size="compact" wide={wide} dense={dense} title={DIRECTORY_TITLE} subtitle={line} trail={CLUBS_TRAIL} className={className} />
}

/**
 * In the phone layout the title strip is the first thing inside the layout, drawn edge to edge over the layout's
 * padding, so the list's sheet, which keeps to the window's foot inside the layout at its low rest, can rise over the
 * strip as well as the map: in a short window (200 percent zoom) the strip would otherwise hold the sheet below the
 * foot. It is the dense hero there (the small plate, a smaller title), so the map still starts inside such a window.
 */
const STRIP_IN_LAYOUT = '-mx-4 -mt-6 mb-6 sm:-mx-6'


const ORDER_BUTTON = 'inline-flex min-h-11 items-center gap-1.5 rounded-md border px-3 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-focus'
const LINK_BUTTON = 'inline rounded-sm font-semibold text-ink underline underline-offset-2 outline-none hover:no-underline focus-visible:ring-3 focus-visible:ring-focus'
const SHEET_BUTTON = 'inline-flex min-h-11 items-center gap-2 rounded-full border border-hairline bg-surface px-4 text-sm font-semibold text-ink outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-focus'
const TILE = 'min-w-0 rounded-lg border border-hairline bg-card p-4'
const TILE_LINK = cn(LINK_BUTTON, 'mt-1 inline-flex min-h-11 items-center text-sm')

/** "Not here?": three plain tiles under the list, each one link or one sentence, naming no one and showing no address. */
function NotHere() {
  const id = useId()
  return (
    <section aria-labelledby={id} data-slot="not-here" className="mt-8">
      <h2 id={id} className="text-lg font-semibold text-ink">{NOT_HERE}</h2>
      <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <li className={TILE}>
          <h3 className="text-sm font-semibold text-ink">{MISSING_CLUB}</h3>
          <Link to={SUGGEST_A_CLUB_HREF} className={TILE_LINK}>{SUGGEST_A_CLUB}</Link>
        </li>
        <li className={TILE}>
          <h3 className="text-sm font-semibold text-ink">{NO_CLUB_NEAR}</h3>
          <Link to={START_A_CLUB_HREF} className={TILE_LINK}>{START_ONE}</Link>
        </li>
        <li className={TILE}>
          <h3 className="text-sm font-semibold text-ink">{OUT_OF_DATE}</h3>
          <p className="mt-1 text-sm text-ink">{OUT_OF_DATE_HOW}</p>
        </li>
      </ul>
    </section>
  )
}

/** One of the two orders: pressed is told by aria-pressed and a check mark; one that cannot be chosen yet says why, beside it. */
function OrderButton({ label, pressed, unavailable, why, onPress }: { label: string; pressed: boolean; unavailable?: boolean; why?: string; onPress: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-disabled={unavailable ? true : undefined}
      aria-describedby={unavailable ? why : undefined}
      onClick={() => {
        if (!unavailable) onPress()
      }}
      className={cn(
        ORDER_BUTTON,
        pressed ? 'border-ink bg-surface font-semibold text-ink' : 'border-hairline bg-surface text-ink hover:bg-muted',
        unavailable && 'cursor-not-allowed text-muted-foreground hover:bg-surface',
      )}
    >
      {pressed && <Check className="size-4" aria-hidden="true" />}
      {label}
    </button>
  )
}

/**
 * The address's choices as the page keeps them. A ZIP code the points file does not hold is no place, so it is let go
 * here, with its order: no later choice then writes it back into the address.
 */
function knownAddress(search: string): DirectoryAddress {
  const read = readDirectoryAddress(search)
  return read.near !== null && zipPoint(read.near) === null ? { ...read, near: null, sort: 'az' } : read
}

export function ClubDirectory({ clubs }: { clubs: ApiClubDirectoryItem[] }) {
  const { pathname, search, hash, key: arrival, state: arrivedWith } = useLocation()
  const navigate = useNavigate()
  const address = knownAddress(search)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [liftedId, setLiftedId] = useState<string | null>(null)
  // What is in the field, and what was in it when the typing last paused: the name the list is narrowed by.
  const [text, setText] = useState('')
  const [name, setName] = useState('')
  // Sent here by the homepage's Clubs near me with no location to use: the note says why and asks for a town or ZIP.
  const [note, setNote] = useState<Note | null>(() => {
    const why = (arrivedWith as { nearMe?: unknown } | null)?.nearMe
    return why === 'no_support' || why === 'not_found' || why === 'outside' ? { kind: why } : null
  })
  // Counts each place taken, so the map moves to a place taken again.
  const [takes, setTakes] = useState(0)
  const pause = useRef<number | undefined>(undefined)
  const field = useRef<HTMLInputElement>(null)
  const cards = useRef(new Map<string, HTMLLIElement>())
  const mapWrap = useRef<HTMLDivElement>(null)
  const whyId = useId()
  const orderId = useId()
  // clubsOwnMap: the site's own map of the state needs no maps key, so there is always a map.
  const ownMap = FEATURES.clubsOwnMap
  const source = ownMap ? 'own' : mapSource()
  // The street map behind it has the pins that MAP_KEY explains.
  const [streets, setStreets] = useState(false)
  const mapKey = ownMap && !streets ? OWN_MAP_KEY : MAP_KEY
  // clubCards: a row to scan for each club, and the help over the list behind the field's Help.
  const scan = FEATURES.clubCards
  // clubsStickyMap: on a wide screen the page is held to Tournaments' centered width, the list column is 380 to 420 pixels, and the
  // map column is sticky under the header and as tall as the window allows, never under 420 pixels.
  const sticky = FEATURES.clubsStickyMap
  // The phone layout (WS09 step 35): below the wide layout's width, with a map to draw.
  const narrow = useNarrowScreen()
  // clubsListFirst: below 640 pixels the page opens on the list, with the map one chip away.
  const phoneWidth = usePhoneWidth()
  const listFirst = FEATURES.clubsListFirst && phoneWidth && clubs.length > 0
  const phone = narrow && source !== null && clubs.length > 0 && !listFirst
  const mapAsked = source !== null && hash === '#map'
  const [shown, setShown] = useState<'list' | 'map'>(mapAsked ? 'map' : 'list')
  // The footer's Club map link brings the map up each time it is followed.
  const [askedAt, setAskedAt] = useState(arrival)
  if (askedAt !== arrival) {
    setAskedAt(arrival)
    if (mapAsked) setShown('map')
  }
  // Nearest chosen before a place is known: the list stays A to Z, and the line that says what to press is shown.
  const [wantNearest, setWantNearest] = useState(false)
  const controlsRow = useRef<HTMLDivElement>(null)
  const [rest, setRest] = useState<Rest>('low')
  // The sheet starts at its low rest each time the phone layout is drawn, a crossing of the width among them.
  const [phoneBefore, setPhoneBefore] = useState(phone)
  if (phoneBefore !== phone) {
    setPhoneBefore(phone)
    setRest('low')
  }
  const layout = useRef<HTMLDivElement>(null)
  const band = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLElement>(null)
  const sheetRow = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  // The club whose pin was pressed, whose card takes the focus once the sheet is up.
  const raiseTo = useRef<string | null>(null)
  const measure = useRef<() => void>(() => {})

  // The place the address holds: its ZIP code's point and the area's town (none for an area with no town), or no place for a
  // ZIP code the points file does not hold.
  const near = address.near
  const nearPoint = near ? zipPoint(near) : null
  const nearTown = near ? townOfZip(near) : null
  const place = near && nearPoint ? { zip: near, point: nearPoint, town: nearTown === null ? null : townWords(nearTown) } : null
  const nearestOn = place !== null && address.sort === 'nearest'
  const filters: DirectoryFilters = { region: address.region, weekends: address.weekends, scholastic: address.scholastic }

  const view = directoryView(clubs, { from: nearestOn ? place.point : null, name, filters })
  // A club that a filter or a name takes out of the list is let go of, so it does not come back marked when they are cleared.
  if (selectedId !== null && !view.rows.some((row) => row.club.id === selectedId)) setSelectedId(null)
  const pins = pinsInOrder(view.pins)
  // After the last club with a distance, the clubs with no point, under their own divider, when some have a point and some do not.
  const firstUnknown = nearestOn ? view.rows.findIndex((row) => row.miles === null) : -1
  const unknownBefore = firstUnknown > 0 ? firstUnknown : null

  const focus: MapFocus | null = place
    ? {
        key: `${place.zip}:${takes}`,
        points: [
          { lat: place.point.latitude, lng: place.point.longitude },
          ...nearestFirst(view.pins, place.point).rows.slice(0, FRAMED_CLUBS).flatMap(({ club }) => (club.point ? [{ lat: club.point.latitude, lng: club.point.longitude }] : [])),
        ],
      }
    : null

  // The footer's Club map link (/clubs#map) brings the map into view, as on today's page.
  useEffect(() => {
    if (mapAsked) mapWrap.current?.scrollIntoView({ block: 'start' })
  }, [mapAsked, arrival])

  useEffect(() => () => window.clearTimeout(pause.current), [])

  // Choosing Map brings the controls up under the site's header, so the map under them is in sight whole.
  const firstView = useRef(true)
  useEffect(() => {
    if (firstView.current) {
      firstView.current = false
      return
    }
    if (listFirst && shown === 'map') controlsRow.current?.scrollIntoView({ block: 'start' })
  }, [listFirst, shown])

  // While the directory is drawn, the page's own requests carry this site's origin alone as their referrer, never the
  // address with its ZIP code (near=); on leaving, the policy that was there is put back.
  useEffect(() => {
    const before = document.querySelector<HTMLMetaElement>('meta[name="referrer"]')?.content ?? ''
    const meta = Object.assign(document.createElement('meta'), { name: 'referrer', content: REFERRER })
    document.head.appendChild(meta)
    return () => {
      // A policy once set stays until another is set, so the one before, or the browser's own, is set again as it goes.
      meta.content = before || BROWSERS_OWN_REFERRER
      meta.remove()
    }
  }, [])

  // The address as the page's last choice left it. An answer that comes later than the press it answers (the device's, or the
  // typing pause's) builds on this, not on the address of the render it was asked in, so a filter or a place chosen in the
  // meantime is kept.
  const latest = useRef(address)
  useEffect(() => {
    latest.current = knownAddress(search)
  }, [search])
  // Whether the page waits on the device: from the press of Near me until its answer ('asking'); after the ten seconds, still
  // for a position that comes late ('late'); and not at all once a place is typed, chosen or cleared, after which an answer
  // is let go ('no').
  const asking = useRef<'no' | 'asking' | 'late'>('no')

  function select(id: string | null) {
    setSelectedId(id)
    if (!id) return
    // With clubsListFirst a pin's press goes back to the list at its card, which takes the focus once it is drawn.
    if (listFirst) {
      raiseTo.current = id
      setShown('list')
      return
    }
    // On a phone a pin's press raises the sheet to its card, and the card takes the focus once it is drawn there.
    if (phone) {
      raiseTo.current = id
      raise()
      return
    }
    const card = cards.current.get(id)
    // With clubsStickyMap the focus goes to the card's link as well, so a visitor who chose a pin is at its club.
    if (sticky) card?.querySelector('a')?.focus({ preventScroll: true })
    card?.scrollIntoView({ block: 'nearest', behavior: lessMotion() ? 'auto' : 'smooth' })
  }

  /**
   * Raises the sheet to its full rest. The title strip scrolls away first, as far as the page goes, so the full sheet
   * has the room under the field, the orders and Filters; the focus stays where it is.
   */
  function raise() {
    const at = band.current?.getBoundingClientRect().top
    const header = headerHeight()
    if (at !== undefined && at > header) window.scrollBy({ top: at - header, behavior: 'instant' })
    setRest('full')
  }

  /** Lowers the sheet to its low rest, the list back at its top, so the low rest shows the caption and the first card. */
  function lower() {
    if (scroller.current) scroller.current.scrollTop = 0
    setRest('low')
  }

  // The sheet's measures on a phone, written on the elements, not through React, so a scroll draws nothing again: the low
  // rest's height (the sheet's button, the caption and the first card), and the full rest's top: under the field, the
  // orders and Filters, or under the site's header once they have scrolled away, and never so low that the full sheet
  // holds less than FULL_SHARE of the room between the header and the dock, nor less than the low one.
  useEffect(() => {
    if (!phone) return
    const root = document.documentElement
    const wrapper = layout.current
    let frame = 0
    const write = () => {
      frame = 0
      const wrap = layout.current
      const row = sheetRow.current
      const inner = scroller.current
      if (!wrap || !row || !inner) return
      const list = inner.querySelector<HTMLElement>('[data-cards]')
      const first = list?.firstElementChild as HTMLElement | null | undefined
      const end = first ? first.offsetTop + first.offsetHeight : (list?.offsetTop ?? inner.scrollHeight)
      const low = Math.ceil(row.offsetHeight + end + LOW_ROOM)
      wrap.style.setProperty('--sheet-low', `${low}px`)
      const header = headerHeight()
      const foot = window.innerHeight - (parseFloat(getComputedStyle(root).getPropertyValue('--bottom-chrome-h')) || 0)
      const lowest = foot - Math.max(Math.min(low, window.innerHeight / 2), (foot - header) * FULL_SHARE)
      const under = band.current ? band.current.getBoundingClientRect().bottom : 0
      wrap.style.setProperty('--sheet-top', `${Math.round(Math.max(header, Math.min(under, lowest)))}px`)
    }
    const soon = () => {
      if (!frame) frame = window.requestAnimationFrame(write)
    }
    measure.current = write
    write()
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(soon)
    for (const el of [scroller.current?.firstElementChild, band.current]) if (el) watch?.observe(el)
    window.addEventListener('resize', soon)
    window.addEventListener('scroll', soon, { passive: true })
    return () => {
      window.cancelAnimationFrame(frame)
      watch?.disconnect()
      window.removeEventListener('resize', soon)
      window.removeEventListener('scroll', soon)
      measure.current = () => {}
      // The wrapper stays when the window widens; the sheet's measures go with the sheet.
      wrapper?.style.removeProperty('--sheet-low')
      wrapper?.style.removeProperty('--sheet-top')
    }
  }, [phone])

  // After each drawing: the measures again, and a pressed pin's card, once the sheet is up, scrolled to and given the focus.
  useEffect(() => {
    measure.current()
    const id = raiseTo.current
    if (id === null || !(listFirst ? shown === 'list' : phone && rest === 'full')) return
    raiseTo.current = null
    const li = cards.current.get(id)
    li?.querySelector('a')?.focus({ preventScroll: true })
    li?.scrollIntoView({ block: 'start', behavior: lessMotion() ? 'auto' : 'smooth' })
  })

  // The full sheet covers the map: when the focus moves to something it covers (a pin, a control it reaches over, the page
  // under it), it goes back to its low rest. A control in sight above it, or in a dialog, leaves it where it is.
  useEffect(() => {
    if (!phone || rest !== 'full') return
    const away = (event: FocusEvent) => {
      const at = event.target
      if (!(at instanceof Element)) return
      if (sheet.current?.contains(at) || at.closest('[role="dialog"]')) return
      const top = sheet.current?.getBoundingClientRect().top ?? 0
      if (band.current?.contains(at) && at.getBoundingClientRect().bottom <= top) return
      // As the sheet's own button lowers it: the list back at its top, the caption and the first card in sight.
      if (scroller.current) scroller.current.scrollTop = 0
      setRest('low')
    }
    document.addEventListener('focusin', away)
    return () => document.removeEventListener('focusin', away)
  }, [phone, rest])

  // The low sheet keeps to the window's foot, and a browser counts no sticky box when it brings the focus into sight: a
  // control, a link or a pin of the page that takes the focus under the low sheet is scrolled up clear of it, so the focus
  // is never hidden. The sheet's own controls and a dialog's move nothing.
  useEffect(() => {
    if (!phone || rest !== 'low') return
    const clear = (event: FocusEvent) => {
      const at = event.target
      const low = sheet.current
      if (!(at instanceof Element) || !low || low.contains(at) || at.closest('[role="dialog"]') || !layout.current?.contains(at)) return
      const over = at.getBoundingClientRect().bottom + CLEAR_GAP - low.getBoundingClientRect().top
      if (over > 0) window.scrollBy({ top: over, behavior: 'instant' })
    }
    document.addEventListener('focusin', clear)
    return () => document.removeEventListener('focusin', clear)
  }, [phone, rest])

  /** "Skip to the list": the focus goes to the sheet, at whichever rest it is, and the address keeps no mark of it. */
  function skipToList(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault()
    sheet.current?.focus()
  }

  /** "Skip to the map", at wide widths: the focus goes to the map, and nothing is written in the address or the history. */
  function skipToMap(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault()
    mapWrap.current?.focus({ preventScroll: true })
    mapWrap.current?.scrollIntoView({ block: 'start', behavior: lessMotion() ? 'auto' : 'smooth' })
  }

  /**
   * Writes the page's choices into its address, in place of the last, so
   * Back leaves the page rather than stepping through each choice. The
   * router moves the address in a transition, so the page's own changes that
   * go with it are made in the same one, and the live region changes once.
   */
  function go(change: Partial<DirectoryAddress>, alongside?: () => void) {
    const next = { ...latest.current, ...change }
    latest.current = next
    startTransition(() => {
      navigate({ pathname, search: writeDirectoryAddress(next) }, { replace: true })
      alongside?.()
    })
  }

  /** Lets a note go when the order or the filters change, except the one that says the device is being asked. */
  function dropNote() {
    setNote((now) => (now?.kind === 'finding' ? now : null))
  }

  /** Orders the list from a ZIP code: a typed place takes the field's text with it, and Near me leaves a typed name as it is. */
  function takePlace(zip: string, note: Note | null, typedPlace: boolean) {
    go({ near: zip, sort: 'nearest' }, () => {
      setTakes((n) => n + 1)
      if (typedPlace) setName('')
      setNote(note)
    })
  }

  /** Reads what was typed: a place orders the list from it, a place outside Louisiana says so, and anything else is a name. */
  function read(typed: string) {
    window.clearTimeout(pause.current)
    const answer = placeFor(typed)
    if (answer === null) {
      setName('')
      dropNote()
      return
    }
    if (answer.kind === 'zip' || answer.kind === 'town') {
      // A club is in the town when its own town reads as the same town of the points file.
      const hasClub = answer.kind === 'zip' || clubs.some((club) => {
        const at = club.city ? placeFor(club.city) : null
        return at?.kind === 'town' && at.town === answer.town
      })
      setText('')
      asking.current = 'no'
      takePlace(answer.zip, hasClub ? null : { kind: 'no_club', town: townWords(answer.town) }, true)
      return
    }
    if (answer.kind === 'outside') {
      asking.current = 'no'
      setName('')
      setNote({ kind: 'outside' })
      return
    }
    // A ZIP code of Louisiana's that the points file does not hold reads as a name, as any other text does: the count says what matched.
    setName(typed)
    dropNote()
  }

  // The pause reads the text with the page's choices as they are when it ends, not as they were at the key press.
  const reader = useRef(read)
  useEffect(() => {
    reader.current = read
  })
  function typed(value: string) {
    setText(value)
    window.clearTimeout(pause.current)
    pause.current = window.setTimeout(() => reader.current(value), TYPING_PAUSE_MS)
  }

  function device(answer: DeviceAnswer) {
    if (answer.kind === 'asking') {
      asking.current = 'asking'
      setNote({ kind: 'finding' })
      return
    }
    if (answer.kind === 'unsupported') {
      setNote({ kind: 'no_support' })
      return
    }
    // An answer to an ask that a typed, chosen or cleared place has overtaken is let go; after the ten seconds, a position alone
    // is still taken, as if it had come in time, and takes the words for a slow device away.
    const waited = asking.current
    if (waited === 'no' || (waited === 'late' && answer.kind !== 'zip' && answer.kind !== 'outside')) return
    asking.current = answer.kind === 'slow' ? 'late' : 'no'
    if (answer.kind === 'zip') takePlace(answer.zip, null, false)
    else if (answer.kind === 'outside') setNote({ kind: 'outside' })
    else if (answer.kind === 'slow') setNote({ kind: 'too_long' })
    else setNote({ kind: 'not_found' })
  }

  function clearPlace() {
    asking.current = 'no'
    go({ near: null, sort: 'az' }, () => {
      setNote(null)
      setWantNearest(false)
    })
    field.current?.focus()
  }

  function showAll() {
    window.clearTimeout(pause.current)
    setText('')
    setName('')
    field.current?.focus()
  }

  function setFilters(next: DirectoryFilters) {
    go(next, dropNote)
  }

  function clearFilters() {
    setFilters({ region: null, weekends: false, scholastic: false })
    field.current?.focus()
  }

  if (clubs.length === 0) {
    return (
      <div data-slot="club-directory">
        <TitleStrip line={NO_CLUBS} />
      </div>
    )
  }

  /** The caption over the list: the whole list's, or the narrowed list's, its action a button of its own. */
  function captionLine() {
    const caption = view.caption
    if (caption === null && scan) return <p className="text-sm text-ink-muted">{scanCaption(clubs.length, nearestOn)}</p>
    if (caption === null) return <p className="text-sm text-ink">{nearestOn ? nearestCaption(clubs.length) : listCaption(clubs.length)}</p>
    if (caption === NO_FILTER_MATCH) {
      return (
        <p className="text-sm text-ink">
          {NO_FILTER_MATCH.slice(0, NO_FILTER_MATCH.length - CLEAR_FILTERS.length - 2)}{' '}
          <button type="button" onClick={clearFilters} className={LINK_BUTTON}>{CLEAR_FILTERS}</button>.
        </p>
      )
    }
    const at = caption.lastIndexOf(' · ')
    const action = caption.slice(at + 3)
    return (
      <p className="text-sm text-ink">
        {caption.slice(0, at)}{' · '}
        <button type="button" onClick={action.startsWith(SHOW_ALL) ? showAll : clearFilters} className={LINK_BUTTON}>{action}</button>
      </p>
    )
  }

  // The field, Near me, the two orders and Filters: over the list at wide widths, and at the top of the phone layout.
  const controls = (
    <>
      <PlaceField
        text={text}
        onText={typed}
        onEnter={() => read(text)}
        place={place ? { town: place.town, zip: place.zip } : null}
        onClearPlace={clearPlace}
        onDevice={device}
        asking={note?.kind === 'finding'}
        fieldRef={field}
        moreHelp={scan ? LIST_HELP : undefined}
      />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div role="group" aria-labelledby={orderId} className="flex flex-wrap items-center gap-2">
          <span id={orderId} className="text-sm font-semibold text-ink">{ORDER_LABEL}</span>
          <OrderButton label={A_TO_Z} pressed={!nearestOn} onPress={() => go({ sort: 'az' }, dropNote)} />
          <OrderButton label={NEAREST} pressed={nearestOn} unavailable={place === null} why={whyId} onPress={() => go({ sort: 'nearest' }, dropNote)} />
          {place === null && <span id={whyId} className="text-sm text-muted-foreground">{NEAREST_WHY}</span>}
        </div>
        <ClubFilters clubs={clubs} filters={filters} onChange={setFilters} sheet={narrow} />
      </div>
    </>
  )

  // The live caption, the one line where there is no map, and the cards: under the controls, or in the phone's sheet.
  const listBody = (
    <>
      <div role="status" className="mt-3 space-y-1">
        {note && (
          <p className="text-sm font-semibold text-ink" data-note={note.kind}>
            {note.kind === 'no_club' ? (
              <>
                {noClubIn(note.town)}{' '}
                <Link to={START_A_CLUB_HREF} className={LINK_BUTTON}>{START_A_CLUB}</Link>
              </>
            ) : NOTE_WORDS[note.kind]}
          </p>
        )}
        {captionLine()}
      </div>
      {/* Said once, here, and not in each row of a club with no times. */}
      {view.rows.length > 0 && !scan && <p data-slot="suggest-hint" className="mt-1 text-sm text-ink">{SUGGEST_HINT}</p>}
      {source === null && <p className="mt-1 text-sm text-muted-foreground">{NO_MAP}</p>}
      <ul aria-label={nearestOn ? LIST_NEAREST : LIST_A_TO_Z} data-cards="true" className={scan ? 'mt-3 overflow-clip rounded-xl border border-hairline bg-card' : 'mt-3 space-y-2'}>
        {view.rows.map(({ club, distance }, index) => (
          <li
            key={club.id}
            className={cn('scroll-mt-24', scan && 'border-t border-hairline first:[border-top-width:0]')}
            ref={(el) => {
              if (el) cards.current.set(club.id, el)
              else cards.current.delete(club.id)
            }}
          >
            {(index === view.dividerBefore || index === unknownBefore) && (
              <p data-divider="true" className={cn('flex items-center gap-2 pt-2 text-xs font-semibold text-muted-foreground', scan ? 'px-3' : 'mb-2')}>
                <span>{index === unknownBefore ? NO_DISTANCE : DIVIDER_WORDS}</span>
                <span aria-hidden="true" className="h-px flex-1 bg-hairline" />
              </p>
            )}
            {scan
              ? <ClubRow club={club} distance={distance} selected={club.id === selectedId} onLift={setLiftedId} />
              : <ClubCard club={club} distance={distance} selected={club.id === selectedId} onLift={setLiftedId} />}
          </li>
        ))}
      </ul>
    </>
  )

  const theMap = <LCAMap mode="directory" height="100%" pins={pins} selectedId={selectedId} liftedId={liftedId} onSelect={select} focus={focus} onStreets={setStreets} />

  /**
   * The sheet on a phone. At the low rest it keeps to the window's foot while
   * the map is in view and comes to rest under the map at the page's end, so
   * it never covers the footer; at the full rest it is fixed from under the
   * controls down to the dock. Neither rest reaches under the dock. The
   * browser never holds the page's scroll by the sheet, which would move the
   * page when the sheet changes rest.
   */
  const sheetPlace: CSSProperties = rest === 'low'
    ? { position: 'sticky', bottom: 'var(--bottom-chrome-h, 0px)', height: LOW_HEIGHT, overflowAnchor: 'none' }
    : { position: 'fixed', left: 0, right: 0, top: 'var(--sheet-top, var(--header-h, 0px))', bottom: 'var(--bottom-chrome-h, 0px)', margin: 0, overflowAnchor: 'none' }

  // clubsListFirst, below 640 pixels: the page opens on the list. Two rows of controls (the field and Near me; List, Map and one
  // menu for the order and the filters), then the list, or the map at a height of its own with the same controls above it.
  if (listFirst) {
    const nearestChosen = place !== null ? nearestOn : wantNearest
    // The one line that says what to press: only while Nearest is chosen and no place is set.
    const needsPlace = nearestChosen && place === null
    const noteWords = note ? (note.kind === 'no_club' ? noClubIn(note.town) : NOTE_WORDS[note.kind]) : null
    const orderLead = (close: () => void) => (
      <div role="group" aria-labelledby={orderId} className="flex flex-wrap items-center gap-2">
        <span id={orderId} className="text-sm font-semibold text-ink">{ORDER_LABEL}</span>
        <OrderButton
          label={A_TO_Z}
          pressed={!nearestChosen}
          onPress={() => {
            setWantNearest(false)
            go({ sort: 'az' }, dropNote)
            close()
          }}
        />
        <OrderButton
          label={NEAREST}
          pressed={nearestChosen}
          onPress={() => {
            if (place) go({ sort: 'nearest' }, dropNote)
            else setWantNearest(true)
            close()
          }}
        />
        {/* The one-row field has no Help mark beside it, so what it says about a place is kept here. */}
        <p data-slot="field-help" className="mt-3 text-sm text-muted-foreground">{FIELD_HELP}</p>
        {scan && LIST_HELP.map(([term, words]) => <p key={term} data-slot="list-help" className="text-sm text-muted-foreground">{words}</p>)}
      </div>
    )
    return (
      <div data-slot="club-directory" data-layout="list-first" data-view={shown} data-address={writeDirectoryAddress(address)}>
        <TitleStrip line={stripLine(clubs.length, regionsWithClubs(clubs))} />
        <div className="mx-auto max-w-[1480px] px-4 py-6">
          <div ref={controlsRow} className="scroll-mt-2">
            <PlaceField
              compact
              text={text}
              onText={typed}
              onEnter={() => read(text)}
              place={place ? { town: place.town, zip: place.zip } : null}
              onClearPlace={clearPlace}
              onDevice={device}
              asking={note?.kind === 'finding'}
              fieldRef={field}
            />
            <div className="mt-3 flex items-center gap-2">
              {source !== null && (
                <div role="group" aria-label={VIEW_LABEL} className="flex items-center gap-2">
                  <OrderButton label={LIST_VIEW} pressed={shown === 'list'} onPress={() => setShown('list')} />
                  <OrderButton label={MAP_VIEW} pressed={shown === 'map'} onPress={() => setShown('map')} />
                </div>
              )}
              <ClubFilters
                clubs={clubs}
                filters={filters}
                onChange={setFilters}
                sheet
                title={ORDER_MENU_TITLE}
                label={orderMenuButton(nearestChosen ? NEAREST : A_TO_Z, filtersOn(filters))}
                lead={orderLead}
              />
            </div>
            {needsPlace && <p data-slot="nearest-hint" className="mt-2 text-sm text-muted-foreground">{NEAREST_WHY}</p>}
          </div>
          {shown === 'list' || source === null ? (
            <>
              {listBody}
              <NotHere />
            </>
          ) : (
            <>
              {/* The list's caption is not drawn over the map, so the live region says each change in words alone. */}
              <div role="status" className="sr-only">{noteWords}{' '}{view.caption ?? (scan ? scanCaption(clubs.length, nearestOn) : nearestOn ? nearestCaption(clubs.length) : listCaption(clubs.length))}</div>
              <div
                id="map"
                ref={mapWrap}
                tabIndex={-1}
                className="mt-3 min-w-0 scroll-mt-20 outline-none"
                style={{ height: 'max(20rem, calc(100dvh - var(--header-h, 0px) - var(--bottom-chrome-h, 0px) - 8.5rem))' }}
              >
                {theMap}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{mapKey}</p>
            </>
          )}
        </div>
      </div>
    )
  }

  // The three layouts are one tree (checkpoint Y's review): the controls, Near me's ask in flight, an open Filters and the map
  // keep their place and their elements when the window crosses the wide layout's width, whichever way, and only the list's
  // wrapper changes, from the wide layout's column to the phone's sheet. The order the keyboard and a screen reader meet
  // things is each layout's own: wide, the controls, Skip to the map, the list, the map; phone, the controls, Skip to the
  // list, the map, the sheet.
  const wide = !phone && source !== null
  return (
    <div data-slot="club-directory" data-address={writeDirectoryAddress(address)}>
      {!phone && <TitleStrip line={stripLine(clubs.length, regionsWithClubs(clubs))} wide={!sticky} />}
      <div className={cn('mx-auto px-4 py-6 sm:px-6', sticky ? 'max-w-6xl' : 'max-w-[1480px]')}>
        <div ref={layout} data-layout={phone ? 'phone' : undefined} className={wide ? cn('grid grid-cols-1 gap-6', sticky ? 'lg:grid-cols-[minmax(380px,420px)_minmax(0,1fr)]' : 'lg:grid-cols-[460px_minmax(0,1fr)]') : undefined}>
          {phone && <TitleStrip line={stripLine(clubs.length, regionsWithClubs(clubs))} className={STRIP_IN_LAYOUT} dense />}
          <div className={phone ? undefined : 'min-w-0'}>
            <div ref={band} className={phone ? cn('min-w-0', CLEAR_OF_SHEET) : undefined}>{controls}</div>
            {wide && (
              <a href="#map" onClick={skipToMap} className={SKIP_LINK}>
                {SKIP_TO_MAP}
              </a>
            )}
            {!phone && listBody}
          </div>
          {phone && (
            <a href="#club-list" onClick={skipToList} className={cn(SKIP_LINK, SKIP_LINK_CLEAR)}>
              {SKIP_TO_LIST}
            </a>
          )}
          {source !== null && (
            <div
              id="map"
              ref={mapWrap}
              tabIndex={-1}
              className={phone ? cn('-mx-4 mt-3 min-w-0 scroll-mt-20 outline-none sm:-mx-6', CLEAR_OF_SHEET) : 'min-w-0 scroll-mt-20 outline-none'}
              style={phone ? { height: `calc(100dvh - var(--header-h, 0px) - var(--bottom-chrome-h, 0px) - ${LOW_HEIGHT})`, minHeight: '14rem' } : undefined}
            >
              <div className={phone ? 'h-full' : sticky ? 'lg:sticky lg:top-[calc(var(--header-h,4rem)+1rem)]' : 'lg:sticky lg:top-20'}>
                <div className={phone ? 'h-full' : sticky ? 'h-[420px] lg:h-[max(420px,calc(100dvh-var(--header-h,4rem)-5rem))]' : 'h-[420px] lg:h-[min(780px,calc(100vh-7rem))]'}>
                  {theMap}
                </div>
                {!phone && <p className="mt-2 text-xs text-muted-foreground">{mapKey}</p>}
              </div>
            </div>
          )}
          {phone && <p className="mt-2 text-xs text-muted-foreground">{mapKey}</p>}
          {phone && rest === 'full' && <div aria-hidden="true" data-sheet-room="true" style={{ height: LOW_HEIGHT }} />}
          {phone && (
            <section
              id="club-list"
              ref={sheet}
              tabIndex={-1}
              aria-label={LIST_SHEET}
              data-sheet={rest}
              className="z-30 -mx-4 mt-3 flex flex-col rounded-t-xl border border-b-0 border-hairline bg-surface shadow-[0_-4px_16px_rgba(0,0,0,0.12)] outline-none sm:-mx-6"
              style={sheetPlace}
            >
              <div ref={sheetRow} className="flex shrink-0 justify-end px-4 pt-2 sm:px-6">
                <button type="button" data-sheet-button="true" onClick={() => (rest === 'low' ? raise() : lower())} className={SHEET_BUTTON}>
                  {rest === 'low' ? <PanelBottomOpen className="size-4" aria-hidden="true" /> : <MapIcon className="size-4" aria-hidden="true" />}
                  {rest === 'low' ? SHOW_LIST : SHOW_MAP}
                </button>
              </div>
              <div ref={scroller} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 sm:px-6">
                <div>
                  {listBody}
                  <NotHere />
                </div>
              </div>
            </section>
          )}
        </div>
        {!phone && <NotHere />}
      </div>
    </div>
  )
}
