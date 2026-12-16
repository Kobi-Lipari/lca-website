// src/lib/pager.ts
//
// The arithmetic behind numbered pages (src/components/Pager.tsx): how many pages a count fills, which page numbers
// the links show with long runs shortened, the line that says which rows are shown, and the page number kept in the
// address as ?page=N.

/** The key the page number is kept under in the address. */
export const PAGE_PARAM = 'page'

/** How many pages `total` rows fill at `size` a page; at least one, so an empty list still has a page 1. */
export function pageCount(total: number, size: number): number {
  if (!(size > 0)) return 1
  return Math.max(1, Math.ceil(Math.max(0, total) / size))
}

/** `page` kept within 1 and `count`. */
export function clampPage(page: number, count: number): number {
  return Math.min(Math.max(1, Math.floor(page) || 1), Math.max(1, count))
}

/** The page the address asks for: a whole number of at least 1, or 1 for anything else. */
export function readPage(params: URLSearchParams): number {
  const raw = params.get(PAGE_PARAM)
  if (raw === null || !/^\d+$/.test(raw.trim())) return 1
  const page = Number(raw.trim())
  return Number.isSafeInteger(page) && page >= 1 ? page : 1
}

/**
 * The address's query with `page` in it, the rest kept. Page 1 is the address with no page at all, so the first page
 * has one address however it was reached.
 */
export function withPage(params: URLSearchParams, page: number): URLSearchParams {
  const next = new URLSearchParams(params)
  if (page <= 1) next.delete(PAGE_PARAM)
  else next.set(PAGE_PARAM, String(Math.floor(page)))
  return next
}

/** A gap in the page numbers, drawn as "…". */
export type PageGap = 'gap'

/**
 * The page numbers the links show for page `current` of `count`: the first and the last, and the current one with
 * `around` on each side; a run of two or more pages between them is shortened to a gap, and a run of one is shown, since
 * a gap would take its place to no gain. 1 … 4 5 6 … 25 for page 5 of 25. With seven pages or fewer (at one page on
 * each side), every page is shown.
 */
export function pageItems(current: number, count: number, around = 1): (number | PageGap)[] {
  const last = Math.max(1, Math.floor(count))
  const page = clampPage(current, last)
  // Few enough pages to show them all in no more links than a shortened run would take.
  if (last <= 2 * around + 5) return Array.from({ length: last }, (_, i) => i + 1)
  // Near either end, the window is held at its full width, so the number of links stays the same as the page moves.
  const width = 2 * around + 1
  let from = Math.max(2, page - around)
  let to = Math.min(last - 1, page + around)
  if (page - around <= 2) to = Math.min(last - 1, Math.max(to, 1 + width))
  if (page + around >= last - 1) from = Math.max(2, Math.min(from, last - width))
  const items: (number | PageGap)[] = [1]
  if (from > 3) items.push('gap')
  else if (from === 3) items.push(2)
  for (let n = from; n <= to; n++) items.push(n)
  if (to < last - 2) items.push('gap')
  else if (to === last - 2) items.push(last - 1)
  if (last > 1) items.push(last)
  return items
}

/** A whole number with its thousands marked, as the site writes counts. */
const number = (n: number) => n.toLocaleString('en-US')

/**
 * The line that says which rows page `page` shows: "Showing 51 to 100 of 1,203 members", or with none, "No members
 * match." `noun` is the plural; one row is "Showing 1 to 1 of 1 member" with `one` given.
 */
export function countLine(page: number, size: number, total: number, noun: string, one = noun): string {
  if (total <= 0) return `No ${noun} match.`
  const first = (clampPage(page, pageCount(total, size)) - 1) * size + 1
  const lastRow = Math.min(total, first + size - 1)
  return `Showing ${number(first)} to ${number(lastRow)} of ${number(total)} ${total === 1 ? one : noun}`
}
