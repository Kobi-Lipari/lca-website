// src/areas/events/uschessUpload.ts
//
// The three files US Chess takes for a rating report upload, built in the
// browser from the site's rating report:
//
//   THEXPORT.DBF  one record for the event (header)
//   TSEXPORT.DBF  one record per section
//   TDEXPORT.DBF  one record per player per section, with every round
//
// They are dBase III tables in US Chess's published "2C" upload format. The
// field tables, result letters, scholastic levels and time control shorthand
// live in domain/uschess/reportFormat.ts, so a correction to the format is a
// change there; this file only fills the tables in and writes the bytes.

import type { ApiRatingReport } from '@/lib/api'
import {
  HEADER_FIELDS, MAX_ROUNDS, REPORT_FORMAT, SECTION_FIELDS, detailFields, isScholasticLevel, roundCell,
  roundFieldName, uschessTimeControl, type ScholasticLevel,
} from '@domain/uschess/reportFormat'

export { roundCell } from '@domain/uschess/reportFormat'

// ── dBase III writer ─────────────────────────────────────────────────────────

// The 2C layout uses only C and D fields; N is kept so the writer stays a
// general dBase III writer.
export type DbfType = 'C' | 'N' | 'D'
export interface DbfField { name: string; type: DbfType; length: number; decimals?: number }
export type DbfValue = string | number | null | undefined

const ascii = (s: string) =>
  // dBase files are single-byte text: drop accents and anything non-ASCII.
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]/g, '')

function cell(field: DbfField, value: DbfValue): string {
  if (field.type === 'N') {
    if (value === null || value === undefined || value === '' || Number.isNaN(Number(value))) return ' '.repeat(field.length)
    const text = Number(value).toFixed(field.decimals ?? 0)
    return text.length > field.length ? '9'.repeat(field.length) : text.padStart(field.length, ' ')
  }
  if (field.type === 'D') {
    const d = String(value ?? '').replace(/[^0-9]/g, '').slice(0, 8)
    return d.length === 8 ? d : ' '.repeat(8)
  }
  return ascii(String(value ?? '')).slice(0, field.length).padEnd(field.length, ' ')
}

/** A dBase III (.dbf) file with the given fields and rows. */
export function writeDbf(fields: DbfField[], rows: Array<Record<string, DbfValue>>, today = new Date()): Uint8Array {
  for (const f of fields) {
    if (f.name.length > 10) throw new Error(`DBF field name too long: ${f.name}`)
    if (f.type === 'D' && f.length !== 8) throw new Error(`Date field ${f.name} must be 8 wide`)
  }
  const headerLength = 32 + fields.length * 32 + 1
  const recordLength = 1 + fields.reduce((n, f) => n + f.length, 0)
  const out = new Uint8Array(headerLength + rows.length * recordLength + 1)
  const view = new DataView(out.buffer)

  out[0] = 0x03 // dBase III, no memo
  out[1] = today.getFullYear() - 1900
  out[2] = today.getMonth() + 1
  out[3] = today.getDate()
  view.setUint32(4, rows.length, true)
  view.setUint16(8, headerLength, true)
  view.setUint16(10, recordLength, true)

  fields.forEach((f, i) => {
    const at = 32 + i * 32
    for (let c = 0; c < f.name.length; c++) out[at + c] = f.name.charCodeAt(c)
    out[at + 11] = f.type.charCodeAt(0)
    out[at + 16] = f.length
    out[at + 17] = f.decimals ?? 0
  })
  out[headerLength - 1] = 0x0d

  rows.forEach((row, r) => {
    let at = headerLength + r * recordLength
    out[at++] = 0x20 // not deleted
    for (const f of fields) {
      const text = cell(f, row[f.name])
      for (let c = 0; c < f.length; c++) out[at++] = text.charCodeAt(c)
    }
  })
  out[out.length - 1] = 0x1a
  return out
}

/** Read a .dbf back with every value exactly as stored, spaces and all. For byte tests. */
export function readDbfRaw(bytes: Uint8Array): { fields: DbfField[]; rows: Array<Record<string, string>> } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const count = view.getUint32(4, true)
  const headerLength = view.getUint16(8, true)
  const recordLength = view.getUint16(10, true)
  const fields: DbfField[] = []
  for (let at = 32; bytes[at] !== 0x0d; at += 32) {
    let name = ''
    for (let c = 0; c < 11 && bytes[at + c]; c++) name += String.fromCharCode(bytes[at + c])
    fields.push({ name, type: String.fromCharCode(bytes[at + 11]) as DbfType, length: bytes[at + 16], decimals: bytes[at + 17] })
  }
  const rows: Array<Record<string, string>> = []
  for (let r = 0; r < count; r++) {
    let at = headerLength + r * recordLength + 1
    const row: Record<string, string> = {}
    for (const f of fields) {
      let text = ''
      for (let c = 0; c < f.length; c++) text += String.fromCharCode(bytes[at + c])
      row[f.name] = text
      at += f.length
    }
    rows.push(row)
  }
  return { fields, rows }
}

/** Read a .dbf back (field list and rows as trimmed strings). For tests and for checking a file by eye. */
export function readDbf(bytes: Uint8Array): { fields: DbfField[]; rows: Array<Record<string, string>> } {
  const { fields, rows } = readDbfRaw(bytes)
  return {
    fields,
    rows: rows.map((row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v.trim()]))),
  }
}

// ── What the director fills in once ──────────────────────────────────────────

/** US Chess rating system for a section: Regular, Quick, Dual (both), Blitz. */
export type RatingSystem = 'R' | 'Q' | 'D' | 'B'

/** The rating system in words, as the card shows it. */
export const RATING_SYSTEM_WORDS: Record<RatingSystem, string> = {
  R: 'Regular',
  D: 'Dual (regular and quick)',
  Q: 'Quick',
  B: 'Blitz',
}

/** What the director sets for one section. */
export interface SectionUploadSettings {
  /** The section's time control, in US Chess shorthand once it can be read. */
  timeControl: string
  /** S_SCH_LVL: who played in the section. */
  players: ScholasticLevel
}

export interface UploadSettings {
  affiliateId: string
  chiefTdId: string
  assistantTdId: string
  /** Any further assistant TDs' USCF IDs, separated by commas. */
  otherTdIds: string
  city: string
  state: string
  zip: string
  sections: Record<string, SectionUploadSettings>
}

/** The name the files give for the program that made them (H_PROGRAM, 10 characters at most). */
export const PROGRAM_NAME = 'LCA SITE'

/**
 * The US Chess rating system a time control falls under. Total time is the
 * base minutes plus the increment or delay in seconds (each second counts
 * as a minute): over 65 is regular, 30 to 65 dual (regular and quick), over
 * 10 and under 30 quick, 10 or under blitz.
 */
export function ratingSystemFor(timeControl: string | null | undefined): RatingSystem {
  const tc = (timeControl ?? '').toUpperCase()
  const base = /G(?:AME IN)?\s*\/?\s*(\d+)/.exec(tc) ?? /SD\s*\/\s*(\d+)/.exec(tc)
  const extra = /[+;,]\s*(?:INC\s*|D(?:ELAY)?\s*)?(\d+)/.exec(tc.replace(/G(?:AME IN)?\s*\/?\s*\d+/, '')) ?? /\bD(\d+)\b/.exec(tc)
  const moves = /^\s*(\d+)\s*\/\s*(\d+)/.exec(tc)
  let total = base ? Number(base[1]) + (extra ? Number(extra[1]) : 0) : NaN
  // "40/90, SD/30" and similar: a primary control means a long game.
  if (moves) total = Math.max(Number.isNaN(total) ? 0 : total, Number(moves[2]) + (base ? Number(base[1]) : 0))
  if (Number.isNaN(total)) return 'R'
  if (total > 65) return 'R'
  if (total >= 30) return 'D'
  if (total > 10) return 'Q'
  return 'B'
}

/** A section's rating system, read from the time control set for it. */
export const sectionRatingSystem = (sec: SectionUploadSettings | undefined): RatingSystem =>
  ratingSystemFor(uschessTimeControl(sec?.timeControl) ?? sec?.timeControl)

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

type ReportSection = ApiRatingReport['sections'][number]

/** A section's time control before the director changes it: its own, else the event's, in shorthand when it can be read. */
function defaultTimeControl(sec: ReportSection, report: ApiRatingReport): string {
  const raw = (sec.timeControl ?? report.tournament.timeControl ?? '').trim()
  return uschessTimeControl(raw) ?? raw
}

/**
 * The details as saved on the event, with the gaps filled in. Settings
 * saved before the 2C format (a scholastic tick for the event, a rating
 * system and crosstable choice per section) still load: the tick becomes
 * Scholastic for every section, and the rest is no longer asked.
 */
export function defaultSettings(report: ApiRatingReport): UploadSettings {
  const raw = report.upload?.settings
  const saved = isRecord(raw) ? raw : {}
  const text = (key: string): string | undefined => (typeof saved[key] === 'string' ? saved[key] as string : undefined)
  const s = report.upload?.suggested
  const savedSections = isRecord(saved.sections) ? saved.sections : {}
  const sections: UploadSettings['sections'] = {}
  for (const sec of report.sections) {
    const was = isRecord(savedSections[sec.name]) ? savedSections[sec.name] as Record<string, unknown> : {}
    const gradeLimited = sec.gradeMin != null || sec.gradeMax != null
    sections[sec.name] = {
      timeControl: typeof was.timeControl === 'string' ? was.timeControl : defaultTimeControl(sec, report),
      players: isScholasticLevel(was.players) ? was.players
        : saved.scholastic === true || gradeLimited ? 'S' : 'N',
    }
  }
  return {
    affiliateId: text('affiliateId') ?? '',
    chiefTdId: text('chiefTdId') || s?.chiefTdId || '',
    assistantTdId: text('assistantTdId') ?? s?.assistantTdId ?? '',
    otherTdIds: text('otherTdIds') ?? s?.otherTdIds ?? '',
    city: text('city') || s?.city || '',
    state: text('state') || s?.state || 'LA',
    zip: text('zip') || s?.zip || '',
    sections,
  }
}

/** The most rounds any player in the report has, or the event's own count if more. */
export function reportRounds(report: ApiRatingReport): number {
  let n = report.tournament.rounds
  for (const sec of report.sections) for (const p of sec.players) for (const r of p.rounds) n = Math.max(n, r.round)
  return n
}

const ID8 = /^\d{8}$/
const splitIds = (text: string) => text.split(',').map((x) => x.trim()).filter((x) => x !== '')

/** What stops the files being made, in plain words. */
export function settingsProblems(s: UploadSettings, report: ApiRatingReport): string[] {
  const out: string[] = []
  if (!/^[A-Z]\d{7}$/i.test(s.affiliateId.trim())) out.push('Affiliate ID: a letter and 7 digits, like A1234567.')
  if (!ID8.test(s.chiefTdId.trim())) out.push("Chief TD's US Chess ID: 8 digits.")
  if (s.assistantTdId.trim() && !ID8.test(s.assistantTdId.trim())) out.push("Assistant TD's US Chess ID: 8 digits, or leave it blank.")
  const others = s.otherTdIds.trim()
  if (others && !(/^[\d,\s]*$/.test(others) && splitIds(others).every((id) => ID8.test(id)))) {
    out.push("Other assistant TDs' US Chess IDs: 8 digits each, separated by commas, or leave it blank.")
  }
  if (!s.city.trim()) out.push('City: fill it in.')
  if (!/^[A-Z]{2}$/i.test(s.state.trim())) out.push('State: two letters, like LA.')
  if (!/^\d{5}(-\d{4})?$/.test(s.zip.trim())) out.push('ZIP: 5 digits, like 70065.')
  for (const sec of report.sections) {
    const tc = (s.sections[sec.name]?.timeControl ?? '').trim()
    if (!tc) {
      out.push(`${sec.name}: the time control is blank. Write it like G/90;d5 (90 minutes each, with a 5 second delay).`)
    } else if (!uschessTimeControl(tc)) {
      out.push(`${sec.name}: the time control "${tc}" cannot be read. Write it like G/90;d5 (90 minutes each, with a 5 second delay) or G/60+30 (60 minutes each, plus 30 seconds a move).`)
    }
  }
  const rounds = reportRounds(report)
  if (rounds > MAX_ROUNDS) out.push(`This event has ${rounds} rounds. US Chess takes at most ${MAX_ROUNDS} rounds in one upload.`)
  return out
}

/**
 * Things to check that do not stop the files being made: the server's
 * warnings, then names the files have to shorten.
 */
export function uploadWarnings(report: ApiRatingReport): string[] {
  const out = [...(report.warnings ?? [])]
  const cut = (field: string) => HEADER_FIELDS.concat(SECTION_FIELDS).find((f) => f.name === field)?.length ?? 0
  const name = ascii(report.tournament.name)
  if (name.length > cut('H_NAME')) {
    out.push(`The event name is longer than ${cut('H_NAME')} characters, so the files shorten it to "${name.slice(0, cut('H_NAME')).trim()}".`)
  }
  for (const sec of report.sections) {
    const sn = ascii(sec.name)
    if (sn.length > cut('S_SEC_NAME')) {
      out.push(`The section name "${sec.name}" is longer than ${cut('S_SEC_NAME')} characters, so the files shorten it to "${sn.slice(0, cut('S_SEC_NAME')).trim()}".`)
    }
  }
  return out
}

// ── The layout (domain/uschess/reportFormat.ts) ──────────────────────────────

export const HEADER_LAYOUT: DbfField[] = HEADER_FIELDS.map((f) => ({ ...f }))
export const SECTION_LAYOUT: DbfField[] = SECTION_FIELDS.map((f) => ({ ...f }))
export const detailLayout = (rounds: number): DbfField[] => detailFields(rounds)

/** "Jane Q. Smith" to "SMITH, JANE Q", the way US Chess lists names. */
export function uschessName(fullName: string): string {
  const parts = ascii(fullName).replace(/[.]/g, '').trim().split(/\s+/)
  if (parts.length < 2) return parts.join(' ').toUpperCase()
  const suffix = /^(JR|SR|II|III|IV)$/i.test(parts[parts.length - 1]) ? parts.pop() : null
  const last = parts.pop() as string
  return `${last}${suffix ? ` ${suffix}` : ''}, ${parts.join(' ')}`.toUpperCase()
}

const ymd = (d: string) => String(d ?? '').slice(0, 10).replace(/-/g, '')

export interface UploadFiles { thexport: Uint8Array; tsexport: Uint8Array; tdexport: Uint8Array }

/**
 * The three files. Every value is written as text, left-justified and
 * space-filled. The dBase header's date is `today`, so the same report,
 * settings and date always give the same bytes.
 */
export function buildUploadFiles(report: ApiRatingReport, s: UploadSettings, today = new Date()): UploadFiles {
  const t = report.tournament
  const rounds = reportRounds(report)
  if (rounds > MAX_ROUNDS) {
    throw new Error(`This event has ${rounds} rounds. US Chess takes at most ${MAX_ROUNDS} rounds in one upload.`)
  }
  const up = (v: string) => v.trim().toUpperCase()
  const begin = ymd(t.startDate)
  const end = ymd(t.endDate || t.startDate)

  const header = writeDbf(HEADER_LAYOUT, [{
    H_FORMAT: REPORT_FORMAT,
    H_PROGRAM: PROGRAM_NAME,
    H_EVENT_ID: '',
    H_NAME: t.name,
    H_TOT_SECT: String(report.sections.length),
    H_BEG_DATE: begin,
    H_END_DATE: end,
    H_AFF_ID: up(s.affiliateId),
    H_CITY: s.city.trim(),
    H_STATE: up(s.state),
    H_ZIPCODE: s.zip.trim(),
    H_COUNTRY: 'USA',
    H_SENDCROS: 'N',
    H_CTD_ID: s.chiefTdId.trim(),
    H_ATD_ID: s.assistantTdId.trim(),
    H_OTHER_TD: splitIds(s.otherTdIds).join(','),
  }], today)

  const sections = writeDbf(SECTION_LAYOUT, report.sections.map((sec, i) => {
    const set = s.sections[sec.name]
    const tc = uschessTimeControl(set?.timeControl) ?? (set?.timeControl ?? '').trim()
    return {
      S_EVENT_ID: '',
      S_SEC_NUM: String(i + 1),
      S_SEC_NAME: sec.name,
      S_R_SYSTEM: ratingSystemFor(tc),
      S_TIMECTL: tc,
      S_CTD_ID: s.chiefTdId.trim(),
      S_ATD_ID: s.assistantTdId.trim(),
      S_TRN_TYPE: 'S', // Swiss
      S_TOT_RNDS: String(rounds),
      S_LST_PAIR: String(sec.players.reduce((m, p) => Math.max(m, p.pairingNum), 0)),
      S_BEG_DATE: begin,
      S_END_DATE: end,
      S_SCH_LVL: set?.players ?? 'N',
      // LCA runs no Grand Prix events.
      S_GR_PRIX: 'N',
      S_GP_PTS: '0',
    }
  }), today)

  const details = writeDbf(detailLayout(rounds), report.sections.flatMap((sec, i) => sec.players.map((p) => {
    const row: Record<string, DbfValue> = {
      D_EVENT_ID: '',
      D_SEC_NUM: String(i + 1),
      D_PAIR_NUM: String(p.pairingNum),
      D_MEM_ID: p.uscfId ?? '',
      D_NAME: uschessName(p.name),
      // The player's own state, blank when US Chess has none on file.
      D_STATE: p.state ?? '',
      D_RATING: String(p.preRating ?? 0),
    }
    for (let r = 1; r <= rounds; r++) {
      const e = p.rounds.find((x) => x.round === r)
      row[roundFieldName(r)] = e ? roundCell(e.code, e.opponentPairingNum, e.color) : roundCell('U', null, null)
    }
    return row
  })), today)

  return { thexport: header, tsexport: sections, tdexport: details }
}

// ── One download: a plain (uncompressed) zip of the three files ──────────────

// Marked pure, so a page that imports the events area for something else (the
// tournament page takes the grade ticks from it) does not load this file too.
const CRC_TABLE = /* @__PURE__ */ (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export function zipFiles(files: Array<{ name: string; data: Uint8Array }>): Uint8Array {
  const chunks: Uint8Array[] = []
  const central: Uint8Array[] = []
  let offset = 0
  for (const f of files) {
    const name = new TextEncoder().encode(f.name)
    const crc = crc32(f.data)
    const local = new Uint8Array(30 + name.length)
    const lv = new DataView(local.buffer)
    lv.setUint32(0, 0x04034b50, true)
    lv.setUint16(4, 20, true)
    lv.setUint32(14, crc, true)
    lv.setUint32(18, f.data.length, true)
    lv.setUint32(22, f.data.length, true)
    lv.setUint16(26, name.length, true)
    local.set(name, 30)
    chunks.push(local, f.data)

    const dir = new Uint8Array(46 + name.length)
    const dv = new DataView(dir.buffer)
    dv.setUint32(0, 0x02014b50, true)
    dv.setUint16(4, 20, true)
    dv.setUint16(6, 20, true)
    dv.setUint32(16, crc, true)
    dv.setUint32(20, f.data.length, true)
    dv.setUint32(24, f.data.length, true)
    dv.setUint16(28, name.length, true)
    dv.setUint32(42, offset, true)
    dir.set(name, 46)
    central.push(dir)
    offset += local.length + f.data.length
  }
  const dirSize = central.reduce((n, c) => n + c.length, 0)
  const end = new Uint8Array(22)
  const ev = new DataView(end.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(8, files.length, true)
  ev.setUint16(10, files.length, true)
  ev.setUint32(12, dirSize, true)
  ev.setUint32(16, offset, true)
  const all = [...chunks, ...central, end]
  const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0))
  let at = 0
  for (const c of all) { out.set(c, at); at += c.length }
  return out
}
