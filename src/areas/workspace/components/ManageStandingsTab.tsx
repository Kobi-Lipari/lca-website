// src/areas/workspace/components/ManageStandingsTab.tsx
//
// The Standings tab of the manage page: the finish bar, the standings or the
// crosstable with each section's prize winners, and the US Chess rating
// report. Moved whole from src/pages/TournamentManagePage.tsx, which now
// passes its state in; nothing about what it draws or does has changed.
import { Download, FileText } from 'lucide-react'

import { Button } from '@/components/ui/button'
import type {
  ApiPrizeAward, ApiRatingReport, ApiSectionDraft, ApiStanding, ApiTournamentDetail, ApiTournamentGame,
} from '@/lib/api'
import { cn } from '@/lib/utils'
import { Crosstable, StandingsTable } from '@/areas/live'
import { PrizeWinners, UsChessUploadPanel } from '@/areas/events'

const goldButtonClass = 'bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90'

export function ManageStandingsTab({
  tournament, tournamentId: id, viewOnly, sections, games, standings, prizes, standingsView, onStandingsView,
  savingStatus, onSetStatus, isRated, report, reportLoading, onLoadReport, onDownloadCsv,
}: {
  tournament: ApiTournamentDetail | null
  tournamentId: string | undefined
  viewOnly: boolean
  sections: ApiSectionDraft[]
  games: ApiTournamentGame[]
  standings: ApiStanding[]
  prizes: ApiPrizeAward[]
  standingsView: 'standings' | 'crosstable'
  onStandingsView: (view: 'standings' | 'crosstable') => void
  savingStatus: boolean
  onSetStatus: (status: 'active' | 'completed') => void
  isRated: boolean
  report: ApiRatingReport | null
  reportLoading: boolean
  onLoadReport: () => void
  onDownloadCsv: () => void
}) {
  return (
    <>
      {tournament && !viewOnly && (() => {
        const pendingCount = games.filter((g) => g.result === 'pending').length
        // Sections that have boards. One with no players is never paired, and must not keep the event "in progress".
        const played = sections.filter((sec) => games.some((g) => g.section === sec.name))
        const nothingPaired = games.length === 0
        const roundsDone = !nothingPaired && played.every((sec) =>
          games.some((g) => g.section === sec.name && g.round >= tournament.rounds))
        const finished = tournament.status === 'completed'
        return (
          <div className={cn('flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4',
            finished ? 'border-ok-200 bg-ok-50' : 'bg-card')}>
            <div className="text-sm">
              <p className="font-semibold text-ink">
                {finished ? 'This event is finished' : nothingPaired ? 'Not started yet' : roundsDone && pendingCount === 0 ? 'All rounds are in' : 'Event in progress'}
              </p>
              <p className="text-muted-foreground">
                {finished
                  ? 'The public page shows final standings. Reopen it if a result needs correcting.'
                  : nothingPaired
                    ? 'No round has been paired. Pair round 1 on the Rounds tab.'
                    : pendingCount > 0
                      ? `${pendingCount} result${pendingCount === 1 ? '' : 's'} still to enter.`
                      : roundsDone
                        ? 'Finish the event to show final standings and close it out.'
                        : 'Every result so far is in. Pair the next round on the Rounds tab, or finish the event early.'}
              </p>
            </div>
            <Button type="button" variant={finished ? 'outline' : 'default'} size="sm"
              className={finished ? '' : goldButtonClass}
              disabled={savingStatus || (!finished && (pendingCount > 0 || nothingPaired))}
              onClick={() => onSetStatus(finished ? 'active' : 'completed')}>
              {finished ? 'Reopen event' : 'Finish event'}
            </Button>
          </div>
        )
      })()}
      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-ink">Standings</h2>
          {standings.length > 0 && (
            <div className="inline-flex rounded-lg border p-0.5 text-sm" role="tablist" aria-label="Standings view">
              {(['standings', 'crosstable'] as const).map((v) => (
                <button key={v} type="button" role="tab" aria-selected={standingsView === v} onClick={() => onStandingsView(v)}
                  className={standingsView === v ? 'rounded-md bg-brand-navy px-3 py-1 font-medium text-white' : 'rounded-md px-3 py-1 text-muted-foreground hover:text-ink'}>
                  {v === 'standings' ? 'Standings' : 'Crosstable'}
                </button>
              ))}
            </div>
          )}
        </div>
        {standings.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">Standings appear once results are recorded.</p>
        ) : (
          <div className="mt-4">
            {sections.map((sec) => (
              <div key={sec.name}>
                <PrizeWinners
                  prizes={prizes}
                  standings={standings}
                  sectionName={sec.name}
                  note={tournament?.status === 'completed'
                    ? 'Shown on the public page.'
                    : 'Provisional: updates as results come in, and goes on the public page when you finish the event.'}
                />
                {standingsView === 'standings'
                  ? <StandingsTable standings={standings} sectionName={sec.name} showHeading={sections.length > 1} />
                  : <Crosstable standings={standings} pairings={games} sectionName={sec.name} rounds={tournament?.rounds ?? 0} showHeading={sections.length > 1} />}
              </div>
            ))}
            {sections.every((s) => !s.prizes) && (
              <p className="text-xs text-muted-foreground">
                Set prizes on the Details tab (Sections, Prizes column) and the winners are worked out here, with ties split the US Chess way.
              </p>
            )}
          </div>
        )}
      </div>

      {/* US Chess rating report */}
      {isRated && (
        <div className="rounded-xl border bg-card p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileText className="size-5 text-gold-ink" />
              <h2 className="text-lg font-bold text-ink">US Chess rating report</h2>
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" disabled={reportLoading} onClick={onLoadReport}>
                {reportLoading ? 'Loading…' : report ? 'Refresh report' : 'View report'}
              </Button>
              {report && (
                <Button type="button" variant="outline" size="sm" onClick={onDownloadCsv}>
                  <Download className="mr-1 size-3.5" />Download CSV
                </Button>
              )}
            </div>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Submit at uschess.org → your affiliate dashboard → Tournament Rating Reports → New Event.
            Upload the three files made below, or choose Start Blank and key in each section from the
            table. Only affiliate-authorized certified TDs can submit.
          </p>

          {report && (
            <div className="mt-4 space-y-6">
              {id && <UsChessUploadPanel key={JSON.stringify(report.upload?.settings ?? null)} tournamentId={id} report={report} canEdit={!viewOnly} />}
              {report.validationErrors.length > 0 && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                  <p className="font-semibold">Fix these before submitting to US Chess:</p>
                  <ul className="mt-1 list-disc pl-5">
                    {report.validationErrors.map((e, i) => <li key={i}>{e}</li>)}
                  </ul>
                </div>
              )}
              {report.sections.map((section) => (
                <div key={section.name}>
                  <h3 className="mb-2 text-base font-semibold text-ink">{section.name}</h3>
                  <div className="overflow-x-auto rounded-lg border">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b bg-muted/50">
                          <th className="px-3 py-2">#</th>
                          <th className="px-3 py-2">Name</th>
                          <th className="px-3 py-2">US Chess ID</th>
                          <th className="px-3 py-2">Rating</th>
                          <th className="px-3 py-2">Total</th>
                          {Array.from({ length: report.tournament.rounds }, (_, i) => i + 1).map((r) => (
                            <th key={r} className="px-3 py-2">Rd {r}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {section.players.map((p) => (
                          <tr key={p.pairingNum} className="border-b last:border-0">
                            <td className="px-3 py-2 font-medium">{p.pairingNum}</td>
                            <td className="px-3 py-2">{p.name}</td>
                            <td className={cn('px-3 py-2 font-mono text-xs', !p.uscfId && 'text-destructive font-semibold')}>
                              {p.uscfId ?? 'MISSING'}
                            </td>
                            <td className="px-3 py-2 text-muted-foreground">{p.preRating ?? 'unr.'}</td>
                            <td className="px-3 py-2 font-semibold">
                              {p.score % 1 === 0 ? p.score : p.score.toFixed(1)}
                            </td>
                            {Array.from({ length: report.tournament.rounds }, (_, i) => i + 1).map((r) => {
                              const entry = p.rounds.find((x) => x.round === r)
                              return (
                                <td key={r} className="px-3 py-2 font-mono text-xs">
                                  {entry
                                    ? `${entry.code}${entry.opponentPairingNum ?? ''}${entry.color ? `/${entry.color}` : ''}`
                                    : 'U'}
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
          )}
        </div>
      )}
    </>
  )
}
