// src/areas/governance/aboutHistory.ts
//
// The dated items of the About page's history strip, worked out from the
// champion rows the site already reads. Every year and count here is computed
// from the rows; an item whose fact the rows cannot show is left out.
import { FOUNDED_YEAR } from '@/components/home/trustFigures'

export interface HistoryRow {
  year: number
  kind: 'state' | 'scholastic'
}

export interface HistoryItem {
  /** The date shown above the sentence. */
  year: number
  text: string
}

/** The latest year, and how many years in a row up to it, each with a state champion on file. */
export function unbrokenRun(stateYears: ReadonlySet<number>): { from: number; to: number; count: number } | null {
  if (stateYears.size === 0) return null
  const to = Math.max(...stateYears)
  let from = to
  while (stateYears.has(from - 1)) from -= 1
  return { from, to, count: to - from + 1 }
}

export function historyItems(rows: ReadonlyArray<HistoryRow> | null | undefined): HistoryItem[] {
  if (!rows) return []
  const stateYears = new Set(rows.filter((r) => r.kind === 'state').map((r) => r.year))
  const run = unbrokenRun(stateYears)
  if (!run) return []
  const first = Math.min(...stateYears)
  const items: HistoryItem[] = [
    {
      year: first,
      text: String(first) === FOUNDED_YEAR
        ? `Our story starts in ${first}, the year of the first state champion on file.`
        : `The first state champion on file is from ${first}.`,
    },
  ]
  if (run.from > first && run.count > 1) {
    items.push({ year: run.from, text: `From here on every year has a champion on file, ${run.count} years in a row.` })
  }
  const scholastic = rows.filter((r) => r.kind === 'scholastic').map((r) => r.year)
  if (scholastic.length > 0) {
    items.push({ year: Math.min(...scholastic), text: 'Young players join the honor roll: scholastic champions are kept from this year.' })
  }
  if (run.to > first) {
    items.push({ year: run.to, text: `And the honor roll is still growing: the ${run.to} state champion is the newest.` })
  }
  return items.sort((a, b) => a.year - b.year)
}
