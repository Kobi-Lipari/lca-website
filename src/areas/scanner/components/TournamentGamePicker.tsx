// src/areas/scanner/components/TournamentGamePicker.tsx
//
// "Link it from the crosstable", the finish card's middle column (WS15
// part 7, Scan-Q). First the private tie: which tournament game this is,
// from every tournament the member, or a child they look after, is in or
// has been in, newest first, with the game being played now, or else the
// latest, first in each (GET /api/me/tournament-games answers them in that
// order). When the reading matched the sheet to a pairing it asks "Is this
// Round 4, Board 6, Landry vs Shah?" with Yes and Pick the board.
//
// Then the one public step, encouraged and never forced (D28): "Link this
// game from both players' Round 4 results", unticked until the member ticks
// it, with "Anyone who opens the results page can play it through." It is
// closed while a move is left to check, for a junior's game without a
// guardian's OK, and for a tournament game that already has a linked game.
// The component sends nothing itself: onTie and onLink hand the choice to
// the page.
import { useId, useMemo, useRef } from 'react'
import { Lock, Loader2 } from 'lucide-react'

import { WORDS } from '@domain/scanner/words'
import type { TournamentGameChoice } from '@domain/contracts'
import { cn } from '@/lib/utils'
import { resolveFirstWords } from '../gameWords'
import { choiceWords, groupChoices } from '../myGamesModel'
import { FOCUS_RING, TARGET } from './reviewClasses'

export interface TournamentGamePickerProps {
  /** The tournament games to pick from, in the server's order; null while they load. */
  choices: TournamentGameChoice[] | null
  failed?: boolean
  onRetry?: () => void
  /** The tournament game this game is tied to, or null. */
  tiedId: string | null
  /** The one the reading matched the sheet to, for the member to confirm. */
  suggestedId?: string | null
  /** On the crosstable now. */
  linked: boolean
  /** Moves still marked Check this: linking waits for none. */
  flagsOpen: number
  /** Why the game cannot be linked yet (a junior's game without a guardian's OK), or null. */
  linkBlocked?: string | null
  /** The crosstable codes of the two cells it would show in ("W12" and "L3"), where the page knows them. */
  cellCodes?: { mine: string; theirs: string } | null
  /** A change is being saved. */
  saving?: boolean
  onTie: (tournamentGameId: string | null) => void
  onLink: (linked: boolean) => void
  className?: string
}

export function TournamentGamePicker({
  choices,
  failed,
  onRetry,
  tiedId,
  suggestedId,
  linked,
  flagsOpen,
  linkBlocked,
  cellCodes,
  saving = false,
  onTie,
  onLink,
  className,
}: TournamentGamePickerProps) {
  const ids = useId()
  const select = useRef<HTMLSelectElement>(null)
  const groups = useMemo(() => groupChoices(choices ?? []), [choices])
  const tied = choices?.find((c) => c.tournamentGameId === tiedId) ?? null
  const suggested = !tiedId && suggestedId ? choices?.find((c) => c.tournamentGameId === suggestedId) ?? null : null
  const takenByAnother = tied !== null && tied.linked && !linked

  const linkClosedBy =
    flagsOpen > 0 ? resolveFirstWords(flagsOpen) : linkBlocked ? linkBlocked : takenByAnother ? WORDS.alreadyLinked : null

  return (
    <section aria-labelledby={`${ids}-title`} data-slot="tournament-picker" className={cn('flex flex-col gap-4', className)}>
      <h3 id={`${ids}-title`} className="text-base font-semibold text-ink">
        Link it from the crosstable
      </h3>

      {choices === null && !failed && (
        <p role="status" className="flex items-center gap-2 text-sm text-ink-muted">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading your tournament games…
        </p>
      )}

      {failed && (
        <div role="alert" className="flex flex-col gap-2 text-sm text-ink">
          <p>Couldn't load your tournament games. Your game is still saved.</p>
          {onRetry && (
            <button type="button" onClick={onRetry} className={cn(TARGET, FOCUS_RING, 'self-start rounded-md border border-hairline bg-surface px-3 font-medium text-ink hover:bg-surface-2')}>
              Try again
            </button>
          )}
        </div>
      )}

      {choices !== null && choices.length === 0 && (
        <p data-slot="picker-no-match" className="text-sm text-ink">
          This event isn't on LCA's site, so there is no cell to add it from. It is still saved.
        </p>
      )}

      {suggested && (
        <div data-slot="picker-suggestion" className="flex flex-col gap-2 rounded-md border border-hairline bg-surface-2 p-3 text-sm text-ink">
          <p className="font-semibold">
            Is this Round {suggested.round}, Board {suggested.board}
            {suggested.opponentName ? `, vs ${suggested.opponentName}` : ''}?
          </p>
          <p className="text-ink-muted">{suggested.eventName} · {suggested.dateLabel}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={saving} onClick={() => onTie(suggested.tournamentGameId)} className={cn(TARGET, FOCUS_RING, 'rounded-md border border-ink bg-surface px-4 font-semibold text-ink hover:bg-surface-2 disabled:opacity-50')}>
              Yes
            </button>
            <button type="button" onClick={() => select.current?.focus()} className={cn(TARGET, FOCUS_RING, 'rounded-md border border-hairline bg-surface px-4 font-medium text-ink hover:bg-surface-2')}>
              Pick the board
            </button>
          </div>
        </div>
      )}

      {choices !== null && choices.length > 0 && (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${ids}-game`} className="text-sm font-semibold text-ink">
            Which tournament game is this?
          </label>
          <p id={`${ids}-game-help`} className="text-sm text-ink-muted">
            Only you can see this. It files the game under its round in My games.
          </p>
          <select
            ref={select}
            id={`${ids}-game`}
            aria-describedby={`${ids}-game-help`}
            value={tiedId ?? ''}
            disabled={saving}
            onChange={(e) => onTie(e.target.value === '' ? null : e.target.value)}
            className={cn(FOCUS_RING, 'min-h-11 w-full rounded-md border border-field bg-background px-3 text-sm text-ink')}
          >
            <option value="">Not a tournament game</option>
            {groups.map((group) => (
              <optgroup key={group.tournamentId} label={group.eventName}>
                {group.games.map((choice) => (
                  <option key={choice.tournamentGameId} value={choice.tournamentGameId}>
                    {choiceWords(choice)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      )}

      {tied && (
        <div data-slot="crosstable-link" className="flex flex-col gap-2">
          <label className={cn('flex min-h-11 items-start gap-3 text-sm text-ink', linkClosedBy && !linked && 'opacity-60')}>
            <input
              type="checkbox"
              checked={linked}
              disabled={saving || (linkClosedBy !== null && !linked)}
              aria-describedby={`${ids}-link-help`}
              onChange={(e) => onLink(e.target.checked)}
              className={cn(FOCUS_RING, 'mt-0.5 size-5 flex-none')}
            />
            <span className="font-semibold">
              Link this game from both players' Round {tied.round} results
              {cellCodes ? ` (${cellCodes.mine} and ${cellCodes.theirs})` : ''}
            </span>
          </label>
          <p id={`${ids}-link-help`} className="pl-8 text-sm text-ink-muted">
            Anyone who opens the results page can play it through.
          </p>
          {linkClosedBy && !linked && (
            <p data-slot="link-closed" className="flex items-center gap-2 text-sm text-ink">
              <Lock className="size-4 flex-none" aria-hidden="true" /> {linkClosedBy}
            </p>
          )}
          {linked && <p className="text-sm text-ink">On the crosstable. Untick to take it off at any time.</p>}
        </div>
      )}
    </section>
  )
}
