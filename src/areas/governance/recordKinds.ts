// src/areas/governance/recordKinds.ts: the names the Records page gives each kind of record.
import type { RecordKind } from '@domain/governance/records'

export const KIND_NAME: Record<RecordKind, string> = {
  minutes: 'Minutes', treasurer: 'Treasurer’s report', amendments: 'Amendments', bylaws: 'Bylaws', rules: 'Rules',
}

/** The kinds a reader can show alone, by the part of the address that names each (/about/records#treasurer). */
export const KIND_FILTERS = [
  { kind: 'minutes', label: 'Minutes' },
  { kind: 'treasurer', label: 'Treasurer' },
  { kind: 'amendments', label: 'Amendments' },
] as const satisfies readonly { kind: RecordKind; label: string }[]
export type KindFilter = (typeof KIND_FILTERS)[number]['kind']

/** One sheet: a record, or a part of a page that prints with it. */
export const SHEET = 'rounded-xl border bg-card px-4 py-5 shadow-sm sm:px-10 sm:py-9 print:rounded-none print:border-0 print:p-0 print:shadow-none'
