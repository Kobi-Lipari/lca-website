// src/components/home/trustFigures.ts
//
// What the trust line on the homepage photo says, as plain data (build spec
// 5.3): the figures, the items in priority order with the width each shows
// from, and the rule that drops the lowest priority item instead of wrapping.
// No React here, so every rule is tested on its own.
import { personSlug } from '@/areas/events/champions'
import { REGIONS } from '@domain/clubs/regions'
import type { NavId } from '@/lib/nav'

/** The state champions figure counts people, as the Champions page does: one row is one title, and many won again. */
export function stateChampionCount(rows: ReadonlyArray<{ kind: string; champion: string }> | null | undefined): number | null {
  if (!rows) return null
  const n = new Set(rows.filter((r) => r.kind === 'state').map((r) => personSlug(r.champion))).size
  return n > 0 ? n : null
}

/**
 * A count rounded down to a figure with a plus, so it is never more than
 * true: 27 clubs read "25+", 8 read "8+", 63 read "60+", 130 read "100+".
 * Null for none (the item is then left out, never shown as 0+).
 */
export function plusFigure(n: number | null | undefined): string | null {
  if (n == null || !Number.isFinite(n) || n < 1) return null
  const whole = Math.floor(n)
  const step = whole >= 100 ? 50 : whole >= 50 ? 10 : whole >= 10 ? 5 : 1
  return `${Math.floor(whole / step) * step}+`
}

/** The members figure the site already uses on Membership, Give and Clubs, until the board agrees a rule for a live count. */
export const MEMBERS_FIGURE = '300+'

/** The year the LCA was founded, as the site says it everywhere. */
export const FOUNDED_YEAR = '1909'

/** The live figures the line reads; a figure that is null is not shown. */
export interface TrustFigures {
  /** State champion titles on record (getChampions rows of kind state). */
  champions: number | null
  /** Clubs in the club list. */
  clubs: number | null
  /** The newest state champion title on file; the lighter homepage's wide strip reads it. */
  latest?: LatestChampion | null
}

export interface LatestChampion { year: number; name: string }

/** The newest year's state champion (co-champions are both named), or null with none on file. */
export function latestStateChampion(rows: ReadonlyArray<{ kind: string; year: number; champion: string }> | null | undefined): LatestChampion | null {
  const state = (rows ?? []).filter((r) => r.kind === 'state')
  if (state.length === 0) return null
  const year = Math.max(...state.map((r) => r.year))
  return { year, name: state.filter((r) => r.year === year).map((r) => r.champion).join(' and ') }
}

/** One item of the lighter homepage's strips. */
export interface StripFigure {
  key: 'members' | 'clubs' | 'since' | 'champions'
  figure: string | null
  /** The page the item links to; none for the founding year, which links to the notice. */
  link?: NavId
}

/** The four items of the lighter homepage's strips, on a phone and wider, in order. */
export function stripFigures({ clubs, champions }: TrustFigures): StripFigure[] {
  return [
    // First, at the far left: its word sits before its figure, and at an end that reads least like a break in the row.
    { key: 'since', figure: FOUNDED_YEAR },
    { key: 'members', figure: MEMBERS_FIGURE, link: 'membership' },
    { key: 'clubs', figure: plusFigure(clubs), link: 'clubMap' },
    { key: 'champions', figure: champions ? String(champions) : null, link: 'stateChampions' },
  ]
}

export type TrustKey = 'affiliate' | 'members' | 'clubs' | 'founded' | 'champions' | 'regions'

export interface TrustItem {
  key: TrustKey
  /** The big figure, in white Geist 700; none for the affiliate word. */
  figure?: string
  /** The words after the figure (or all the words of the item). */
  words: string
  /** The phone's shorter words, when they differ. */
  phoneWords?: string
  /** The nav entry the words link to, if any. */
  link?: NavId
  /** The window width this item shows from, in pixels. */
  from: number
  /** The item that sits at the right end. */
  right?: boolean
}

/** The widths the layout changes at (build spec 4): phone to 600, tablet 601 to 900, desktop 901 to 1399, wide from 1400. */
export const TABLET_FROM = 601
export const DESKTOP_FROM = 901

/** Spacing either side of a divider by width: 22 on desktop, 16 on tablet, 10 on phone. */
export function separatorPx(width: number): number {
  return width >= DESKTOP_FROM ? 22 : width >= TABLET_FROM ? 16 : 10
}

/** Every item in priority order, with the figures filled in; an item whose figure is not known is left out. */
export function trustItems(figures: TrustFigures): TrustItem[] {
  const items: TrustItem[] = [
    { key: 'affiliate', words: 'US Chess state affiliate', phoneWords: 'US Chess affiliate', from: 0 },
    { key: 'members', figure: MEMBERS_FIGURE, words: 'members', link: 'membership', from: 0 },
  ]
  const clubs = plusFigure(figures.clubs)
  if (clubs) items.push({ key: 'clubs', figure: clubs, words: 'clubs', link: 'clubMap', from: 0 })
  items.push({ key: 'founded', figure: FOUNDED_YEAR, words: 'founded', from: TABLET_FROM })
  if (figures.champions) items.push({ key: 'champions', figure: String(figures.champions), words: 'state champions on record', link: 'stateChampions', from: DESKTOP_FROM })
  items.push({ key: 'regions', figure: String(REGIONS.length), words: 'regions', link: 'boardRegions', from: 1200 })
  return items
}

/**
 * The items shown at a width: those that show from it, in priority order,
 * less `dropped` from the end. The fallback raises `dropped` while the line
 * does not fit; the first item (the affiliate) is never dropped.
 */
export function itemsAtWidth(figures: TrustFigures, width: number, dropped = 0): TrustItem[] {
  const fit = trustItems(figures).filter((i) => width >= i.from)
  return fit.slice(0, Math.max(1, fit.length - Math.max(0, dropped)))
}
