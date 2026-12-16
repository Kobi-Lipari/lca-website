// src/areas/workspace/components/ConsoleStatusBand.tsx
//
// The console's navy band: the weekday date, the event's name, a sub-line
// with the players, sections, rounds and time control, links to the public
// page, and where the tablet stands with its saved changes.
import { Link } from 'react-router-dom'

import { describeTimeControl, formatDate, formatTime } from '@domain/format'
import { deviceStatusText } from '../deviceStatus'

export interface DeviceSync {
  /** Changes waiting to upload. */
  pending: number
  /** Conflicts and refusals waiting for the director. */
  attention: number
  phase: 'idle' | 'sending' | 'waiting'
  /** While waiting between tries: how long the wait is, in seconds. */
  retrySeconds: number
  /** 401 (sign in again) or 403 (access changed): everything is kept. */
  signIn: 'signin' | 'access' | null
  savedAt: string | null
  /** The copy of the event the screen shows is the one kept on the device, not the server's. */
  offlineCopyAt: string | null
  /** Changes that no lasting storage on this device took. */
  unsaved: number
  /** Something else is being saved (a swap, a pairing run). */
  otherBusy: boolean
}

export interface SyncState {
  /** Changes waiting to reach the server. */
  waiting: number
  /** The last time a save reached the server, as an instant. */
  syncedAt: string | null
  /** With the console outbox on: what the device holds. Without it, the band says what it always did. */
  device?: DeviceSync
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
        <span role="status" aria-live="polite"
          className={sync.device && sync.device.unsaved > 0
            ? 'inline-flex min-h-11 items-center rounded-md border border-warn-300 bg-warn-100 px-3 font-semibold text-warn-950'
            : 'inline-flex min-h-11 items-center rounded-md border border-white/40 px-3 font-medium'}>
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
