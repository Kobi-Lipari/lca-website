// src/areas/scanner/components/GameActions.tsx
//
// The More menu on every game in My games (WS15 part 6): Review, Share,
// Download PGN, Who can see it, Link it from the crosstable (or Take it off
// the crosstable), and Delete, which asks first in the spec's words:
// "Delete this game? The moves and the photo are removed at once. A game on
// a crosstable is taken off it first."
//
// Sharing, export and linking stay closed while a move is left to check;
// the menu says why in words at its top. The menu is a disclosure: a
// button that opens a list of actions below it, closed again with Escape
// (the focus going back to More) or by choosing an action. Every control is
// at least 44 pixels each way and takes the shared focus ring.
import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, Loader2 } from 'lucide-react'

import type { ScannedGameSummary } from '@domain/contracts'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { deleteGame, getGame, patchGame, type ScannedGameDetail } from '../gamesApi'
import { downloadText, pgnFileName } from '../gamePgn'
import { resolveFirstWords, reviewHref } from '../gameWords'
import { DELETE_WORDS } from '../myGamesModel'
import { FOCUS_RING, TARGET } from './reviewClasses'

export interface GameActionsProps {
  game: ScannedGameSummary
  /** What the game is, for the button's name: "Round 4 game vs Priya Shah". */
  label: string
  /** The game changed (its link to the crosstable). */
  onChanged?: (game: ScannedGameDetail) => void
  onDeleted?: (id: string) => void
  className?: string
}

const ITEM = cn(TARGET, FOCUS_RING, 'flex w-full items-center rounded-sm px-3 text-left text-sm text-ink hover:bg-surface-2 disabled:text-ink-muted disabled:hover:bg-transparent')

export function GameActions({ game, label, onChanged, onDeleted, className }: GameActionsProps) {
  const ids = useId()
  const [open, setOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLDivElement>(null)

  const checked = game.state === 'checked'
  const flags = game.flagsOpen ?? 0
  const closedWords = checked ? null : game.state === 'to_check' && flags > 0 ? resolveFirstWords(flags) : 'Check the moves first'
  const finish = `${reviewHref(game.id)}#finish`

  useEffect(() => {
    if (!open) return
    const away = (event: PointerEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])

  function close(focusBack = true) {
    setOpen(false)
    if (focusBack) button.current?.focus()
  }

  async function download() {
    setBusy(true)
    setError(null)
    try {
      const full = await getGame(game.id)
      if (full.pgn) downloadText(pgnFileName(full), full.pgn)
      else setError('This game has no game record yet. Check its moves first.')
    } catch {
      setError("Couldn't download the PGN. Try again.")
    } finally {
      setBusy(false)
      close()
    }
  }

  async function setLinked(linked: boolean) {
    setBusy(true)
    setError(null)
    try {
      const answer = await patchGame(game.id, { linked })
      if (answer.game) onChanged?.(answer.game)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save. Try again.")
    } finally {
      setBusy(false)
      close()
    }
  }

  async function remove() {
    setBusy(true)
    setError(null)
    try {
      await deleteGame(game.id)
      setConfirming(false)
      onDeleted?.(game.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't delete the game. Try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      ref={box}
      className={cn('relative', className)}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation()
          close()
        }
      }}
    >
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={`${ids}-menu`}
        onClick={() => setOpen((o) => !o)}
        className={cn(TARGET, FOCUS_RING, 'inline-flex items-center gap-1 rounded-md border border-hairline bg-surface px-3 text-sm font-medium text-ink hover:bg-surface-2')}
      >
        More<span className="sr-only"> for the {label}</span>
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <ChevronDown className="size-4" aria-hidden="true" />}
      </button>

      <div id={`${ids}-menu`} hidden={!open} data-slot="game-actions-menu" className="absolute right-0 z-20 mt-1 w-64 rounded-md border border-hairline bg-surface p-1 shadow-lg">
        {closedWords && <p className="px-3 py-2 text-xs text-ink-muted">{closedWords}</p>}
        <ul className="flex flex-col">
          <li>
            <Link to={reviewHref(game.id)} className={ITEM} onClick={() => close(false)}>
              Review
            </Link>
          </li>
          <li>
            {checked ? (
              <Link to={finish} className={ITEM} onClick={() => close(false)}>
                Share
              </Link>
            ) : (
              <button type="button" disabled className={ITEM}>Share</button>
            )}
          </li>
          <li>
            <button type="button" disabled={!checked || busy} className={ITEM} onClick={() => void download()}>
              Download PGN
            </button>
          </li>
          <li>
            <Link to={finish} className={ITEM} onClick={() => close(false)}>
              Who can see it
            </Link>
          </li>
          <li>
            {game.linked ? (
              <button type="button" disabled={busy} className={ITEM} onClick={() => void setLinked(false)}>
                Take it off the crosstable
              </button>
            ) : game.tournamentGameId && checked ? (
              <button type="button" disabled={busy} className={ITEM} onClick={() => void setLinked(true)}>
                Link it from the crosstable
              </button>
            ) : checked ? (
              <Link to={finish} className={ITEM} onClick={() => close(false)}>
                Link it from the crosstable
              </Link>
            ) : (
              <button type="button" disabled className={ITEM}>Link it from the crosstable</button>
            )}
          </li>
          <li>
            <button
              type="button"
              className={cn(ITEM, 'text-destructive')}
              onClick={() => {
                setOpen(false)
                setConfirming(true)
              }}
            >
              Delete
            </button>
          </li>
        </ul>
      </div>

      {error && !confirming && (
        <p role="alert" className="mt-1 text-xs text-destructive">
          {error}
        </p>
      )}

      <Dialog open={confirming} onOpenChange={(o) => !busy && setConfirming(o)}>
        <DialogContent hideClose className="max-w-md">
          <DialogTitle>{DELETE_WORDS.title}</DialogTitle>
          <DialogDescription className="text-ink">{DELETE_WORDS.body}</DialogDescription>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" className="h-11 px-5" disabled={busy} onClick={() => setConfirming(false)}>
              Keep it
            </Button>
            <Button type="button" variant="destructive" className="h-11 px-5" disabled={busy} onClick={() => void remove()}>
              {busy ? 'Deleting…' : 'Delete the game'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
