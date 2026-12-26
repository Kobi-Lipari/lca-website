// src/components/dashboard/rail/PlayLine.tsx
//
// What an entry says about the games: on a day of the event, the round posted
// with the player's board and color and the way to the pairings; once the
// event is over, the player's score and the way to the crosstable.
import { Link } from 'react-router-dom'
import type { ApiRegistration } from '@/areas/registration/api'
import { formatScore } from '@/lib/format'

const link = 'inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-4'

export function RoundLine({ reg }: { reg: ApiRegistration }) {
  const now = reg.current_pairing
  if (!now) return null
  const where = now.board === null ? 'bye' : `board ${now.board}, ${now.color === 'black' ? 'Black' : 'White'}`
  return (
    <p className="flex flex-wrap items-center gap-x-4 text-sm text-ink">
      <span className="font-semibold">Round {now.round}: {where}</span>
      <Link to={`/tournaments/${encodeURIComponent(reg.tournament_id)}/pairings`} className={link}>See pairings</Link>
    </p>
  )
}

export function ScoreLine({ reg }: { reg: ApiRegistration }) {
  if (reg.my_score === null || reg.my_score === undefined) return null
  return (
    <p className="flex flex-wrap items-center gap-x-4 text-sm text-ink">
      <span className="font-semibold">Score {formatScore(reg.my_score)}</span>
      <Link to={`/tournaments/${encodeURIComponent(reg.tournament_id)}/pairings?view=crosstable`} className={link}>See the crosstable</Link>
    </p>
  )
}
