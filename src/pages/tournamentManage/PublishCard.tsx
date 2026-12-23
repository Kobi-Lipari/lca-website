// src/pages/tournamentManage/PublishCard.tsx
// "What players see" on the manage page's Rounds tab, drawn while publishRounds is on.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Eye } from 'lucide-react'
import { PublishRoundControl } from '@/areas/workspace'
import { FEATURES } from '@/lib/features'
import type { ApiTournamentGame } from '@/lib/api'

/**
 * Show a round to players (publishRounds). A round is hidden from players until it is published, so the control sits
 * beside the pairings that this tab makes. It opens on the latest paired round and can go back to an earlier one, since
 * rounds are published in order.
 */
export function PublishCard({ tournamentId, games, canEdit }: { tournamentId: string; games: readonly ApiTournamentGame[]; canEdit: boolean }) {
  const paired = [...new Set(games.map((g) => g.round))].sort((a, b) => a - b)
  const [chosen, setChosen] = useState<number | null>(null)
  if (paired.length === 0) return null
  const round = chosen !== null && paired.includes(chosen) ? chosen : paired[paired.length - 1]
  // Pairing a section, or changing a board's players, changes what is published: the control reads its state again then.
  const boards = games.filter((g) => g.round === round).map((g) => `${g.id}:${g.white_member_id}:${g.black_member_id}`).sort().join('|')
  return (
    <div className="rounded-xl border bg-card p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink"><Eye className="size-5 text-muted-foreground" aria-hidden="true" />What players see</h2>
        {paired.length > 1 && (
          <select aria-label="Round to publish" className="min-h-11 rounded-md border bg-background px-3 text-sm"
            value={round} onChange={(e) => setChosen(Number(e.target.value))}>
            {paired.map((r) => <option key={r} value={r}>Round {r}</option>)}
          </select>
        )}
      </div>
      <p className="mb-3 mt-1 text-sm text-muted-foreground">
        Players see a round only after you publish it. Changing who plays on a board hides that section&rsquo;s round until you publish it again.
      </p>
      <PublishRoundControl key={`${round}:${boards}`} tournamentId={tournamentId} round={round} canEdit={canEdit} />
      {FEATURES.tdConsole && (
        <Link to={`/admin/tournaments/${encodeURIComponent(tournamentId)}?view=live`} className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-ink underline underline-offset-2">
          Open the event-day console
        </Link>
      )}
    </div>
  )
}
