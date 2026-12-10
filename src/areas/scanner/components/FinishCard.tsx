// src/areas/scanner/components/FinishCard.tsx
//
// The finish card (WS15 part 5, Scan-L with Scan-M's save). The game has
// been a private draft in My games since its upload landed, so there is no
// Save button: the card opens once no move is marked Check this, saying
// "Game saved · In My games · only you", with the final board and the game
// line. Three columns on a laptop, stacked on a phone:
//
// - Your game: whose game it is (a guardian gets a chip for each child, and
//   "This looks like Priya's game" when the sheet points to one); "Keep the
//   scoresheet photo with this game", unticked, with the day the photo is
//   otherwise deleted, weekday included (Q31); and "Keep this game in My
//   games", ticked, which unticked makes Done remove the game and its
//   photo, after any export.
// - Link it from the crosstable (TournamentGamePicker).
// - Share & export (ShareExport).
//
// Then Done (gold) and Scan the next sheet. The states in words: Saving a
// change, Failure ("Couldn't save. Your game is still here; try again",
// with Download PGN still live), Offline, Photo not kept, and closed while
// a move is left to check. Every change goes out through onPatch; the card
// itself calls no server.
import { forwardRef, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { CircleCheck, CloudOff, Loader2, TriangleAlert } from 'lucide-react'

import type { MyGamesResponse, ScannedGameDetail, ScannedGamePatchRequest, TournamentGameChoice } from '@domain/contracts'
import { WORDS } from '@domain/scanner/words'
import { Button } from '@/components/ui/button'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { resolveFirstWords, resultWords } from '../gameWords'
import { detailsOf } from '../myGamesModel'
import { BoardAtMove } from './BoardAtMove'
import { FOCUS_RING, TARGET } from './reviewClasses'
import { ShareExport } from './ShareExport'
import { TournamentGamePicker } from './TournamentGamePicker'

export type GameProfile = MyGamesResponse['profiles'][number]

export interface FinishCardProps {
  game: ScannedGameDetail
  /** The checked moves, in order. */
  sans: readonly string[]
  /** The game record to export: the saved PGN or the one built from the checked moves. */
  pgn: string | null
  finalFen: string | null
  /** Moves still marked Check this. Above 0 the card is closed for sharing, export and linking. */
  flagsOpen: number
  /** The caller's own profile and the children they look after, for whose game it is. */
  profiles?: readonly GameProfile[]
  /** The tournament games to tie it to; null while loading. */
  choices: TournamentGameChoice[] | null
  choicesFailed?: boolean
  onRetryChoices?: () => void
  /** The crosstable codes of the two cells, where known. */
  cellCodes?: { mine: string; theirs: string } | null
  /** A change is being saved. */
  saving?: boolean
  /** The last change could not be saved. */
  error?: string | null
  offline?: boolean
  onPatch: (patch: ScannedGamePatchRequest) => void
  /** Done, with whether to keep the game in My games. */
  onDone: (keepInMyGames: boolean) => void
  /** Where Scan the next sheet goes. */
  scanNextHref?: string
  className?: string
}

export const FinishCard = forwardRef<HTMLHeadingElement, FinishCardProps>(function FinishCard(
  {
    game,
    sans,
    pgn,
    finalFen,
    flagsOpen,
    profiles = [],
    choices,
    choicesFailed,
    onRetryChoices,
    cellCodes,
    saving = false,
    error,
    offline,
    onPatch,
    onDone,
    scanNextHref = '/scanner',
    className,
  },
  headingRef,
) {
  const ids = useId()
  const [keep, setKeep] = useState(true)
  const details = detailsOf(game)
  const closed = flagsOpen > 0
  const owner = profiles.find((p) => p.memberId === game.memberId)
  const suggested = game.suggestedMemberId && game.suggestedMemberId !== game.memberId ? profiles.find((p) => p.memberId === game.suggestedMemberId && !p.self) : undefined
  const juniorBlocked = game.junior && !game.sharingAllowed ? WORDS.juniorNeedsOk : null
  const who = game.linked ? 'on the crosstable' : game.shared ? 'anyone with the link' : 'only you'
  const facts = [
    game.eventName,
    game.section,
    game.round !== null ? `Round ${game.round}` : null,
    game.board !== null ? `Board ${game.board}` : null,
    game.playedOn ? formatDate(game.playedOn) : null,
  ].filter(Boolean)

  return (
    <section aria-labelledby={`${ids}-title`} data-slot="finish-card" data-closed={closed ? 'true' : 'false'} className={cn('flex flex-col gap-6 rounded-lg border border-hairline bg-surface p-4 sm:p-6', className)}>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <BoardAtMove fen={finalFen} label={`Final position, ${details.whiteName || 'White'} vs ${details.blackName || 'Black'}`} className="w-32 flex-none" />
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id={`${ids}-title`} ref={headingRef} tabIndex={-1} className="flex items-center gap-2 text-xl font-bold text-ink outline-none">
            <CircleCheck className="size-5 flex-none text-ok-700" aria-hidden="true" />
            Game saved · In My games · {who}
          </h2>
          <p className="text-sm font-semibold text-ink">
            {details.whiteName || 'White'} <span className="font-normal text-ink-muted">vs</span> {details.blackName || 'Black'} · {resultWords(game.result)}
          </p>
          {facts.length > 0 && <p className="text-sm text-ink-muted">{facts.join(' · ')}</p>}
        </div>
      </header>

      {closed && (
        <p data-slot="finish-closed" className="rounded-md border border-hairline bg-surface-2 p-3 text-sm font-semibold text-ink">
          {resolveFirstWords(flagsOpen)}. The draft is in My games either way.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <section aria-labelledby={`${ids}-yours`} data-slot="your-game" className="flex flex-col gap-4">
          <h3 id={`${ids}-yours`} className="text-base font-semibold text-ink">
            {owner && !owner.self ? `${owner.name}'s game` : 'Your game'}
          </h3>

          {profiles.length > 1 && (
            <fieldset disabled={saving} className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-semibold text-ink">Whose game is it?</legend>
              <div className="flex flex-wrap gap-2">
                {profiles.map((p) => (
                  <label
                    key={p.memberId}
                    className={cn(
                      TARGET,
                      'inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 text-sm font-medium text-ink',
                      p.memberId === game.memberId ? 'border-ink bg-surface-2' : 'border-hairline bg-surface',
                    )}
                  >
                    <input
                      type="radio"
                      name={`${ids}-whose`}
                      checked={p.memberId === game.memberId}
                      onChange={() => onPatch({ memberId: p.memberId })}
                      className={cn(FOCUS_RING, 'size-5')}
                    />
                    {p.self ? 'You' : p.name}
                  </label>
                ))}
              </div>
              {suggested && <p data-slot="looks-like" className="text-sm text-ink">This looks like {suggested.name}'s game</p>}
            </fieldset>
          )}
          {owner?.junior && <p className="text-sm text-ink">Only you and {owner.self ? 'your parents' : 'your family'} can see it.</p>}

          {game.photoAvailable ? (
            <div className="flex flex-col gap-1">
              <label className="flex min-h-11 items-start gap-3 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={game.photoKept}
                  disabled={saving}
                  aria-describedby={`${ids}-photo-help`}
                  onChange={(e) => onPatch({ keepPhoto: e.target.checked })}
                  className={cn(FOCUS_RING, 'mt-0.5 size-5 flex-none')}
                />
                <span className="font-semibold">Keep the scoresheet photo with this game</span>
              </label>
              <p id={`${ids}-photo-help`} data-slot="photo-deletes" className="pl-8 text-sm text-ink-muted">
                {game.photoKept
                  ? 'The photo stays as long as the game, and goes with it. Only you and your guardians can see it.'
                  : game.photoDeletesOn
                    ? `Otherwise it is deleted on ${formatDate(game.photoDeletesOn)}, 30 days after the scan.`
                    : 'Otherwise it is deleted 30 days after the scan.'}
              </p>
            </div>
          ) : (
            <p data-slot="photo-not-kept" className="text-sm text-ink">Photo not kept; the moves we read are kept.</p>
          )}

          <div className="flex flex-col gap-1">
            <label className="flex min-h-11 items-start gap-3 text-sm text-ink">
              <input
                type="checkbox"
                checked={keep}
                aria-describedby={`${ids}-keep-help`}
                onChange={(e) => setKeep(e.target.checked)}
                className={cn(FOCUS_RING, 'mt-0.5 size-5 flex-none')}
              />
              <span className="font-semibold">Keep this game in My games</span>
            </label>
            <p id={`${ids}-keep-help`} className="pl-8 text-sm text-ink-muted">
              {keep ? 'Saved where only you can see it, on any device you log in on.' : 'Done removes the game and its photo. Export it first if you want a copy.'}
            </p>
          </div>
        </section>

        <TournamentGamePicker
          choices={choices}
          failed={choicesFailed}
          onRetry={onRetryChoices}
          tiedId={game.tournamentGameId}
          suggestedId={game.suggestedGameId}
          linked={game.linked}
          flagsOpen={flagsOpen}
          linkBlocked={juniorBlocked}
          cellCodes={cellCodes}
          saving={saving}
          onTie={(id) => onPatch({ tournamentGameId: id })}
          onLink={(linked) => onPatch({ linked })}
        />

        <ShareExport
          pgn={pgn}
          sans={sans}
          details={details}
          finalFen={finalFen}
          flagsOpen={flagsOpen}
          shared={game.shared}
          shareSlug={game.shareSlug}
          sharingBlocked={juniorBlocked}
          saving={saving}
          onSetShared={(shared) => onPatch({ shared })}
        />
      </div>

      <div className="flex flex-col gap-3">
        <p role="status" data-slot="finish-status" className="text-sm text-ink empty:hidden">
          {saving ? (
            <span className="inline-flex items-center gap-2">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Saving your change…
            </span>
          ) : offline ? (
            <span className="inline-flex items-center gap-2">
              <CloudOff className="size-4" aria-hidden="true" /> You're offline. Export still works; changes to who can see it wait until you're back online.
            </span>
          ) : null}
        </p>
        {error && (
          <p role="alert" data-slot="finish-error" className="flex items-center gap-2 rounded-md border border-bad-200 bg-bad-50 p-3 text-sm text-bad-900">
            <TriangleAlert className="size-4 flex-none" aria-hidden="true" /> {error}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="gold" className="h-11 px-6" disabled={saving} onClick={() => onDone(keep)}>
            Done
          </Button>
          <Button asChild variant="outline" className="h-11 px-5">
            <Link to={scanNextHref}>Scan the next sheet</Link>
          </Button>
        </div>
      </div>
    </section>
  )
})
