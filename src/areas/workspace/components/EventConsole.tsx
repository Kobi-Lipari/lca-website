// src/areas/workspace/components/EventConsole.tsx
//
// The TD console, one stage at a time: the navy status band, the stage rail,
// the next-step strip and the open stage. It holds only which stage is open
// and what is typed; the page that draws it loads the event and does the
// saving, so a fixture page can draw it with fixed data.
import { useState } from 'react'

import type { ApiManageRosterPlayer, ApiRatingReport, ApiTournamentGame } from '@/lib/api'
import {
  activePlayers, lastPairedRound, nextStep, ratingChecks, roundCount, stages, startingStage,
  type ConsoleEvent, type StageId,
} from '../consoleState'
import { AdminBackstopStrip } from './AdminBackstopStrip'
import { CheckInStage } from './CheckInStage'
import { CloseOutStage } from './CloseOutStage'
import { ConsoleStatusBand, type SyncState } from './ConsoleStatusBand'
import { HallTvStage } from './HallTvStage'
import { NextStepStrip } from './NextStepStrip'
import { RoundStage } from './RoundStage'
import { StageRail } from './StageRail'

export interface ConsoleEventInfo {
  id: string
  name: string
  date: string
  timeControl: string | null
  rounds: number
  status: string
  isRated: boolean
}

export function EventConsole({
  info, sections, roster, games, report, reportLoading, canEdit, busy, saving, savedGameId, sync, backstop, initialStage, waitingGames, waitingNotes, keyboard,
  onCardCheckedIn, onCheckIn, onCheckInMany, onResult, onSwap, onPair, onLoadReport, onDownloadCsv, onFinish,
}: {
  info: ConsoleEventInfo
  sections: string[]
  roster: ApiManageRosterPlayer[]
  games: ApiTournamentGame[]
  report: ApiRatingReport | null
  reportLoading: boolean
  canEdit: boolean
  /** Pairing is under way. */
  busy: boolean
  /** The registration being saved, if any. */
  saving: string | null
  savedGameId: string | null
  sync: SyncState
  /** Set for an LCA admin who does not direct the event. */
  backstop?: { directors: string[] }
  initialStage?: StageId
  /** Games whose shown result is a change still waiting to upload. */
  waitingGames?: readonly string[]
  waitingNotes?: Readonly<Record<string, string>>
  /** Keyboard-first result entry (shortcuts shown above the boards). */
  keyboard?: boolean
  /** A scanned member card checked someone in on the server: read the roster again. Used only with memberCardQr. */
  onCardCheckedIn?: () => void | Promise<void>
  onCheckIn: (player: ApiManageRosterPlayer, checkedIn: boolean) => void
  onCheckInMany: (players: ApiManageRosterPlayer[]) => void
  onResult: (gameId: string, result: string) => void
  onSwap: (game: ApiTournamentGame) => void
  onPair: () => void
  onLoadReport: () => void
  onDownloadCsv: () => void
  onFinish: (status: 'active' | 'completed') => void
}) {
  const event: ConsoleEvent = { rounds: info.rounds, sections, roster, games, status: info.status }
  const next = nextStep(event)
  const now = startingStage(event)
  const [open, setOpen] = useState<StageId>(initialStage ?? now)
  const paired = lastPairedRound(games)
  const players = activePlayers(roster).length
  const counts = paired > 0 ? roundCount(games, paired) : null
  const playersSee = counts && counts.boards > 0
    ? `Round ${paired} ${counts.left === 0 ? 'complete' : 'in progress'} · ${counts.entered} of ${counts.boards} results entered`
    : null

  function act() {
    if (next.key === 'results') setOpen(`round-${next.round ?? 1}`)
    else if (next.key === 'closeout') setOpen('closeout')
    else onPair()
  }

  return (
    <div className="space-y-4">
      {backstop && <AdminBackstopStrip eventName={info.name} directors={backstop.directors} />}
      <ConsoleStatusBand
        eventId={info.id} name={info.name} date={info.date} players={players} sections={sections.length}
        rounds={info.rounds} timeControl={info.timeControl} sync={sync} playersSee={playersSee}
      />
      <StageRail stages={stages(event)} current={open} now={now} onSelect={setOpen} />
      <NextStepStrip step={next} busy={busy} canPair={canEdit} onAction={act} />
      {open === 'checkin' && (
        <CheckInStage tournamentId={info.id} onCardCheckedIn={onCardCheckedIn} roster={roster} saving={saving} canEdit={canEdit} onCheckIn={onCheckIn} onCheckInMany={onCheckInMany} />
      )}
      {open.startsWith('round-') && (
        <RoundStage
          round={Number(open.slice(6))} tournamentId={info.id} games={games} sections={sections}
          canEdit={canEdit} savedGameId={savedGameId} waitingGames={waitingGames} waitingNotes={waitingNotes} keyboard={keyboard} onResult={onResult} onSwap={onSwap}
        />
      )}
      {open === 'tv' && <HallTvStage eventId={info.id} boards={counts?.boards ?? 0} sections={sections.length} />}
      {open === 'closeout' && (
        <CloseOutStage
          tournamentId={info.id} checks={ratingChecks(event, report, info.date)} report={report} reportLoading={reportLoading}
          canEdit={canEdit} finished={info.status === 'completed'} isRated={info.isRated}
          onLoadReport={onLoadReport} onDownloadCsv={onDownloadCsv} onFinish={onFinish}
        />
      )}
    </div>
  )
}
