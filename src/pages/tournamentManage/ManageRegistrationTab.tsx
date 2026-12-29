// src/pages/tournamentManage/ManageRegistrationTab.tsx
// The Registration tab of the tournament manage page, moved unchanged out of
// src/pages/TournamentManagePage.tsx. Its state and handlers come from
// the page's useManageEditor, and the event is the one the page has loaded.
import { useState } from 'react'
import { UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { FEATURES } from '@/lib/features'
import { ViewOnlyFieldset } from '@/lib/viewOnly'
import { FeeNotice } from '@/areas/admin/components/FeeNotice'
import { WAITING_FOR_APPROVAL } from '@domain/events/approval'
import { gradeNote } from '@/areas/events/manageForm'
import type { ApiManageRosterPlayer, ApiTournamentDetail } from '@/lib/api'
import { CheckInList } from './CheckInList'
import { CHOSEN, DATE_RING, goldButtonClass } from './classes'
import { SavedNote } from './SavedNote'
import type { ManageEditorState } from '@/pages/TournamentManagePage'
import { isCancelled } from '@domain/events/cancelled'

interface ManageRegistrationTabProps {
  m: ManageEditorState
  tournament: ApiTournamentDetail
  activeRoster: ApiManageRosterPlayer[]
  checkedInCount: number
  roundsCount: number
}

export function ManageRegistrationTab({ m, tournament, activeRoster, checkedInCount, roundsCount }: ManageRegistrationTabProps) {
  const {
    viewOnly, registrationDirty, publishHeld, setIsVisible, isVisible, registrationStatus,
    setRegistrationStatus, registrationClosesAt, setRegistrationClosesAt, earlyBox, pricing,
    setPricing, lateBox, feeNoticeShows, keepLoadedPrices, askForPayoutAccount, payoutAsked,
    showMembershipSwitch, requiresMembership, setRequiresMembership, saving,
    handleSaveRegistrationSettings, savedPart, roster, rosterSaving, handleRosterUpdate, isRated, sections,
    waitlist, offering, handleOfferSpot, handleAddWalkIn, walkIn, setWalkIn, handleWalkInLookup,
    walkInLookingUp, walkInLookupNote, setWalkInLookupNote, walkInAdded, setWalkInMarkPaid, walkInMarkPaid, walkInSaving, authRole, walkInCheckIn, setWalkInCheckIn,
  } = m
  // Only an LCA admin may mark an entry refunded, or change one that is (functions/api/registrations/[id].ts).
  const canRefund = authRole === 'lca_admin'
  // A cancelled event takes no new player: no offer, no reinstatement, no walk-in.
  const cancelled = isCancelled(tournament.cancelled_at)
  // Said at the field, in place of the browser's own bubble, which opens under the sticky header.
  const [needsId, setNeedsId] = useState(false)
  // On a phone the check-in list above already holds everyone still in the event, so the table waits behind a button.
  // It is not tucked away with the list off, or for someone who may only look, whose buttons are all off.
  const [showAll, setShowAll] = useState(false)
  const tucked = FEATURES.checkInList && !viewOnly
  const goToWalkIn = () => {
    const field = document.getElementById('wi-uscf')
    field?.scrollIntoView({ block: 'center' })
    field?.focus({ preventScroll: true })
  }
  return (
    <ViewOnlyFieldset viewOnly={viewOnly}>
    <div className="space-y-8">
      {/* Check-in for a phone at the door (the checkInList switch): first on the tab, since on event day it is the tab's work. */}
      {!cancelled && !viewOnly && (
        <Button type="button" variant="outline" aria-label="Add walk-in: go to the form" onClick={goToWalkIn}>
          <UserPlus className="mr-1.5 size-4 text-gold-ink" aria-hidden="true" />Add walk-in
        </Button>
      )}
      {FEATURES.checkInList && (
        <CheckInList
          roster={roster}
          sections={sections.map((s) => s.name)}
          saving={rosterSaving}
          onCheckIn={(player, checkedIn) => {
            // Taking a check-in back is asked about first: on a phone the button is easy to press twice.
            if (!checkedIn && !window.confirm(`Undo check-in for ${player.full_name}?`)) return
            void handleRosterUpdate(player, { checkedIn })
          }}
          onChange={(player, patch) => { void handleRosterUpdate(player, patch) }}
          rounds={roundsCount}
          canRefund={canRefund}
        />
      )}
      <div className="rounded-xl border bg-card p-6 shadow-sm space-y-6">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-lg font-bold text-ink">Visibility &amp; registration</h2>
          {registrationDirty && (
            <span className="text-xs font-medium text-warn-600">Unsaved changes</span>
          )}
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          {publishHeld ? (
            <div className="space-y-2">
              <Label>Visibility</Label>
              <p className="text-sm text-ink">Hidden (draft). {WAITING_FOR_APPROVAL}</p>
            </div>
          ) : (
          <div className="space-y-2">
            <Label>Visibility</Label>
            <div className="flex gap-2">
              <button type="button"
                onClick={() => setIsVisible(true)}
                aria-pressed={isVisible}
                className={cn('flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                  isVisible ? CHOSEN : 'border-border text-muted-foreground hover:border-ink/40')}
              >Visible to public</button>
              <button type="button"
                onClick={() => setIsVisible(false)}
                aria-pressed={!isVisible}
                className={cn('flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                  !isVisible ? CHOSEN : 'border-border text-muted-foreground hover:border-ink/40')}
              >Hidden (draft)</button>
            </div>
          </div>
          )}
          <div className="space-y-2">
            <Label>Registration status</Label>
            <select
              aria-label="Registration status"
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              value={registrationStatus}
              onChange={(e) => setRegistrationStatus(e.target.value)}
            >
              <option value="draft">Draft: not open</option>
              <option value="open">Open: accepting registrations</option>
              <option value="closed">Closed</option>
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="reg-closes">Auto-close registration at</Label>
            <Input
              id="reg-closes"
              type="datetime-local"
              className={DATE_RING}
              value={registrationClosesAt}
              onChange={(e) => setRegistrationClosesAt(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">Registration will automatically close at this time.</p>
          </div>
        </div>
        <div className="space-y-3 border-t pt-5">
          <div>
            <Label>Early-entry discount and late fee</Label>
            <p className="mt-1 text-xs text-muted-foreground">
              Optional. Applied to every section's entry fee at checkout, never below free. Times are Central.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="p-early" className="text-xs">Early-entry discount ($)</Label>
              <Input id="p-early" ref={earlyBox} type="number" min={0} placeholder="0" value={pricing.earlyDiscount}
                onChange={(e) => setPricing((p) => ({ ...p, earlyDiscount: e.target.value }))} />
              <Input type="datetime-local" className={DATE_RING} aria-label="Early entry ends" value={pricing.earlyDeadline}
                onChange={(e) => setPricing((p) => ({ ...p, earlyDeadline: e.target.value }))} />
              <p className="text-[11px] text-muted-foreground">Until this time.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-late" className="text-xs">Late fee ($)</Label>
              <Input id="p-late" ref={lateBox} type="number" min={0} placeholder="0" value={pricing.lateFee}
                onChange={(e) => setPricing((p) => ({ ...p, lateFee: e.target.value }))} />
              <Input type="datetime-local" className={DATE_RING} aria-label="Late fee starts" value={pricing.lateAfter}
                onChange={(e) => setPricing((p) => ({ ...p, lateAfter: e.target.value }))} />
              <p className="text-[11px] text-muted-foreground">From this time on.</p>
            </div>
          </div>
          {Number(pricing.earlyDiscount) > 0 && !pricing.earlyDeadline && (
            <p className="text-xs text-warn-700">Set when early entry ends, or the discount won't apply.</p>
          )}
          {Number(pricing.lateFee) > 0 && !pricing.lateAfter && (
            <p className="text-xs text-warn-700">Set when the late fee starts, or it won't apply.</p>
          )}
          {feeNoticeShows && (
            <FeeNotice kind="needs-account" onKeepFree={keepLoadedPrices} onAskForAccount={askForPayoutAccount} asked={payoutAsked} />
          )}
        </div>
        {showMembershipSwitch && (
          <div className="space-y-2 border-t pt-5">
            <Label>LCA membership</Label>
            <label className="flex min-h-11 items-start gap-2 text-sm text-ink">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={requiresMembership}
                onChange={(e) => setRequiresMembership(e.target.checked)}
              />
              <span>
                Players need a current LCA membership to enter
                <span className="block text-xs text-muted-foreground">
                  {requiresMembership
                    ? 'Required: every player must hold an LCA membership on the day of the event.'
                    : 'Not required: anyone may enter, member or not.'}
                </span>
              </span>
            </label>
          </div>
        )}
        {registrationStatus === 'open' && !isVisible && (
          <p role="status" className="rounded-lg border border-lca-gold/40 bg-lca-gold/10 px-3 py-2 text-sm text-ink">
            Registration is open, but this event is hidden. Players will not find it to register until you make it visible.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            className={goldButtonClass}
            disabled={saving || !registrationDirty || feeNoticeShows}
            onClick={handleSaveRegistrationSettings}
          >
            {saving ? 'Saving…' : 'Save registration settings'}
          </Button>
          <SavedNote show={savedPart === 'registration'} />
        </div>
      </div>

      {/* Roster: check-in, editing, withdrawal */}
      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <h2 className="text-lg font-bold text-ink">
          Registered players ({activeRoster.length})
          <span className="ml-2 text-sm font-normal text-muted-foreground">
            · {checkedInCount} checked in
          </span>
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Withdrawing removes a player from future pairings. Played games stand.{' '}
          {canRefund
            ? 'Refunds are handled manually in the Stripe dashboard. Nothing is refunded automatically.'
            : 'Nothing is refunded automatically: an LCA admin makes refunds and marks them here.'}
        </p>
        {roster.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">No players registered yet.</p>
        ) : (
          <>
          {tucked && (
            <Button type="button" variant="outline" className="mt-4 min-h-11 sm:hidden" aria-expanded={showAll} aria-controls="all-players" onClick={() => setShowAll((v) => !v)}>
              {showAll ? 'Hide all players' : 'Show all players'}
            </Button>
          )}
          <div id="all-players" className={cn('mt-4 overflow-x-auto', tucked && !showAll && 'max-sm:hidden')}>
            <table className="w-full min-w-[840px] text-left text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-3 py-2 font-semibold">Check-in</th>
                  <th className="px-3 py-2 font-semibold">Name</th>
                  <th className="px-3 py-2 font-semibold">US Chess ID</th>
                  <th className="px-3 py-2 font-semibold">Rating</th>
                  <th className="px-3 py-2 font-semibold">Section</th>
                  <th className="px-3 py-2 font-semibold">Payment</th>
                  <th className="px-3 py-2 font-semibold">Bye rounds</th>
                  <th className="px-3 py-2 font-semibold"></th>
                </tr>
              </thead>
              <tbody>
                {roster.map((player) => {
                  const busy = rosterSaving === player.registration_id
                  const withdrawn = !!player.withdrawn_at
                  return (
                    <tr key={player.registration_id} className={cn('border-b', withdrawn && 'opacity-50')}>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          disabled={busy || withdrawn}
                          onClick={() => handleRosterUpdate(player, { checkedIn: !player.checked_in_at })}
                          aria-pressed={!!player.checked_in_at}
                          aria-label={`${player.checked_in_at ? 'Present' : 'Check in'}: ${player.full_name}`}
                          className={cn(
                            'whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                            player.checked_in_at
                              ? 'border-ok-fill bg-ok-fill text-white'
                              : 'border-border text-muted-foreground hover:border-emerald-600/50',
                            withdrawn && 'opacity-40 cursor-not-allowed',
                          )}
                        >
                          {player.checked_in_at ? '✓ Present' : 'Check in'}
                        </button>
                      </td>
                      <td className="px-3 py-2 font-medium">
                        {player.full_name}
                        {withdrawn && (
                          <span className="ml-2 rounded-full bg-bad-100 px-2 py-0.5 text-[10px] font-medium text-bad-700">
                            Withdrawn
                          </span>
                        )}
                        {player.grade && (
                          <span className="ml-2 text-xs font-normal text-ok-700" title={`Confirmed ${gradeNote(player.grade)} this school year`}>
                            ✓ grade
                          </span>
                        )}
                        {isRated && player.uscf_expiration && tournament && player.uscf_expiration.slice(0, 10) < tournament.date.slice(0, 10) && (
                          <span
                            className="ml-2 rounded-full bg-warn-100 px-2 py-0.5 text-[10px] font-medium text-warn-800"
                            title={`US Chess membership expires ${player.uscf_expiration.slice(0, 10)}`}
                          >
                            US Chess expired
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground font-mono text-xs">
                        {player.uscf_id ?? 'None'}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {player.uscf_rating ?? 'Unrated'}
                      </td>
                      <td className="px-3 py-2">
                        <select
                          aria-label={`Section for ${player.full_name}`}
                          className="rounded-md border bg-background px-2 py-1 text-sm"
                          value={player.section}
                          disabled={busy || withdrawn}
                          onChange={(e) => handleRosterUpdate(player, { section: e.target.value })}
                        >
                          {sections.map((s) => (
                            <option key={s.name} value={s.name}>{s.name}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <select
                          aria-label={`Payment status for ${player.full_name}`}
                          className={cn(
                            'rounded-md border px-2 py-1 text-xs font-medium',
                            player.payment_status === 'paid'
                              ? 'bg-ok-100 text-ok'
                              : player.payment_status === 'refunded'
                                ? 'bg-muted text-ink'
                                : 'bg-lca-gold/20 text-ink',
                          )}
                          value={player.payment_status}
                          // A withdrawn entry that was paid is where a refund is recorded, so an admin keeps this list for it.
                          disabled={busy || (!canRefund && (withdrawn || player.payment_status === 'refunded'))}
                          onChange={(e) =>
                            handleRosterUpdate(player, {
                              paymentStatus: e.target.value as 'paid' | 'pending' | 'refunded',
                            })
                          }
                        >
                          <option value="pending">pending</option>
                          <option value="paid">paid</option>
                          {/* The server takes a refund mark from an LCA admin only, so nobody else is offered it. */}
                          <option value="refunded" disabled={!canRefund}>{canRefund ? 'refunded' : 'refunded (admin)'}</option>
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        {/* One line, however narrow the screen: wrapped, four rounds made each row five times as tall on a phone. */}
                        <div className="flex gap-1">
                          {Array.from({ length: roundsCount }, (_, i) => i + 1).map((round) => {
                            const isSel = (player.bye_rounds ?? []).includes(round)
                            return (
                              <button
                                key={round}
                                type="button"
                                disabled={busy || withdrawn}
                                title={`Round ${round} bye`}
                                aria-label={`Round ${round} bye for ${player.full_name}`}
                                aria-pressed={isSel}
                                onClick={() => {
                                  const current = player.bye_rounds ?? []
                                  const next = isSel
                                    ? current.filter((r) => r !== round)
                                    : [...current, round].sort((a, b) => a - b)
                                  handleRosterUpdate(player, { byeRounds: next })
                                }}
                                className={cn(
                                  'size-6 shrink-0 rounded-full border text-[11px] font-medium transition-colors',
                                  isSel
                                    ? CHOSEN
                                    : 'border-border text-muted-foreground hover:border-ink/40',
                                )}
                              >
                                {round}
                              </button>
                            )
                          })}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        {!(cancelled && withdrawn) && <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() => handleRosterUpdate(player, { withdrawn: !withdrawn })}
                        >
                          {withdrawn ? 'Reinstate' : 'Withdraw'}
                        </Button>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* Waitlist */}
      {waitlist.length > 0 && (
        <div className="rounded-xl border bg-card p-6 shadow-sm">
          <h2 className="text-lg font-bold text-ink">Waitlist ({waitlist.length})</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            In the order they joined. Offering a spot moves the player into the event and emails them;
            paid sections get a payment link. Nobody on the waitlist has been charged.
          </p>
          <ol className="mt-4 divide-y rounded-lg border">
            {waitlist.map((p, i) => (
              <li key={p.registration_id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <span>
                  <span className="mr-2 text-muted-foreground">{i + 1}.</span>
                  <span className="font-medium">{p.full_name}</span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {p.section}{p.uscf_rating ? ` · ${p.uscf_rating}` : ' · unrated'}
                    {p.grade ? ` · confirmed ${gradeNote(p.grade)}` : ''}
                  </span>
                </span>
                <span className="flex gap-2">
                  {!cancelled && <Button type="button" size="sm" className={goldButtonClass}
                    disabled={offering === p.registration_id}
                    onClick={() => handleOfferSpot(p)}>
                    {offering === p.registration_id ? 'Offering…' : 'Offer spot'}
                  </Button>}
                  <Button type="button" size="sm" variant="outline"
                    disabled={rosterSaving === p.registration_id}
                    onClick={() => handleRosterUpdate(p, { withdrawn: true })}>
                    Remove
                  </Button>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Add walk-in */}
      {cancelled ? (
        <p className="text-sm text-muted-foreground">This event is cancelled, so no walk-in can be added and nobody can be put back in. Restore it on the Details tab first.</p>
      ) : (
        <div className="rounded-xl border bg-card p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <UserPlus className="size-5 text-gold-ink" />
            <h2 className="text-lg font-bold text-ink">Add walk-in player</h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Registers a player without a site account. Collect payment at the door.
          </p>
          <form
            onSubmit={(e) => { setNeedsId(false); void handleAddWalkIn(e) }}
            onInvalidCapture={(e) => {
              const field = e.target as HTMLInputElement
              m.setError(null)
              // Read from each field's validity: asking the form to check itself would fire this event again.
              const first = Array.from(e.currentTarget.elements).find((el) => (el as HTMLInputElement).validity?.valid === false) ?? field
              // A missing ID is said under its field, and no later field's bubble may take the focus from it.
              if (first.id === 'wi-uscf') e.preventDefault()
              // Only the first field the form refuses is brought into view.
              if (field !== first) return
              field.scrollIntoView({ block: 'center' })
              if (field.id !== 'wi-uscf') return
              field.focus({ preventScroll: true })
              setNeedsId(true)
            }}
            className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            <div className="space-y-2">
              <Label htmlFor="wi-uscf">US Chess ID {isRated ? '(required)' : '(optional)'}</Label>
              <div className="flex gap-1.5">
                <Input id="wi-uscf" value={walkIn.uscfId}
                  onChange={(e) => { setNeedsId(false); setWalkInLookupNote(''); setWalkIn((p) => ({ ...p, uscfId: e.target.value })) }}
                  required={isRated} aria-invalid={needsId || undefined} aria-describedby={needsId ? 'wi-uscf-error' : undefined} />
                <Button type="button" variant="outline" size="sm" className="shrink-0"
                  onClick={handleWalkInLookup}
                  disabled={walkInLookingUp || !walkIn.uscfId.trim()}>
                  {walkInLookingUp ? '…' : 'Look up'}
                </Button>
              </div>
              {needsId && <p id="wi-uscf-error" role="alert" className="text-sm text-destructive">Enter a US Chess ID. Rated events require it.</p>}
              <p role="status" className="text-sm text-ink">{walkInLookupNote}</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="wi-name">Full name</Label>
              <Input id="wi-name" value={walkIn.fullName}
                onChange={(e) => setWalkIn((p) => ({ ...p, fullName: e.target.value }))} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="wi-rating">Rating</Label>
              <Input id="wi-rating" type="number" value={walkIn.uscfRating}
                onChange={(e) => setWalkIn((p) => ({ ...p, uscfRating: e.target.value }))}
                placeholder="unrated" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="wi-section">Section</Label>
              <select id="wi-section" required
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                value={walkIn.section}
                onChange={(e) => setWalkIn((p) => ({ ...p, section: e.target.value }))}>
                <option value="">Select…</option>
                {sections.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name}{(s.entryFee ?? 0) > 0 ? `, $${s.entryFee}` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2 lg:col-span-2">
              <Label>Payment</Label>
              <div className="flex gap-2">
                <button type="button" onClick={() => setWalkInMarkPaid(true)} aria-pressed={walkInMarkPaid}
                  className={cn('flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                    walkInMarkPaid ? CHOSEN : 'border-border text-muted-foreground')}>
                  Paid (cash/check)
                </button>
                <button type="button" onClick={() => setWalkInMarkPaid(false)} aria-pressed={!walkInMarkPaid}
                  className={cn('flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                    !walkInMarkPaid ? CHOSEN : 'border-border text-muted-foreground')}>
                  Pending
                </button>
              </div>
            </div>
            {FEATURES.walkInCheckIn && (
              <label className="flex min-h-11 items-start gap-3 text-sm text-ink sm:col-span-2 lg:col-span-3">
                <input
                  type="checkbox"
                  className="mt-0.5 size-5 shrink-0"
                  checked={walkInCheckIn}
                  onChange={(e) => setWalkInCheckIn(e.target.checked)}
                />
                <span>
                  Check in now
                  <span className="block text-xs text-muted-foreground">
                    {walkInCheckIn
                      ? 'The player is here: they are marked present as they are added.'
                      : 'The player is added but not checked in. Check them in from the list when they arrive.'}
                  </span>
                </span>
              </label>
            )}
            <div className="sm:col-span-2 lg:col-span-3">
              <Button type="submit" className={goldButtonClass} disabled={walkInSaving}>
                {walkInSaving ? 'Adding…' : 'Add walk-in'}
              </Button>
              <p role="status" className="mt-2 text-sm font-medium text-ok">{walkInAdded}</p>
            </div>
          </form>
        </div>
      )}
    </div>
    </ViewOnlyFieldset>
  )
}
