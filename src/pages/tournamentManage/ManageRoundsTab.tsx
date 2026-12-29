// src/pages/tournamentManage/ManageRoundsTab.tsx
// The Rounds tab of the tournament manage page, moved out of
// src/pages/TournamentManagePage.tsx. Its state and handlers come from
// the page's useManageEditor, and the event is the one the page has loaded.
// Its cards are as they were; with the roundsResultsFirst switch on, their
// order changes once a round is paired (src/areas/events/roundsOrder.ts).
import { Fragment, type ReactNode } from 'react'
import { Sparkles, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { ViewOnlyFieldset } from '@/lib/viewOnly'
import { ResultsEntry } from '@/areas/live/components/ResultsEntry'
import { FEATURES } from '@/lib/features'
import { ALL_SECTIONS, ROUND_GAP_OPTIONS } from '@/areas/events/manageForm'
import { roundsOrder, type RoundsCard } from '@/areas/events/roundsOrder'
import type { ApiTournamentDetail } from '@/lib/api'
import { DATE_RING, goldButtonClass } from './classes'
import { SavedNote } from './SavedNote'
import { PublishCard } from './PublishCard'
import type { ManageEditorState } from '@/pages/TournamentManagePage'

interface ManageRoundsTabProps {
  m: ManageEditorState
  tournament: ApiTournamentDetail
  sectionsInGames: string[]
  deleteLastRound: number | null
}

export function ManageRoundsTab({ m, tournament, sectionsInGames, deleteLastRound }: ManageRoundsTabProps) {
  const {
    viewOnly, scheduleDirty, rounds, setRounds, autoFillGap, setAutoFillGap, autoFillSchedule,
    roundSchedule, setRoundSchedule, saving, savedPart, handleSaveSchedule, generateForm, sections,
    nextRoundFor, roster, setGenerateForm, generating, handleGeneratePairings, onlyCheckedIn,
    chooseOnlyCheckedIn, pairingNotes, handleAddPairing, pairingForm,
    setPairingForm, savingPairings, deleteSection, setDeleteSection, deletingRound,
    handleDeleteLastRound, games, handleResultChange, handleSwapColors, id, savedGameId,
    pairingRound, pairingBoard, notesBesideResults, handleExtraRound, handleBye,
  } = m
  // A section with players that has played the last round has no next one; an extra round is asked for on its own.
  const finished = (name: string) => nextRoundFor(name) > tournament.rounds
  const hasPlayers = (name: string) => roster.some((p) => !p.withdrawn_at && p.section === name)
  const allSections = generateForm.section === ALL_SECTIONS
  const chosen = allSections ? sections.map((s) => s.name).filter(hasPlayers) : [generateForm.section]
  const extra = chosen.filter((name) => finished(name) && hasPlayers(name))
  const toPair = chosen.filter((name) => !finished(name))
  const nextRounds = new Set((toPair.length > 0 ? toPair : sections.map((s) => s.name)).map(nextRoundFor))
  // Each card of the tab, built once, then drawn in the order roundsOrder gives (src/areas/events/roundsOrder.ts).
  // The cards are moved in the page itself, not only on screen, so a keyboard and a screen reader meet them in the same order.
  const cards: Record<RoundsCard, ReactNode> = {
    // Rounds count + schedule
    schedule: (
      <div className="rounded-xl border bg-card p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-lg font-bold text-ink">Rounds &amp; schedule</h2>
          {scheduleDirty && (
            <span className="text-xs font-medium text-warn-600">Unsaved changes</span>
          )}
        </div>
        <div className="space-y-2 max-w-xs">
          <Label htmlFor="rounds-count">Number of rounds</Label>
          <Input
            id="rounds-count"
            type="number"
            min={1}
            max={20}
            value={rounds}
            onChange={(e) => setRounds(e.target.value)}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Set round 1 date and time, then use auto-fill to populate the rest. You can adjust any round individually after.
        </p>

        <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-muted/30 p-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Time between rounds</p>
            <select
              aria-label="Time between rounds"
              className="rounded-md border bg-background px-3 py-1.5 text-sm"
              value={autoFillGap}
              onChange={(e) => setAutoFillGap(Number(e.target.value))}
            >
              {ROUND_GAP_OPTIONS.map((o) => (
                <option key={o.minutes} value={o.minutes}>{o.label}</option>
              ))}
            </select>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={autoFillSchedule}
            disabled={!roundSchedule[0]?.date || !roundSchedule[0]?.time}
          >
            Auto-fill rounds 2 to {rounds}
          </Button>
          <p className="text-xs text-muted-foreground">Set round 1 first, then click auto-fill.</p>
        </div>

        <div className="space-y-2">
          {roundSchedule.map((rs, i) => (
            <div key={rs.round} className="grid grid-cols-3 gap-2 items-center">
              <span className="text-sm font-medium text-ink">Round {rs.round}</span>
              <Input
                type="date"
                className={DATE_RING}
                aria-label={`Round ${rs.round} date`}
                value={rs.date}
                onChange={(e) => setRoundSchedule((prev) =>
                  prev.map((r, j) => j === i ? { ...r, date: e.target.value } : r)
                )}
              />
              <Input
                type="time"
                className={DATE_RING}
                aria-label={`Round ${rs.round} time`}
                value={rs.time}
                onChange={(e) => setRoundSchedule((prev) =>
                  prev.map((r, j) => j === i ? { ...r, time: e.target.value } : r)
                )}
              />
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            className={goldButtonClass}
            disabled={saving || !scheduleDirty}
            onClick={handleSaveSchedule}
          >
            {saving ? 'Saving…' : 'Save schedule'}
          </Button>
          <SavedNote show={savedPart === 'rounds'} />
        </div>
      </div>
    ),
    // Generate pairings
    pair: (
      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <Sparkles className="size-5 text-gold-ink" />
          <h2 className="text-lg font-bold text-ink">Pair the next round</h2>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {tournament?.pairing_system === 'fide'
            ? 'FIDE-style pairings (set on the Details tab).'
            : 'US Chess rules: score groups, top half against bottom half, colors evened out, no rematches.'}{' '}
          {tournament?.accelerated && (generateForm.section === ALL_SECTIONS ? sections.some((s) => nextRoundFor(s.name) <= 2) : nextRoundFor(generateForm.section) <= 2) ? ' Accelerated for rounds 1 and 2.' : ''}{' '}
          Requested byes become half-point byes. You can swap or edit any pairing afterward.
        </p>
        {(() => {
          const rounds = tournament?.rounds ?? 0
          if (tournament?.accelerated || rounds < 3) return null
          const big = sections
            .filter((s) => nextRoundFor(s.name) === 1)
            .map((s) => ({ name: s.name, n: roster.filter((p) => !p.withdrawn_at && p.section === s.name).length }))
            .filter((s) => s.n > 2 ** rounds)
          if (big.length === 0) return null
          return (
            <p className="mt-2 rounded-md border border-lca-gold/40 bg-lca-gold/10 px-3 py-2 text-xs text-ink">
              {big.map((s) => `${s.name} (${s.n} players)`).join(', ')} in {rounds} rounds may finish with more than one
              perfect score. Consider accelerated pairings (Details tab, Pairing rules) before pairing round 1.
            </p>
          )
        })()}
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="gen-section">Section</Label>
            <select
              id="gen-section"
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              value={generateForm.section}
              onChange={(e) => setGenerateForm((p) => ({ ...p, section: e.target.value }))}
            >
              {sections.length > 1 && <option value={ALL_SECTIONS}>All sections</option>}
              {sections.map((s) => (
                <option key={s.name} value={s.name}>{s.name}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Round</Label>
            {allSections && new Set(sections.map((s) => nextRoundFor(s.name))).size > 1 ? (
              <p className="rounded-md border bg-muted/30 px-3 py-2 text-xs text-ink">
                {sections.map((s) => `${s.name}: ${finished(s.name) ? 'all rounds paired' : `Rd ${nextRoundFor(s.name)}`}`).join(' · ')}
              </p>
            ) : (
              <p className="rounded-md border bg-muted/30 px-3 py-2 text-sm font-medium text-ink">
                {finished(allSections ? sections[0]?.name ?? '' : generateForm.section) ? (
                  `All ${tournament.rounds} rounds are paired`
                ) : (
                  <>
                    Round {nextRoundFor(allSections ? sections[0]?.name ?? '' : generateForm.section)}
                    <span className="font-normal text-muted-foreground"> of {tournament?.rounds}</span>
                  </>
                )}
              </p>
            )}
          </div>
          <div className="flex flex-col justify-end gap-2">
            {(toPair.length > 0 || extra.length === 0) && (
              <Button
                type="button"
                className={cn('w-full', goldButtonClass)}
                disabled={generating}
                onClick={() => handleGeneratePairings()}
              >
                {generating
                  ? 'Pairing…'
                  : allSections
                    ? (nextRounds.size === 1 ? `Pair round ${[...nextRounds][0]}, all sections` : 'Pair next round, all sections')
                    : `Pair round ${nextRoundFor(generateForm.section)}`}
              </Button>
            )}
            {extra.map((name) => (
              <Button key={name} type="button" variant="outline" className="w-full" disabled={generating} onClick={() => handleExtraRound(name)}>
                Pair an extra round in {name}
              </Button>
            ))}
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground sm:col-span-3">
            <input
              type="checkbox"
              checked={onlyCheckedIn}
              onChange={(e) => {
                chooseOnlyCheckedIn(e.target.checked)
              }}
            />
            Only pair checked-in players
            {onlyCheckedIn && (
              <span className="text-xs">
                ({roster.filter((p) => p.checked_in_at && !p.withdrawn_at && (generateForm.section === ALL_SECTIONS || p.section === generateForm.section)).length} checked in{generateForm.section === ALL_SECTIONS ? '' : ` in ${generateForm.section}`})
              </span>
            )}
          </label>
          {!notesBesideResults && pairingNotes.length > 0 && (
            <ul className="space-y-1 rounded-lg border border-lca-gold/40 bg-lca-gold/10 px-3 py-2 text-sm text-ink sm:col-span-3">
              {pairingNotes.map((note) => <li key={note}>{note}</li>)}
            </ul>
          )}
        </div>
      </div>
    ),
    publish: FEATURES.publishRounds && id ? <PublishCard tournamentId={id} games={games} canEdit={!viewOnly} /> : null,
    // Manual pairing
    manual: (
      <details className="rounded-xl border bg-card p-6 shadow-sm">
        <summary className="min-h-11 cursor-pointer py-2 text-lg font-bold text-ink">
          Manual pairing override
        </summary>
        <form onSubmit={handleAddPairing} className="mt-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <Label>Round</Label>
              <Input type="number" min={1} aria-label="Round" value={pairingRound}
                onChange={(e) => setPairingForm((p) => ({ ...p, round: e.target.value }))} required />
            </div>
            <div className="space-y-2">
              <Label>Section</Label>
              <select aria-label="Section" className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                value={pairingForm.section}
                onChange={(e) => setPairingForm((p) => ({ ...p, section: e.target.value, round: null, board: null, whiteMemberId: '', blackMemberId: '' }))}>
                {sections.map((s) => (
                  <option key={s.name} value={s.name}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label>Board</Label>
              <Input type="number" min={1} aria-label="Board" value={pairingBoard}
                onChange={(e) => setPairingForm((p) => ({ ...p, board: e.target.value }))} required />
            </div>
            <div className="space-y-2">
              <Label>White</Label>
              <select aria-label="White" className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                value={pairingForm.whiteMemberId}
                onChange={(e) => setPairingForm((p) => ({ ...p, whiteMemberId: e.target.value }))}>
                <option value="">Select player…</option>
                {roster
                  .filter((p) => !p.withdrawn_at && p.section === pairingForm.section)
                  .map((p) => (
                    <option key={p.member_id} value={p.member_id}>
                      {p.full_name}{p.uscf_rating != null ? ` (${p.uscf_rating})` : ''}
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label>Black (empty = bye)</Label>
              <select aria-label="Black (empty = bye)" className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                value={pairingForm.blackMemberId}
                onChange={(e) => setPairingForm((p) => ({ ...p, blackMemberId: e.target.value }))}>
                <option value="">Bye</option>
                {roster
                  .filter((p) => !p.withdrawn_at && p.section === pairingForm.section)
                  .map((p) => (
                    <option key={p.member_id} value={p.member_id}>
                      {p.full_name}{p.uscf_rating != null ? ` (${p.uscf_rating})` : ''}
                    </option>
                  ))}
              </select>
            </div>
          </div>
          <Button type="submit" variant="outline" className="mt-4" disabled={savingPairings}>
            {savingPairings ? 'Saving...' : 'Add manual pairing'}
          </Button>
        </form>
      </details>
    ),
    // Pairings & results
    results: (
      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-ink">Pairings &amp; results</h2>
          {sectionsInGames.length > 0 && (
            <div className="flex items-center gap-2">
              <select
                aria-label="Section to delete pairings for"
                className="rounded-md border bg-background px-2 py-1 text-sm"
                value={deleteSection}
                onChange={(e) => setDeleteSection(e.target.value)}
              >
                {sectionsInGames.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={deletingRound || deleteLastRound == null}
                onClick={handleDeleteLastRound}
              >
                <Trash2 className="mr-1 size-3.5" />
                {deleteLastRound != null
                  ? `Delete Rd ${deleteLastRound} pairings`
                  : 'No rounds'}
              </Button>
            </div>
          )}
        </div>
        <ResultsEntry
          games={games}
          sections={sections.map((sec) => sec.name)}
          onResult={handleResultChange}
          onSwap={handleSwapColors}
          next={{
            sections: (name) => !finished(name) && hasPlayers(name),
            pair: (names) => { void handleGeneratePairings(names) },
            busy: generating,
            notes: notesBesideResults ? pairingNotes : [],
          }}
          byes={{
            unpaired: (section, round) => {
              const placed = new Set(games.filter((g) => g.section === section && g.round === round).flatMap((g) => [g.white_member_id, g.black_member_id]))
              return roster
                .filter((p) => p.section === section && !p.withdrawn_at && !placed.has(p.member_id))
                .map((p) => ({ id: p.member_id, name: p.full_name }))
            },
            give: (section, round, memberId, bye, board) => { void handleBye(section, round, memberId, bye, board) },
          }}
          tournamentId={id}
          savedGameId={savedGameId}
        />
      </div>
    ),
  }
  return (
    <ViewOnlyFieldset viewOnly={viewOnly}>
    <div className="space-y-8">
      {roundsOrder(FEATURES.roundsResultsFirst, games.length).map((card) => <Fragment key={card}>{cards[card]}</Fragment>)}
    </div>
    </ViewOnlyFieldset>
  )
}
