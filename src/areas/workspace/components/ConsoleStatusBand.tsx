// src/areas/workspace/components/ConsoleStatusBand.tsx
//
// The console's navy band: the weekday date, the event's name, a sub-line
// with the players, sections, rounds and time control, links to the public
// page, and where the tablet stands with its saved changes.
import { Link } from 'react-router-dom'

import { describeTimeControl, formatDate, formatTime } from '@domain/format'
import { deviceStatusText } from '../deviceStatus'

export interface SyncState {
  /** Changes waiting to reach the server. */
  waiting: number
  /** The last time a save reached the server, as an instant. */
  syncedAt: string | null
  /** With the console outbox on: what the device holds. Without it, the band says what it always did. */
  device?: {
    pending: number
    uploading: boolean
    needsSignIn: boolean
    savedAt: string | null
    /** The copy of the event the screen shows is the one kept on the device, not the server's. */
    offlineCopyAt: string | null
  }
}

export function ConsoleStatusBand({ eventId, name, date, players, sections, rounds, timeControl, sync, playersSee }: {
  eventId: string
  name: string
  date: string
  players: number
  sections: number
  rounds: number
  timeControl: string | null
  sync: SyncState
  /** "Round 3 in progress · 8 of 13 results confirmed", or null. */
  playersSee: string | null
}) {
  const plain = timeControl ? describeTimeControl(timeControl) : ''
  return (
    <header className="rounded-xl bg-brand-navy p-5 text-white">
      <p className="text-xs font-semibold uppercase tracking-wide text-white/80">
        {formatDate(date, { year: true })}
      </p>
      <h1 className="mt-1 text-2xl font-bold">{name}</h1>
      <p className="mt-1 text-sm text-white/90">
        {players} player{players === 1 ? '' : 's'} · {sections} section{sections === 1 ? '' : 's'} · {rounds} round{rounds === 1 ? '' : 's'}
        {timeControl ? ` · ${timeControl}${plain ? ` (${plain})` : ''}` : ''}
      </p>
      {playersSee && <p className="mt-1 text-sm text-white/90">Players see: {playersSee}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
        <Link to={`/tournaments/${eventId}`} className="inline-flex min-h-11 items-center rounded-md border border-white/40 px-3 underline-offset-2 hover:underline">
          Public page
        </Link>
        <span role="status" className="inline-flex min-h-11 items-center rounded-md border border-white/40 px-3 font-medium">
          {sync.device
            ? deviceStatusText(sync.device)
            : sync.waiting > 0
            ? `Offline · ${sync.waiting} change${sync.waiting === 1 ? '' : 's'} waiting · retrying`
            : sync.syncedAt
              ? `Saved · synced ${formatTime(sync.syncedAt)}`
              : 'Saved · every change goes to the server as you make it'}
        </span>
      </div>
    </header>
  )
}
