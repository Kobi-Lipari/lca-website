// src/areas/workspace/reportCsv.ts
//
// The rating report as one CSV for a director's own spreadsheet. Moved from
// src/pages/TournamentManagePage.tsx; it writes each total as the plain number
// US Chess reads, never with a half sign.
import type { ApiRatingReport } from '@/lib/api'
import { defuseFormula } from '@domain/csv/formula'

export function buildReportCsv(report: ApiRatingReport): string {
  const rounds = report.tournament.rounds
  const header = ['Section', 'Pairing#', 'Name', 'USCF ID', 'Pre-Rating', 'Total']
  for (let r = 1; r <= rounds; r++) {
    header.push(`Rd${r}`, `Rd${r} Opp`, `Rd${r} Color`)
  }
  const esc = (v: string | number | null) => {
    const s = v == null ? '' : String(v)
    // A line break is quoted too: unquoted, a name holding one would end its row and start another, whose first cell
    // a spreadsheet could read as a formula past defuseFormula, which looks at a cell's first character alone.
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const lines = [header.join(',')]
  for (const section of report.sections) {
    for (const p of section.players) {
      const row = [
        esc(defuseFormula(section.name)), p.pairingNum, esc(defuseFormula(p.name)), esc(defuseFormula(p.uscfId ?? '')),
        p.preRating ?? '', p.score,
      ]
      for (let r = 1; r <= rounds; r++) {
        const entry = p.rounds.find((x) => x.round === r)
        row.push(entry?.code ?? 'U', entry?.opponentPairingNum ?? '', entry?.color ?? '')
      }
      lines.push(row.join(','))
    }
  }
  return lines.join('\n')
}
