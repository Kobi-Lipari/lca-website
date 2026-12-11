// src/areas/workspace/components/RoundStage.tsx
//
// A round's stage: its counts in words above the board list and the results
// entry. A result is saved as soon as it is entered and the public pages show
// it as it stands today; the reported-results queue waits for player reports
// (WS07), so nothing here pretends to hold one.
import { ResultsEntry } from '@/areas/live'
import type { ApiTournamentGame } from '@/lib/api'
import { FEATURES } from '@/lib/features'
import { roundCount } from '../consoleState'
import { PublishRoundControl } from './PublishRoundControl'

export function RoundStage({ round, tournamentId, games, sections, canEdit, savedGameId, waitingGames, waitingNotes, keyboard, onResult, onSwap }: {
  round: number
  tournamentId: string
  games: ApiTournamentGame[]
  sections: string[]
  canEdit: boolean
  savedGameId: string | null
  waitingGames?: readonly string[]
  waitingNotes?: Readonly<Record<string, string>>
  keyboard?: boolean
  onResult: (gameId: string, result: string) => void
  onSwap: (game: ApiTournamentGame) => void
}) {
  const c = roundCount(games, round)
  return (
    <section aria-labelledby="round-h" className="space-y-3 rounded-xl border bg-card p-4">
      <h2 id="round-h" className="text-lg font-bold text-ink">Round {round}</h2>
      {c.boards === 0 ? (
        <p className="text-sm text-ink-muted">Round {round} has not been paired yet. Pair it from the strip above once round {round - 1} is complete.</p>
      ) : (
        <>
          {FEATURES.publishRounds && <PublishRoundControl key={round} tournamentId={tournamentId} round={round} canEdit={canEdit} />}
          <p className="text-sm text-ink-muted">
            <strong className="text-ink">{c.entered} of {c.boards}</strong> results entered · {c.left === 0 ? 'nothing left to enter' : `${c.left} left`}
          </p>
          {canEdit ? (
            <ResultsEntry
              tournamentId={tournamentId}
              games={games.filter((g) => g.round === round)}
              sections={sections}
              savedGameId={savedGameId}
              waitingGameIds={waitingGames}
              waitingNotes={waitingNotes}
              keyboard={keyboard}
              onResult={onResult}
              onSwap={onSwap}
            />
          ) : (
            <p className="text-sm text-ink-muted">You can see this round but not change its results.</p>
          )}
        </>
      )}
    </section>
  )
}
