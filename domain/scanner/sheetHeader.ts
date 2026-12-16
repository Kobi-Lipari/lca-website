// domain/scanner/sheetHeader.ts
//
// What a draft takes from the header the reading copied off the sheet (WS15):
// the result written on it, the round, the board, the ratings and the date,
// each only when the text reads as one plainly. The text itself stays in the
// reading, exactly as written; these are the game's details, which the owner
// can change in Edit game details.

/** A result as the game record and the sheet hold one. */
export type SheetResult = '1-0' | '0-1' | '1/2-1/2'

/** The result written on the sheet, when it reads as one: "1-0", "0-1", "½-½", "1/2-1/2", "0.5-0.5". */
export function sheetResultOf(text: string | null | undefined): SheetResult | null {
  if (!text) return null
  const t = text.replace(/\s+/g, '').replace(/[–—]/g, '-').toLowerCase()
  if (t === '1-0') return '1-0'
  if (t === '0-1') return '0-1'
  if (['½-½', '1/2-1/2', '0.5-0.5', '.5-.5', 'draw'].includes(t)) return '1/2-1/2'
  return null
}

/** A whole number written alone, such as a round, a board or a rating, within its bounds; anything else is null. */
export function wholeNumberOf(text: string | null | undefined, min: number, max: number): number | null {
  if (!text) return null
  const t = text.trim()
  if (!/^\d{1,5}$/.test(t)) return null
  const n = Number(t)
  return n >= min && n <= max ? n : null
}

const pad = (n: number) => String(n).padStart(2, '0')

function realDay(y: number, m: number, d: number): string | null {
  const at = new Date(Date.UTC(y, m - 1, d))
  if (at.getUTCFullYear() !== y || at.getUTCMonth() !== m - 1 || at.getUTCDate() !== d) return null
  return `${y}-${pad(m)}-${pad(d)}`
}

/** The day a sheet's date names, as "2026-10-24", when it is written 2026-10-24, 10/24/2026 or 10/24/26; else null. */
export function playedOnOf(text: string | null | undefined): string | null {
  if (!text) return null
  const t = text.trim()
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t)
  if (iso) return realDay(Number(iso[1]), Number(iso[2]), Number(iso[3]))
  const us = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(t)
  if (us) {
    const year = us[3].length === 2 ? 2000 + Number(us[3]) : Number(us[3])
    return realDay(year, Number(us[1]), Number(us[2]))
  }
  return null
}
