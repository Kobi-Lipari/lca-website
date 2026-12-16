// src/areas/workspace/components/RatingReportStep.tsx
//
// The rating report on screen: each section's players with their total
// written through formatScore (½), while the three files and the CSV keep the
// plain number US Chess reads.
import type { ApiRatingReport } from '@/lib/api'
import { cn } from '@/lib/utils'
import { formatScore } from '@domain/format'

export function RatingReportStep({ report }: { report: ApiRatingReport }) {
  const rounds = Array.from({ length: report.tournament.rounds }, (_, i) => i + 1)
  return (
    <div className="space-y-6">
      {report.sections.map((section) => (
        <div key={section.name}>
          <h3 className="mb-2 text-base font-semibold text-ink">{section.name}</h3>
          <div role="region" aria-label={`${section.name} players`} tabIndex={0} className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{section.name}: the players as the report holds them</caption>
              <thead>
                <tr className="border-b bg-muted/50">
                  <th scope="col" className="px-3 py-2">#</th>
                  <th scope="col" className="px-3 py-2">Name</th>
                  <th scope="col" className="px-3 py-2">US Chess ID</th>
                  <th scope="col" className="px-3 py-2">Rating</th>
                  <th scope="col" className="px-3 py-2">Total</th>
                  {rounds.map((r) => <th key={r} scope="col" className="px-3 py-2">Rd {r}</th>)}
                </tr>
              </thead>
              <tbody>
                {section.players.map((p) => (
                  <tr key={p.pairingNum} className="border-b last:border-0">
                    <td className="px-3 py-2 font-medium">{p.pairingNum}</td>
                    <td className="px-3 py-2">{p.name}</td>
                    <td className={cn('px-3 py-2 font-mono text-xs', !p.uscfId && 'font-semibold text-destructive')}>{p.uscfId ?? 'MISSING'}</td>
                    <td className="px-3 py-2 text-ink-muted">{p.preRating ?? 'unr.'}</td>
                    <td className="px-3 py-2 font-mono font-semibold">{formatScore(p.score)}</td>
                    {rounds.map((r) => {
                      const entry = p.rounds.find((x) => x.round === r)
                      return (
                        <td key={r} className="px-3 py-2 font-mono text-xs">
                          {entry ? `${entry.code}${entry.opponentPairingNum ?? ''}${entry.color ? `/${entry.color}` : ''}` : 'U'}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  )
}
