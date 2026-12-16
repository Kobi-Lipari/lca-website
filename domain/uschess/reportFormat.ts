// domain/uschess/reportFormat.ts
//
// The US Chess rating report upload format, as US Chess publishes it on its
// public page "Rating Report Upload File Format (DRAFT VERSION 2C:
// 8/3/2006)" (secure2.uschess.org/TD_Affil/fileformat.php), read with the
// page's September 2025 note: a field described as numeric is written as a
// left-justified, space-filled character field. So every field below is
// type C (character) except the dates, which are type D (YYYYMMDD).
//
// The three field tables, the result codes, the scholastic levels, the
// round limit and the time control shorthand are kept in this one file, so
// a correction to the format is one change here.
//
// The FIDE fields of the section file (S_FIDE, S_F_ARB1, S_F_ARB2 and the
// S_F_RNDnn dates) are left out: the page says they may be omitted for a
// section that is not FIDE rated, and LCA runs no FIDE-rated sections.

/** One field of a dBase table: C is character, D is a date (YYYYMMDD). */
export interface ReportField {
  name: string
  type: 'C' | 'D'
  length: number
}

/** The format named in H_FORMAT. */
export const REPORT_FORMAT = '2C'

/** The most rounds one section may report. */
export const MAX_ROUNDS = 32

/** THEXPORT.DBF: one record for the event. */
export const HEADER_FIELDS: readonly ReportField[] = [
  { name: 'H_FORMAT', type: 'C', length: 5 },
  { name: 'H_PROGRAM', type: 'C', length: 10 },
  { name: 'H_EVENT_ID', type: 'C', length: 12 },
  { name: 'H_NAME', type: 'C', length: 35 },
  { name: 'H_TOT_SECT', type: 'C', length: 2 },
  { name: 'H_BEG_DATE', type: 'D', length: 8 },
  { name: 'H_END_DATE', type: 'D', length: 8 },
  { name: 'H_AFF_ID', type: 'C', length: 8 },
  { name: 'H_CITY', type: 'C', length: 21 },
  { name: 'H_STATE', type: 'C', length: 2 },
  { name: 'H_ZIPCODE', type: 'C', length: 10 },
  { name: 'H_COUNTRY', type: 'C', length: 21 },
  { name: 'H_SENDCROS', type: 'C', length: 1 },
  { name: 'H_CTD_ID', type: 'C', length: 8 },
  { name: 'H_ATD_ID', type: 'C', length: 8 },
  { name: 'H_OTHER_TD', type: 'C', length: 255 },
]

/** TSEXPORT.DBF: one record per section. */
export const SECTION_FIELDS: readonly ReportField[] = [
  { name: 'S_EVENT_ID', type: 'C', length: 12 },
  { name: 'S_SEC_NUM', type: 'C', length: 2 },
  { name: 'S_SEC_NAME', type: 'C', length: 30 },
  { name: 'S_R_SYSTEM', type: 'C', length: 1 },
  { name: 'S_TIMECTL', type: 'C', length: 40 },
  { name: 'S_CTD_ID', type: 'C', length: 8 },
  { name: 'S_ATD_ID', type: 'C', length: 8 },
  { name: 'S_TRN_TYPE', type: 'C', length: 1 },
  { name: 'S_TOT_RNDS', type: 'C', length: 2 },
  { name: 'S_LST_PAIR', type: 'C', length: 4 },
  { name: 'S_BEG_DATE', type: 'D', length: 8 },
  { name: 'S_END_DATE', type: 'D', length: 8 },
  { name: 'S_SCH_LVL', type: 'C', length: 1 },
  { name: 'S_GR_PRIX', type: 'C', length: 1 },
  { name: 'S_GP_PTS', type: 'C', length: 3 },
]

/** Width of each D_RNDnn field. */
export const ROUND_WIDTH = 7

/** The name of the field for a round: 1 is D_RND01, 25 is D_RND25. */
export const roundFieldName = (round: number) => `D_RND${String(round).padStart(2, '0')}`

/** TDEXPORT.DBF: one record per player per section, with one field per round. */
export function detailFields(rounds: number): ReportField[] {
  const fields: ReportField[] = [
    { name: 'D_EVENT_ID', type: 'C', length: 12 },
    { name: 'D_SEC_NUM', type: 'C', length: 2 },
    { name: 'D_PAIR_NUM', type: 'C', length: 4 },
    { name: 'D_MEM_ID', type: 'C', length: 8 },
    { name: 'D_NAME', type: 'C', length: 30 },
    { name: 'D_STATE', type: 'C', length: 2 },
    { name: 'D_RATING', type: 'C', length: 4 },
  ]
  for (let r = 1; r <= rounds; r++) fields.push({ name: roundFieldName(r), type: 'C', length: ROUND_WIDTH })
  return fields
}

/** A round's result letter in the player file. */
export type ResultCode = 'W' | 'D' | 'L' | 'X' | 'Z' | 'F' | 'B' | 'H' | 'U'

export interface ResultCodeRule {
  meaning: string
  /** A played game: it names the opponent and may name the color. */
  ratable: boolean
}

/**
 * The result letters. W, D and L are played games: they name the opponent
 * and may name the color. The rest are not rated: their opponent must be 0
 * and they carry no color.
 */
export const RESULT_CODES: Readonly<Record<ResultCode, ResultCodeRule>> = {
  W: { meaning: 'Win', ratable: true },
  D: { meaning: 'Draw', ratable: true },
  L: { meaning: 'Loss', ratable: true },
  X: { meaning: 'Win by forfeit', ratable: false },
  Z: { meaning: 'Draw by forfeit', ratable: false },
  F: { meaning: 'Loss by forfeit', ratable: false },
  B: { meaning: 'Full point bye', ratable: false },
  H: { meaning: 'Half point bye', ratable: false },
  U: { meaning: 'Not played, no points', ratable: false },
}

export const isRatable = (code: ResultCode) => RESULT_CODES[code].ratable

/**
 * One round as the player file writes it: the result letter, the opponent's
 * pairing number right-aligned in 4 characters, then the color (W or B) for
 * a played game only, padded to 7. A result that is not a played game always
 * names opponent 0 and no color, so a bye is "B   0  ".
 */
export function roundCell(code: ResultCode, opponent: number | null | undefined, color: 'W' | 'B' | null | undefined): string {
  const ratable = isRatable(code)
  const opp = ratable && opponent ? String(opponent) : '0'
  const side = ratable && color ? color : ''
  return `${code}${opp.padStart(4, ' ')}${side}`.padEnd(ROUND_WIDTH, ' ')
}

/** S_SCH_LVL: who played in a section. */
export type ScholasticLevel = 'N' | 'S' | 'P' | 'J'

export const SCHOLASTIC_LEVELS: ReadonlyArray<{ code: ScholasticLevel; label: string }> = [
  { code: 'N', label: 'Non-scholastic' },
  { code: 'S', label: 'Scholastic' },
  { code: 'P', label: 'JTP primary (Pre-K to grade 3)' },
  { code: 'J', label: 'JTP K-12 in school' },
]

export const isScholasticLevel = (v: unknown): v is ScholasticLevel =>
  v === 'N' || v === 'S' || v === 'P' || v === 'J'

// ── Time control shorthand ──────────────────────────────────────────────────

const SEC = String.raw`(?:SECONDS?|SECS?|S)`

/** Takes every match of the patterns out of the text, keeping the numbers they caught. */
function takeAll(text: string, patterns: RegExp[]): { rest: string; found: number[] } {
  let rest = text
  const found: number[] = []
  for (const re of patterns) {
    const global = new RegExp(re.source, 'g')
    for (const m of rest.matchAll(global)) found.push(Number(m[1]))
    rest = rest.replace(global, ' ')
  }
  return { rest, found }
}

const DELAY_PATTERNS = [
  new RegExp(String.raw`\bDELAY (?:OF )?(\d{1,3})(?: ?${SEC})?\b`),
  new RegExp(String.raw`\b(\d{1,3}) ?${SEC} ?-? ?DELAY\b`),
  new RegExp(String.raw`(?:[;,]|\s) ?D ?\/? ?(\d{1,3})(?: ?${SEC})?(?: ?DELAY)?\b`),
]

const INCREMENT_PATTERNS = [
  new RegExp(String.raw`\+ ?(\d{1,3})(?: ?${SEC})?(?: ?(?:INCREMENT|INC|BONUS|I))?\b`),
  new RegExp(String.raw`\b(?:INCREMENT|INC|BONUS) (?:OF )?(\d{1,3})(?: ?${SEC})?\b`),
  new RegExp(String.raw`\b(\d{1,3}) ?${SEC} ?-? ?(?:INCREMENT|INC|BONUS)\b`),
  /\bINC(\d{1,3})\b/,
]

/** Words that may sit around a time control and say nothing about it. */
const FILLER = /\b(?:WITH|A|AN|AND|EACH|PER|MOVE|PLAYER|SIDE|FOR|ON|THE|CLOCK|TIME|CONTROL|MINUTES?|MINS?|M)\b/g

/**
 * A time control in US Chess shorthand, with the delay or increment always
 * stated: "G/90;d5", "G/60+30", "40/90, SD/30;d5". A control that names no
 * delay or increment gets ";d0". Words are read too: "Game in 60, 5 second
 * delay" is "G/60;d5". Text that cannot be read gives null, and so does a
 * control that names both a delay and an increment.
 */
export function uschessTimeControl(text: string | null | undefined): string | null {
  if (!text || !text.trim()) return null
  const start = ` ${text.toUpperCase().replace(/\s+/g, ' ').trim()} `
    .replace(/\bPLUS\b/g, '+')
    .replace(/\bSUDDEN DEATH\b ?(?:IN\b ?)?\/? ?/g, 'SD/')
    .replace(/\bGAME\b ?(?:IN\b ?|\/ ?)?/g, 'G/')
    .replace(/\bNO (?:DELAY|INCREMENT|INC)\b/g, ' ')

  const delays = takeAll(start, DELAY_PATTERNS)
  const increments = takeAll(delays.rest, INCREMENT_PATTERNS)
  let t = increments.rest
  // A delay or increment word left over was not understood.
  if (/\b(?:DELAY|INCREMENT|INC|BONUS)\b|\+/.test(t)) return null
  if (delays.found.length > 0 && increments.found.some((n) => n > 0)) return null
  const delay = delays.found.length > 0 ? delays.found[delays.found.length - 1] : 0
  const increment = increments.found.length > 0 ? increments.found[increments.found.length - 1] : 0
  const tail = increment > 0 ? `+${increment}` : `;d${delay}`

  // Two periods: "40/90, SD/30", "40/120 then G/30".
  const twoPeriods = /\b(\d{1,3}) ?\/ ?(\d{1,3})\b[^0-9/]*?\b(?:SD|G) ?\/ ?(\d{1,3})\b/.exec(t)
  if (twoPeriods) {
    const [moves, minutes, rest] = twoPeriods.slice(1).map(Number)
    if (!moves || !minutes || !rest) return null
    return `${moves}/${minutes}, SD/${rest}${tail}`
  }
  // One period: "G/60", "G60", "SD/30"; or a bare number of minutes, once
  // the delay or increment is taken out ("90+30").
  const single = /\b(?:G|SD) ?\/? ?(\d{1,3})\b/.exec(t)
  t = t.replace(/[;,.]/g, ' ').replace(FILLER, ' ')
  const bare = /^ *(\d{1,3}) *$/.exec(t)
  const minutes = Number((single ?? bare)?.[1] ?? NaN)
  if (!Number.isFinite(minutes) || minutes <= 0) return null
  return `G/${minutes}${tail}`
}
