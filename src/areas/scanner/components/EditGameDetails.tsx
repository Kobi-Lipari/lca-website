// src/areas/scanner/components/EditGameDetails.tsx
//
// Edit game details (WS15 part 3): White, Black, Event, Round, Board, the
// date (shown with its weekday) and Result, for a sheet whose header could
// not be read or was read wrong. A club night can be named "Club night".
// The form only gathers the details; onSave hands them to the page, which
// sends them to the draft. A game tied to its tournament game takes its
// names and colours from the pairing, so this changes what the game record
// says, never the crosstable.
import { useId, useState, type FormEvent } from 'react'

import type { ScannedGameDetail } from '@domain/contracts'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { FOCUS_RING } from './reviewClasses'

export type GameDetailsValues = {
  whiteName: string | null
  blackName: string | null
  eventName: string | null
  round: number | null
  board: number | null
  playedOn: string | null
  result: '1-0' | '0-1' | '1/2-1/2' | '*' | null
}

export interface EditGameDetailsProps {
  open: boolean
  game: Pick<ScannedGameDetail, 'whiteName' | 'blackName' | 'eventName' | 'round' | 'board' | 'playedOn' | 'result'>
  saving?: boolean
  error?: string | null
  onSave: (values: GameDetailsValues) => void
  onClose: () => void
}

const FIELD = cn(FOCUS_RING, 'min-h-11 w-full rounded-md border border-field bg-background px-3 text-sm text-ink')

const text = (value: string) => (value.trim() === '' ? null : value.trim())
const whole = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : null)

export function EditGameDetails({ open, game, saving = false, error, onSave, onClose }: EditGameDetailsProps) {
  const ids = useId()
  const [white, setWhite] = useState(game.whiteName ?? '')
  const [black, setBlack] = useState(game.blackName ?? '')
  const [event, setEvent] = useState(game.eventName ?? '')
  const [round, setRound] = useState(game.round?.toString() ?? '')
  const [board, setBoard] = useState(game.board?.toString() ?? '')
  const [day, setDay] = useState(game.playedOn ?? '')
  const [result, setResult] = useState<string>(game.result ?? '*')

  function submit(e: FormEvent) {
    e.preventDefault()
    onSave({
      whiteName: text(white),
      blackName: text(black),
      eventName: text(event),
      round: whole(round),
      board: whole(board),
      playedOn: /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null,
      result: result as GameDetailsValues['result'],
    })
  }

  const field = (id: string, label: string, value: string, set: (v: string) => void, extra: Record<string, string> = {}) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={`${ids}-${id}`} className="text-sm font-semibold text-ink">
        {label}
      </label>
      <input id={`${ids}-${id}`} value={value} onChange={(e) => set(e.target.value)} className={FIELD} {...extra} />
    </div>
  )

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogTitle>Edit game details</DialogTitle>
        <DialogDescription className="text-ink-muted">What the game record says. A club night can be named "Club night".</DialogDescription>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {field('white', 'White', white, setWhite, { autoComplete: 'off' })}
            {field('black', 'Black', black, setBlack, { autoComplete: 'off' })}
          </div>
          {field('event', 'Event', event, setEvent, { autoComplete: 'off' })}
          <div className="grid gap-4 sm:grid-cols-2">
            {field('round', 'Round', round, setRound, { inputMode: 'numeric' })}
            {field('board', 'Board', board, setBoard, { inputMode: 'numeric' })}
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${ids}-day`} className="text-sm font-semibold text-ink">
              Date played
            </label>
            <input id={`${ids}-day`} type="date" value={day} onChange={(e) => setDay(e.target.value)} aria-describedby={`${ids}-day-words`} className={FIELD} />
            <p id={`${ids}-day-words`} className="text-sm text-ink-muted">
              {/^\d{4}-\d{2}-\d{2}$/.test(day) ? formatDate(day, { year: true }) : 'No date yet'}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${ids}-result`} className="text-sm font-semibold text-ink">
              Result
            </label>
            <select id={`${ids}-result`} value={result} onChange={(e) => setResult(e.target.value)} className={FIELD}>
              <option value="1-0">1-0 · White won</option>
              <option value="1/2-1/2">½-½ · a draw</option>
              <option value="0-1">0-1 · Black won</option>
              <option value="*">Not written</option>
            </select>
          </div>
          {error && (
            <p role="alert" className="text-sm text-ink">
              {error}
            </p>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" className="h-11 px-5" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="gold" className="h-11 px-5" disabled={saving}>
              {saving ? 'Saving…' : 'Save details'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
