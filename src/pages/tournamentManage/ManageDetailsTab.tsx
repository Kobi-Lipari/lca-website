// src/pages/tournamentManage/ManageDetailsTab.tsx
// The Details tab of the tournament manage page, moved unchanged out of
// src/pages/TournamentManagePage.tsx. Its state and handlers come from
// the page's useManageEditor, and the event is the one the page has loaded.
import { AlertTriangle, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { ViewOnlyFieldset } from '@/lib/viewOnly'
import { SectionRulesEditor } from '@/areas/events/components/SectionRulesEditor'
import { PrizesEditor } from '@/areas/events/components/PrizesEditor'
import { FeeNotice } from '@/areas/admin/components/FeeNotice'
import { AnnounceAskPanel } from '@/areas/clubs/components/AnnounceAskPanel'
import { clubPagesOn } from '@/areas/clubs/switches'
import { SECTION_PRESETS, TIME_CONTROL_PRESETS } from '@/areas/events/manageForm'
import type { ApiTournamentDetail } from '@/lib/api'
import { FEATURES } from '@/lib/features'
import { END_BEFORE_START_MESSAGE, endBeforeStart } from '@domain/events/basics'
import { CancelEventCard } from './CancelEventCard'
import { DATE_RING, goldButtonClass } from './classes'
import { SavedNote } from './SavedNote'
import type { ManageEditorState } from '@/pages/TournamentManagePage'

interface ManageDetailsTabProps {
  m: ManageEditorState
  tournament: ApiTournamentDetail
}

export function ManageDetailsTab({ m, tournament }: ManageDetailsTabProps) {
  const {
    viewOnly, detailsDirty, name, setName, date, setDate, endDate, setEndDate, location, setLocation,
    venue, setVenue, maxPlayers, setMaxPlayers, setIsRated, isRated, stateChampionship,
    setStateChampionship, pairingSystem, accelerated, keepApart, setPairingSystem, setAccelerated,
    setKeepApart, snapshot, description, setDescription, setTimeControl, setCustomTimeControl,
    timeControl, customTimeControl, addSectionPreset, sections, customPreset, setCustomPreset,
    addCustomSection, addSectionButton, setSections, feeBoxes, updateSectionFee, updateSectionPrize,
    removeSection, feeNoticeShows, keepLoadedPrices, askForPayoutAccount, payoutAsked,
    standingFeeNote, setCustomDetails, customDetails, saving, savedPart, handleSaveDetails,
    resetFormsFromSnapshot, id, waitState, myRole, creatorMayDelete, deleteConfirmName,
    setDeleteConfirmName, deletingTournament, handleDeleteTournament,
  } = m
  // After a cancel or a restore the event is read again. Either leaves registration closed, so the Registration tab's
  // form and its saved copy are set to match, and the tab does not show an unsaved change nobody made.
  const onCancelChanged = async () => {
    await m.refreshLive()
    m.setRegistrationStatus('closed')
    m.setSnapshot((now) => (now ? { ...now, registrationStatus: 'closed' } : now))
  }
  return (
    <ViewOnlyFieldset viewOnly={viewOnly}>
    {/* A box of its own, so the gaps between the sections hold inside the view-only fieldset as well. */}
    <div className="space-y-8">
      <div className="rounded-xl border bg-card p-6 shadow-sm space-y-8">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-lg font-bold text-ink">Tournament details</h2>
          {detailsDirty && (
            <span className="text-xs font-medium text-warn-600">Unsaved changes</span>
          )}
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="d-name">Tournament name</Label>
            <Input id="d-name" value={name} required
              onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="d-date">Start date</Label>
            <Input id="d-date" type="date" className={DATE_RING} value={date} required
              onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="d-end-date">End date (optional)</Label>
            <Input id="d-end-date" type="date" className={DATE_RING} value={endDate}
              onChange={(e) => setEndDate(e.target.value)} />
            {endBeforeStart(date, endDate)
              ? <p role="alert" className="text-xs text-destructive">{END_BEFORE_START_MESSAGE}</p>
              : <p className="text-xs text-muted-foreground">Leave blank for one-day events.</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="d-location">Location (city)</Label>
            <Input id="d-location" value={location} required
              onChange={(e) => setLocation(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="d-venue">Venue (optional)</Label>
            <Input id="d-venue" value={venue} placeholder="e.g. Broadmoor Methodist Church"
              onChange={(e) => setVenue(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="d-max">Max players (optional)</Label>
            <Input id="d-max" type="number" min={2} value={maxPlayers} placeholder="No cap"
              onChange={(e) => setMaxPlayers(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Rating type</Label>
            <div className="flex gap-2">
              <button type="button"
                onClick={() => setIsRated(true)}
                className={cn('flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                  isRated ? 'border-brand-navy bg-brand-navy text-white dark:border-lca-gold' : 'border-border text-muted-foreground')}
              >US Chess rated</button>
              <button type="button"
                onClick={() => setIsRated(false)}
                className={cn('flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                  !isRated ? 'border-brand-navy bg-brand-navy text-white dark:border-lca-gold' : 'border-border text-muted-foreground')}
              >Unrated</button>
            </div>
            <label className="flex min-h-11 items-center gap-2 text-sm text-ink">
              <input type="checkbox" checked={stateChampionship} onChange={(e) => setStateChampionship(e.target.checked)} />
              State championship
              <span className="text-xs text-muted-foreground">(badged, and listed on the State champions page)</span>
            </label>
            <details className="text-xs text-muted-foreground">
              <summary className="min-h-11 cursor-pointer select-none py-3.5">
                Pairing rules: {pairingSystem === 'fide' ? 'FIDE-style' : 'US Chess'}
                {accelerated ? ' · accelerated' : ''}
                {keepApart === 'none' ? '' : keepApart === 'family_club' && !clubPagesOn() ? ' · keep families and clubmates apart' : ' · keep families apart'}
              </summary>
              <div className="mt-2 space-y-1.5">
                <label className="flex min-h-11 items-center gap-2">
                  <input type="radio" name="pairing-system" checked={pairingSystem === 'uscf'} onChange={() => setPairingSystem('uscf')} />
                  US Chess (recommended for US Chess-rated events)
                </label>
                <label className="flex min-h-11 items-center gap-2">
                  <input type="radio" name="pairing-system" checked={pairingSystem === 'fide'} onChange={() => setPairingSystem('fide')} />
                  FIDE-style (strict color rules; for FIDE-rated or international-format events)
                </label>
                <label className="mt-3 flex min-h-11 items-start gap-2">
                  <input type="checkbox" className="mt-0.5" checked={accelerated} onChange={(e) => setAccelerated(e.target.checked)} />
                  <span>
                    Accelerated pairings for rounds 1 and 2
                    <span className="block text-muted-foreground">
                      The top half by rating is paired as if it had an extra point, so the strongest players meet each
                      other sooner. Useful when there are more players than the rounds can sort out.
                    </span>
                  </span>
                </label>
                <div className="mt-3">
                  <p className="mb-1">Try to keep apart:</p>
                  {/* With the club pages on a player is no longer tied to a club: the middle choice is not
                      drawn, an event stored as family_club shows Family members and pairs as one, and the
                      stored value is written over only when the director picks Nobody. */}
                  {([['family', 'Family members (parents, children, siblings on one account)'], ['family_club', 'Family members and players from the same club'], ['none', 'Nobody']] as const).filter(([v]) => v !== 'family_club' || !clubPagesOn()).map(([v, label]) => (
                    <label key={v} className="flex min-h-11 items-center gap-2">
                      <input
                        type="radio"
                        name="keep-apart"
                        checked={keepApart === v || (v === 'family' && keepApart === 'family_club' && clubPagesOn())}
                        onChange={() => setKeepApart(v === 'family' && clubPagesOn() && snapshot?.keepApart === 'family_club' ? 'family_club' : v)}
                      />
                      {label}
                    </label>
                  ))}
                  <p className="mt-1 text-muted-foreground">Only when a pairing just as fair exists; scores always come first.</p>
                </div>
              </div>
            </details>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="d-description">Description</Label>
            <textarea
              id="d-description"
              className="w-full rounded-md border bg-background px-3 py-2 text-sm min-h-[100px]"
              value={description}
              placeholder="Shown on the public tournament page."
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>

        {/* Time control */}
        <div className="space-y-3">
          <Label>Time control</Label>
          <div className="flex flex-wrap gap-2">
            {TIME_CONTROL_PRESETS.map((tc) => (
              <button
                key={tc}
                type="button"
                onClick={() => { setTimeControl(tc); setCustomTimeControl('') }}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  timeControl === tc
                    ? 'border-brand-navy bg-brand-navy text-white dark:border-lca-gold'
                    : 'border-border text-muted-foreground hover:border-lca-gold hover:text-ink',
                )}
              >
                {tc}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              placeholder="Custom time control (e.g. G/45+15)…"
              aria-label="Custom time control"
              value={customTimeControl}
              onChange={(e) => {
                setCustomTimeControl(e.target.value)
                setTimeControl(e.target.value)
              }}
            />
          </div>
          {timeControl && !TIME_CONTROL_PRESETS.includes(timeControl) && (
            <p className="text-xs text-muted-foreground">
              Custom: <span className="font-medium text-foreground">{timeControl}</span>
            </p>
          )}
        </div>

        {/* Sections */}
        <div className="space-y-3">
          <Label>Sections</Label>
          <div className="flex flex-wrap gap-2">
            {SECTION_PRESETS.map((presetName) => (
              <button
                key={presetName}
                type="button"
                onClick={() => addSectionPreset(presetName)}
                disabled={sections.some((s) => s.name === presetName)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  sections.some((s) => s.name === presetName)
                    ? 'border-brand-navy bg-brand-navy text-white dark:border-lca-gold cursor-default'
                    : 'border-border text-muted-foreground hover:border-lca-gold hover:text-ink',
                )}
              >
                {presetName}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              placeholder="Custom section name…"
              aria-label="Custom section name"
              value={customPreset}
              onChange={(e) => setCustomPreset(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustomSection() } }}
            />
            <Button ref={addSectionButton} type="button" variant="outline" onClick={addCustomSection}>
              <Plus className="size-4" />Add
            </Button>
          </div>

          {sections.length > 0 && (
            <div className="rounded-lg border overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="px-3 py-2 text-left font-semibold">Section</th>
                    <th className="px-3 py-2 text-left font-semibold">Who can enter</th>
                    <th className="px-3 py-2 text-left font-semibold">Entry fee ($)</th>
                    <th className="px-3 py-2 text-left font-semibold">Prizes</th>
                    <th className="px-3 py-2 w-8"></th>
                  </tr>
                </thead>
                <tbody>
                  {sections.map((s) => (
                    <tr key={s.name} className="border-b last:border-0 align-top">
                      <td className="px-3 py-2 font-medium">{s.name}</td>
                      <td className="px-3 py-2">
                        <SectionRulesEditor
                          section={s}
                          onChange={(next) => setSections((prev) => prev.map((x) => (x.name === s.name ? next : x)))}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          ref={(box) => {
                            if (box) feeBoxes.current.set(s.name, box)
                            else feeBoxes.current.delete(s.name)
                          }}
                          type="number"
                          min={0}
                          className="h-8 w-24"
                          aria-label={`Entry fee for ${s.name}`}
                          value={s.entryFee}
                          onChange={(e) => updateSectionFee(s.name, e.target.value)}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          className="h-8 w-32"
                          placeholder="Prize fund text"
                          aria-label={`Prize fund text for ${s.name}`}
                          title='Shown on the public page, e.g. "$500 based on 40". Leave blank to show the total of the prizes below.'
                          value={s.prizeFund ?? ''}
                          onChange={(e) => updateSectionPrize(s.name, e.target.value)}
                        />
                        <div className="mt-1.5">
                          <PrizesEditor
                            section={s}
                            onChange={(next) => setSections((prev) => prev.map((x) => (x.name === s.name ? next : x)))}
                          />
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => removeSection(s.name)}
                          aria-label={`Remove section ${s.name}`}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {feeNoticeShows && (
            <FeeNotice kind="needs-account" onKeepFree={keepLoadedPrices} onAskForAccount={askForPayoutAccount} asked={payoutAsked} />
          )}
          {standingFeeNote && sections.length > 0 && <FeeNotice kind="accepted" />}
        </div>

        {/* Custom detail sections */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label>Additional details</Label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCustomDetails((prev) => [...prev, { title: '', body: '' }])}
            >
              <Plus className="size-4 mr-1" />Add section
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Add any extra info like parking, prizes, schedule notes, etc.</p>
          {customDetails.map((cd, i) => (
            <div key={i} className="rounded-lg border p-4 space-y-2">
              <div className="flex items-center gap-2">
                <Input
                  placeholder="Section title (e.g. Prizes)"
                  aria-label={`Additional section ${i + 1} title`}
                  value={cd.title}
                  onChange={(e) => setCustomDetails((prev) =>
                    prev.map((d, j) => j === i ? { ...d, title: e.target.value } : d)
                  )}
                />
                <button
                  type="button"
                  onClick={() => setCustomDetails((prev) => prev.filter((_, j) => j !== i))}
                  aria-label={`Remove additional section ${i + 1}`}
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
              <textarea
                className="w-full rounded-md border bg-background px-3 py-2 text-sm min-h-[80px]"
                placeholder="Details…"
                aria-label={`Additional section ${i + 1} details`}
                value={cd.body}
                onChange={(e) => setCustomDetails((prev) =>
                  prev.map((d, j) => j === i ? { ...d, body: e.target.value } : d)
                )}
              />
            </div>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <Button
            type="button"
            className={goldButtonClass}
            disabled={saving || !detailsDirty || feeNoticeShows}
            onClick={handleSaveDetails}
          >
            {saving ? 'Saving…' : 'Save details'}
          </Button>
          <SavedNote show={savedPart === 'details'} />
          {detailsDirty && !saving && (
            <Button type="button" variant="outline" onClick={resetFormsFromSnapshot}>
              Discard changes
            </Button>
          )}
        </div>
      </div>

      {/* With mailAsk on, "Ask LCA to announce this" (change G of the mail work), under the event's details, where the approval panel above has already said whether LCA approved it. The server decides who sees it; an observer sees its state line only. It is read again when the approval moves, since that decides whether LCA may be asked. */}
      {id && <AnnounceAskPanel key={waitState} eventId={id} eventName={tournament.name} viewOnly={viewOnly} />}

      {/* Cancel event (the cancelEvent switch): for everyone who manages the event; the server decides. It deletes nothing, so it sits above the danger zone, not in it. */}
      {FEATURES.cancelEvent && id && (
        <CancelEventCard tournamentId={id} viewOnly={viewOnly} eventName={tournament.name} finished={tournament.status === 'completed'} cancelledAt={tournament.cancelled_at ?? null} canRefund={m.authRole === 'lca_admin'} onChanged={onCancelChanged} />
      )}

      {/* Danger zone: an LCA admin sees it, and with standingDirectors on so does the creator of an unpublished draft with no entries. The server's DELETE decides who may delete. */}
      {(myRole === 'lca_admin' || creatorMayDelete) && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-5 text-destructive" />
            <h2 className="text-lg font-bold text-destructive">Danger zone</h2>
          </div>
          <p className="text-sm text-muted-foreground">
            Deleting this tournament permanently removes all registrations, pairings,
            results, and director assignments. This cannot be undone. Stripe payments
            are not refunded automatically.
          </p>
          <div className="space-y-2 max-w-md">
            <Label htmlFor="delete-confirm">
              Type <span className="font-semibold text-foreground">{tournament.name}</span> to confirm
            </Label>
            <Input
              id="delete-confirm"
              value={deleteConfirmName}
              placeholder={tournament.name}
              onChange={(e) => setDeleteConfirmName(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="destructive"
            disabled={deletingTournament || deleteConfirmName.trim() !== tournament.name}
            onClick={handleDeleteTournament}
          >
            <Trash2 className="mr-1 size-4" />
            {deletingTournament ? 'Deleting…' : 'Delete tournament'}
          </Button>
        </div>
      )}
    </div>
    </ViewOnlyFieldset>
  )
}
