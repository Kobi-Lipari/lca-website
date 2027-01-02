// src/pages/TournamentDetailPage.tsx
import { LoadNotice, SlowPage } from '@/components/LoadNotice'; import { moneyWords } from '@domain/events/cancel'
import { useSlow } from '@/hooks/useSlow'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft, Bell, BellOff, Calendar, Check, CheckCircle2, Clock, MapPin, Users, X, ChevronRight,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/contexts/auth-context'
import { FollowStar } from '@/areas/live/components/FollowStar'
import { isFinishProfileRefusal, useFinishProfileFirst } from '@/components/auth/useFinishProfileFirst'
import {
  checkTournamentPayment,
  createRegistration,
  getTournament,
  optInTournamentReminder,
  optOutTournamentReminder,
  getTournamentReminderStatus,
  payRegistration,
  updateRegistration,
  updateRegistrationByes, updateMe,
  type ApiMyRegistration,
  type ApiRosterPlayer,
  type ApiTournamentDetail,
  type ApiTournamentPairing,
  type TournamentStatus,
} from '@/lib/api'
import { cn } from '@/lib/utils'
import { FEATURES } from '@/lib/features'
import { WithSeal } from '@/components/PageSeal'
import { describeRules, effectiveRules, eligibilityProblem, gradeRangeText, needsGrade, parseGradeRange } from '@/lib/sectionRules'
import { GradeConfirm } from '@/areas/events/components/GradeConfirm'
import { asksGrade, chosenFrom, chosenQuery, confirmedRange, NO_TICKS, type GradeTicks } from '@/areas/events'
import { priceShownSection, type Price } from '@/lib/pricing'
import { usePageTitle } from '@/hooks/usePageTitle'; import { NotFoundBody } from '@/components/NotFoundBody'
import { useMyEntryMarks } from '@/areas/events/myEntries'; import { useNow } from '@/hooks/useNow'; import { confirmButtonWords, PAY_AFTER_ENTRY_GIVE_UP_MS, paymentAfterEntry } from '@/areas/registration/payAfterEntry'; import { ChangeSection, shouldOfferSectionChange } from '@/areas/registration'
import { FamilyRegistrationPanel, UsChessIdBox, UsChessJoinLine, US_CHESS_ID_TYPED } from '@/areas/households/components/FamilyRegistrationPanel'; import { HouseholdRegisterLinks, keepJoinChoices, keepReturnEvent, useMembershipAtEntry, type JoinChoices } from '@/areas/registration'; import { ApiError } from '@/lib/http'; import { MEMBERSHIP_NEEDED_CODE, needsMembershipAtCheckout } from '@domain/membership/requirement'
import { useFamilyView } from '@/areas/households/familyView'
import { PreviewBanner } from '@/areas/events/components/PreviewBanner'
import { formatDate, formatTime, spellTimeControl } from '@/lib/format'
import { GlossaryLink } from '@/areas/glossary'
import { EventBand, EventSubNav, StageNotice, type SubNavItem } from '@/areas/events/components/event/EventHeader'
import { ScheduleList, SectionsGrid, VenueTravel } from '@/areas/events/components/event/EventBlocks'
import { EventFactsCard } from '@/areas/events/components/event/EventFactsCard'; import { EventPageLoading } from '@/areas/events/components/event/EventPageLoading'; import { MobileRegisterBar } from '@/areas/events/components/event/MobileRegisterBar'; import { RegisterLead } from '@/areas/events/components/event/RegisterLead'; import { fromPrice, spotsWords } from '@/areas/events/registerWords'
import { eventStage, feeLadder } from '@domain/events/eventPage'
import { PagePlaceholder } from '@/components/layout/PagePlaceholder'
import { CANCELLED_NOTICE, isCancelled } from '@domain/events/cancelled'

const statusConfig: Record<TournamentStatus, { label: string; className: string }> = {
  upcoming: { label: 'Upcoming', className: 'bg-lca-gold/20 text-lca-gold' },
  active:   { label: 'Active',   className: 'bg-emerald-500/20 text-emerald-300' },
  completed:{ label: 'Completed',className: 'bg-white/10 text-white/60' },
}

const goldBtn = 'bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90'

/** The server's refusal of an entry or a payment for want of an LCA membership (joinAndEnter). */
const isMembershipRefusal = (err: unknown) => err instanceof ApiError && (err.body as { code?: string } | undefined)?.code === MEMBERSHIP_NEEDED_CODE

// ── Registration confirmation dialog ────────────────────────────────────────

function RegistrationModal({
  tournament, member, selectedSection, byeRounds, grade, price, waitlist,
  onConfirm, onCancel, registering, error, returnTo, leaving = false,
}: {
  tournament: ApiTournamentDetail
  member: { full_name: string; email: string; uscf_id?: string | null; uscf_rating?: number | null }
  selectedSection: string
  byeRounds: number[]
  grade: string
  price: Price
  waitlist: boolean
  onConfirm: () => void
  onCancel: () => void
  registering: boolean
  error: string | null
  /** Where the focus goes when the dialog closes: the confirmation once sent, otherwise the button that opened it. */
  returnTo: () => HTMLElement | null
  /** The entry is in and the browser is on its way to the payment page (payAfterEntry). */
  leaving?: boolean
}) {
  const title = waitlist ? 'Join the waitlist' : 'Confirm registration'
  const payNext = FEATURES.payAfterEntry && !waitlist && price.amount > 0
  return (
    <DialogPrimitive.Root
      open
      onOpenChange={(next) => {
        if (!next && !registering) onCancel()
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          data-slot="registration-scrim"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 py-4"
        >
          <DialogPrimitive.Content
            aria-modal="true"
            data-slot="registration-dialog"
            // While the entry is being sent, Escape and a press outside leave the dialog open.
            onEscapeKeyDown={(event) => {
              if (registering) event.preventDefault()
            }}
            onPointerDownOutside={(event) => {
              if (registering) event.preventDefault()
            }}
            onCloseAutoFocus={(event) => {
              const to = returnTo()
              if (to?.isConnected) {
                event.preventDefault()
                to.focus()
              }
            }}
            className="mx-4 my-auto w-full max-w-md rounded-xl border bg-background p-6 shadow-lg outline-none"
          >
            <div className="mb-4 flex items-start justify-between">
              <DialogPrimitive.Title className="text-lg font-bold text-ink">{title}</DialogPrimitive.Title>
              <DialogPrimitive.Close
                disabled={registering}
                className="-m-2 inline-flex size-11 items-center justify-center rounded-md text-muted-foreground hover:text-foreground disabled:opacity-50"
              >
                <X className="size-5" aria-hidden="true" />
                <span className="sr-only">Close</span>
              </DialogPrimitive.Close>
            </div>
            <DialogPrimitive.Description className="mb-4 text-sm text-muted-foreground">
              {waitlist ? 'Waitlist for' : 'Registering for'} <span className="font-medium text-foreground">{tournament.name}</span>.
              {waitlist && ' You won\'t be charged unless the director offers you a spot.'}
            </DialogPrimitive.Description>
              <div className="mb-4 space-y-2 rounded-lg border bg-muted/30 p-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Name</span>
                  <span className="font-medium">{member.full_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Email</span>
                  <span className="font-medium">{member.email}</span>
                </div>
                {member.uscf_id && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">US Chess ID</span>
                    <span className="font-medium">{member.uscf_id}</span>
                  </div>
                )}
                {member.uscf_rating != null && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Rating</span>
                    <span className="font-medium">{member.uscf_rating}</span>
                  </div>
                )}
                <div className="flex justify-between border-t pt-2">
                  <span className="text-muted-foreground">Section</span>
                  <span className="font-medium">{selectedSection}</span>
                </div>
                {byeRounds.length > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Bye rounds</span>
                    <span className="font-medium">{byeRounds.map((r) => `Rd ${r}`).join(', ')}</span>
                  </div>
                )}
                {grade && (
                  <div className="flex justify-between gap-4">
                    <span className="text-muted-foreground">Confirmed</span>
                    <span className="text-right font-medium">{grade}</span>
                  </div>
                )}
                {!waitlist && <PriceLines price={price} />}
              </div>
              {error && <p role="alert" className="mb-3 text-sm text-destructive">{error}</p>}
              {payNext && !leaving && (
                <p className="mb-3 text-sm text-muted-foreground">Next you pay by card on Stripe's secure page. Your spot is confirmed once you have paid.</p>
              )}
              <p role="status" aria-live="polite" className={leaving ? 'mb-3 text-sm text-ink' : 'sr-only'}>{leaving ? "You're registered. Opening the payment page…" : ''}</p>
              <div className={cn('flex gap-3', payNext && 'flex-col-reverse sm:flex-row')}>
                <Button type="button" variant="outline" className={cn('flex-1', payNext && 'min-h-11')} onClick={onCancel} disabled={registering}>
                  Cancel
                </Button>
                <Button type="button" className={cn('flex-1', payNext && 'min-h-11', goldBtn)} onClick={onConfirm} disabled={registering}>
                  {confirmButtonWords({ switchOn: FEATURES.payAfterEntry, waitlist, amount: price.amount, registering, leaving })}
                </Button>
              </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Overlay>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

/** Entry fee with any discounts or late fee, one line each. */
function PriceLines({ price }: { price: Price }) {
  const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`
  return (
    <>
      {price.lines.length > 0 && (
        <div className="flex justify-between border-t pt-2">
          <span className="text-muted-foreground">Entry fee</span>
          <span>{money(price.base)}</span>
        </div>
      )}
      {price.lines.map((l) => (
        <div key={l.label} className="flex justify-between">
          <span className="text-muted-foreground">{l.label}</span>
          <span>{l.amount < 0 ? `−${money(-l.amount)}` : `+${money(l.amount)}`}</span>
        </div>
      ))}
      <div className={cn('flex justify-between font-medium', price.lines.length === 0 && 'border-t pt-2')}>
        <span className="text-muted-foreground">{price.lines.length ? 'You pay' : 'Entry fee'}</span>
        <span>{price.amount > 0 ? money(price.amount) : 'Free'}</span>
      </div>
    </>
  )
}

// ── Bye rounds editor ────────────────────────────────────────────────────────

// Changing the byes of an entry already made. A round already paired cannot be
// ticked or unticked: the director changes those.
export function ByeRoundsEditor({
  registration, totalRounds, pairedThrough = 0, onSave,
}: {
  registration: ApiMyRegistration
  totalRounds: number
  /** The last round already paired in this entry's section; 0 before the first. */
  pairedThrough?: number
  onSave: (byeRounds: number[]) => Promise<void>
}) {
  const [selected, setSelected] = useState<number[]>(registration.bye_rounds ?? [])
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const maxByes = totalRounds - 1

  function toggle(round: number) {
    setSelected((prev) =>
      prev.includes(round) ? prev.filter((r) => r !== round) : [...prev, round].sort((a, b) => a - b),
    )
    setSaved(false)
    setSaveError(null)
  }

  async function handleSave() {
    setSaving(true)
    setSaveError(null)
    try {
      await onSave(selected)
      setSaved(true)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to update byes')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        Max {maxByes} bye{maxByes !== 1 ? 's' : ''} (half-point each).
      </p>
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: totalRounds }, (_, i) => i + 1).map((round) => {
          const isSel = selected.includes(round)
          const locked = round <= pairedThrough
          const wouldExceed = !isSel && selected.length >= maxByes
          return (
            <button
              key={round}
              type="button"
              aria-pressed={isSel}
              disabled={locked || wouldExceed}
              onClick={() => toggle(round)}
              className={cn(
                'inline-flex min-h-11 items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                isSel
                  ? 'border-brand-navy bg-brand-navy text-white'
                  : locked || wouldExceed
                  ? 'cursor-not-allowed border-border text-muted-foreground/40'
                  : 'border-border text-muted-foreground hover:border-ink/40',
                isSel && locked && 'cursor-not-allowed opacity-70',
              )}
            >
              {isSel && <Check className="size-3.5" aria-hidden="true" />}
              Round {round}
            </button>
          )
        })}
      </div>
      {pairedThrough > 0 && (
        <p className="text-xs text-muted-foreground">
          {pairedThrough === 1 ? 'Round 1 is' : `Rounds 1 to ${pairedThrough} are`} already paired. Ask the director to change a bye there.
        </p>
      )}
      {saveError && <p className="text-xs text-destructive">{saveError}</p>}
      {pairedThrough < totalRounds && (
        <Button type="button" size="sm" variant="do" className="min-h-11" onClick={handleSave} disabled={saving}>
          {saving ? 'Saving…' : saved ? 'Saved ✓' : 'Update bye rounds'}
        </Button>
      )}
    </div>
  )
}

// ── Main page ────────────────────────────────────────────────────────────────

/** The register card and its heading, which the phone's register bar goes to (eventRegister). */
/** Said to someone who comes back from the payment page after paying. It promises nothing the page has not checked: anyone can open the address. */
const BACK_FROM_PAYMENT = 'Thank you. An entry you paid for shows as Paid here and in My LCA, usually within a minute.'
const REGISTER_CARD = 'register'
const REGISTER_HEADING = 'register-title'
/**
 * With eventRegister on, the main column steps aside below 1024 pixels, so its blocks and the side cards share one column:
 * the overview, the sections and the schedule, then the register and facts cards, then who's coming and the rest.
 */
const MAIN_ON_PHONE = 'max-lg:contents max-lg:space-y-0 max-lg:[&>#whos-coming]:order-2 max-lg:[&>#whos-coming~*]:order-2'

export function TournamentDetailPage() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const navigate = useNavigate()
  const { user, member: authMember, refreshMember } = useAuth()
  const finishProfile = useFinishProfileFirst()
  // While a parent has switched to a child's page (decision 104), the child
  // is entered through the family panel alone, and the parent's own entry and
  // reminder show no controls: the single Register form always enters the
  // person signed in, and a withdrawal cannot be undone by the parent.
  const { viewing } = useFamilyView()

  const [tournament, setTournament] = useState<ApiTournamentDetail | null>(null)
  const [roster, setRoster] = useState<ApiRosterPlayer[]>([])
  const [pairings, setPairings] = useState<ApiTournamentPairing[]>([])
  const [myRegistration, setMyRegistration] = useState<ApiMyRegistration | null>(null)
  // The route param is known at first render, so a missing id is the state we
  // start in rather than something an effect corrects a render later.
  const [loading, setLoading] = useState(!!id)
  const [notFound, setNotFound] = useState(!id)
  const [error, setError] = useState<string | null>(null)

  const [selectedSection, setSelectedSection] = useState('')
  // The section, byes and grade boxes the address brings back after a sign-in (chosenEntry).
  const askedQuery = useRef('')
  const { search: addressQuery } = useLocation()
  useEffect(() => { askedQuery.current = addressQuery }, [addressQuery])
  const [selectedByes, setSelectedByes] = useState<number[]>([])
  const [gradeTicks, setGradeTicks] = useState<GradeTicks>(NO_TICKS)
  const [warnings, setWarnings] = useState<string[]>([])
  const [withdrawing, setWithdrawing] = useState(false)
  const [registering, setRegistering] = useState(false)
  const [registerError, setRegisterError] = useState<string | null>(null)
  // The US Chess ID typed in the form by someone whose account has none.
  const [typedId, setTypedId] = useState('')
  // A refusal by the form takes the focus to its words, by the button; counted, so the same words take it again.
  const refusalBox = useRef<HTMLDivElement>(null)
  const [refusals, setRefusals] = useState(0)
  useEffect(() => {
    if (refusals) refusalBox.current?.focus()
  }, [refusals])
  function refuse(words: string) {
    setRegisterError(words)
    setRefusals((n) => n + 1)
  }
  const [showModal, setShowModal] = useState(false)
  // The button that opened the confirmation dialog, and the "Registration submitted" box that replaces the form once
  // the entry is sent: the focus goes back to one of them when the dialog closes.
  const modalOpener = useRef<HTMLElement | null>(null)
  const submittedBox = useRef<HTMLDivElement | null>(null)
  const [payingNow, setPayingNow] = useState(false)
  // How many children the signed-in person has on their account, told by the family panel once it has read them;
  // null until then. With whoIsPlaying on, a person with children gets the one "Who is playing?" list in the
  // Register form's place.
  const [familyCount, setFamilyCount] = useState<number | null>(null)
  // The entry is in and the browser was sent on to the payment page (payAfterEntry): the dialog stays, saying so,
  // until the browser leaves. If it has not left in ten seconds, or comes back with the Back button, the dialog
  // closes and the "Registration submitted" box under it offers the payment.
  const [leavingToPay, setLeavingToPay] = useState(false)
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    const back = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      if (leaveTimer.current !== null) clearTimeout(leaveTimer.current)
      leaveTimer.current = null
      setLeavingToPay(false)
      setRegistering(false)
      setShowModal(false)
    }
    window.addEventListener('pageshow', back)
    return () => {
      window.removeEventListener('pageshow', back)
      if (leaveTimer.current !== null) clearTimeout(leaveTimer.current)
    }
  }, [])
  const [confirmation, setConfirmation] = useState<{
    message: string; paymentUrl: string | null; section: string; waitlisted: boolean; amount?: number
  } | null>(null)
  // The time the prices are shown for. Checkout prices the entry on the
  // server at the moment it is made, so this follows the clock (a timer, plus
  // a fresh read on loading, on changing section and on opening the
  // confirmation) and the early deadline or late fee turns over on screen as
  // it does at checkout.
  const [nowMs, refreshNow] = useNow()

  const entryMarkHere = useMyEntryMarks().get(id ?? '')
  const [reminderOptedIn, setReminderOptedIn] = useState(false)
  const [reminderRefusal, setReminderRefusal] = useState<string | null>(null)
  const [togglingReminder, setTogglingReminder] = useState(false)

  usePageTitle(tournament?.name ?? (notFound ? 'Tournament not found' : 'Tournament'))

  // Back from Stripe's page: the site asks Stripe about this person's unpaid
  // entries here before the event is read, so a paid entry shows as paid even
  // when Stripe's notice to the site is late or never comes.
  const backFromStripe = new URLSearchParams(location.search).get('payment') === 'success'

  // Stripe's Back link lands here; without a word the page looks as if nothing happened.
  const leftPayment = new URLSearchParams(location.search).get('payment') === 'cancelled'

  const [attempt, setAttempt] = useState(0)
  const [slow, restartSlow] = useSlow(loading)
  const askAgain = () => {
    restartSlow()
    setError(null)
    setLoading(true)
    setAttempt((n) => n + 1)
  }

  useEffect(() => {
    if (!id) return
    // An answer a later ask has overtaken is let go.
    let current = true
    async function load() {
      try {
        if (backFromStripe && user) {
          try {
            await checkTournamentPayment(id!)
          } catch { /* the event is read as it stands; the page still offers Complete payment */ }
        }
        const data = await getTournament(id!)
        if (!current) return
        setTournament(data.tournament)
        setRoster(data.roster)
        setPairings(data.pairings ?? [])
        setMyRegistration(data.myRegistration ?? null)
        // Nothing is chosen for the person, but for the only section there is, or the one the address brings back.
        const names = data.tournament.sections.map((s) => s.name)
        const asked = chosenFrom(askedQuery.current, data.tournament)
        setSelectedSection((now) => (names.includes(now) ? now : asked.section || (names.length === 1 ? names[0] : '')))
        // Byes and grade boxes ticked before a sign-in come back too.
        setSelectedByes((now) => (now.length > 0 ? now : asked.byes))
        setGradeTicks((now) => (now.section || now.prizes.length > 0 ? now : asked.ticks))
        refreshNow()
        setNotFound(false)
        setError(null)
        if (user) {
          try {
            const s = await getTournamentReminderStatus(id!)
            setReminderOptedIn(s.opted_in)
          } catch { /* ignore */ }
        }
      } catch (err) {
        if (!current) return
        const msg = err instanceof Error ? err.message : ''
        if (msg.toLowerCase().includes('not found')) setNotFound(true)
        else setError('This event could not be loaded. Check your connection and try again.')
      } finally {
        if (current) setLoading(false)
      }
    }
    load()
    return () => { current = false }
  }, [id, user, refreshNow, backFromStripe, attempt])

  // With joinAndEnter on, a player without the membership the event asks for goes on to the checkout that adds it.
  const membershipAtEntry = useMembershipAtEntry(id ?? '', !!user)
  const needsMembership = (holder: { membership_status: string | null; membership_expiry: string | null }) =>
    membershipAtEntry.on && !!tournament && needsMembershipAtCheckout(holder, tournament, { forceAll: membershipAtEntry.forceAll })
  const selfNeedsMembership = !!authMember && needsMembership(authMember)
  const toJoinCheckout = (choices: JoinChoices) => {
    keepJoinChoices(id!, choices)
    navigate(`/tournaments/${encodeURIComponent(id!)}/register`)
  }
  const ownChoices = (): JoinChoices => ({ self: { selected: true, section: selectedSection, byes: selectedByes, ticks: gradeTicks } })
  // A refusal for want of a membership on an entry already made leaves a way to the Membership page and back.
  const [membershipMissing, setMembershipMissing] = useState(false)

  async function handleRegisterClick(e: FormEvent) {
    e.preventDefault()
    if (!id) return
    if (!user) {
      const kept = chosenQuery({ section: selectedSection, byes: selectedByes, ticks: gradeTicks })
      navigate('/login', { state: { from: `${location.pathname}${kept}`, eventName: tournament?.name } })
      return
    }
    // An account with no name yet finishes its profile first, so the placeholder never reaches the entry list.
    if (finishProfile.first()) return
    if (!selectedSection) { refuse('Choose a section.'); return }
    const needsId = tournament?.is_rated !== 0 && !authMember?.uscf_id
    if (needsId && !US_CHESS_ID_TYPED.test(typedId.trim())) { refuse('This is a US Chess-rated tournament. Add your US Chess ID to your profile before registering.'); return }
    const section = tournament?.sections.find((s) => s.name === selectedSection)
    const range = confirmedRange(section, gradeTicks)
    if (range === 'conflict') { refuse("The grade boxes you ticked can't all be true."); return }
    const submitter = (e.nativeEvent as SubmitEvent).submitter
    modalOpener.current = submitter instanceof HTMLElement ? submitter
      : document.activeElement instanceof HTMLElement ? document.activeElement : null
    let rating = authMember?.uscf_rating ?? null
    if (needsId) {
      try {
        rating = (await updateMe({ uscfId: typedId.trim() })).uscf_rating ?? null
        await refreshMember()
      } catch (err) {
        refuse(err instanceof Error ? err.message : 'Your US Chess ID could not be saved.')
        return
      }
    }
    const problem = section && eligibilityProblem(section, { rating, gradeRange: parseGradeRange(range) })
    if (problem) { refuse(problem); return }
    setRegisterError(null)
    refreshNow()
    const places = tournament?.seats_taken ?? roster.filter((p) => !p.withdrawn_at).length
    if (selfNeedsMembership && !(tournament?.max_players && places >= tournament.max_players)) { toJoinCheckout(ownChoices()); return }
    setShowModal(true)
  }

  async function handleConfirmRegistration() {
    if (!id || !selectedSection) return
    setRegistering(true)
    setRegisterError(null)
    // Set once the browser has been sent to the payment page: the dialog's buttons then stay off.
    let leaving = false
    try {
      const full = !!tournament?.max_players && (tournament.seats_taken ?? roster.filter((p) => !p.withdrawn_at).length) >= tournament.max_players
      const section = tournament?.sections.find((s) => s.name === selectedSection)
      const range = confirmedRange(section, gradeTicks)
      const result = await createRegistration(id, selectedSection, selectedByes, {
        gradeRange: range === 'conflict' ? null : range,
        waitlist: full,
      })
      setWarnings(result.warnings ?? [])
      setConfirmation({ message: result.message, paymentUrl: result.paymentUrl, section: selectedSection, waitlisted: !!result.registration?.waitlisted, amount: result.payment?.amount })
      // Straight to the payment page (payAfterEntry), as the family panel goes. The dialog stays open, saying so,
      // and the box it would have shown is in place under it for a browser that does not leave or comes back.
      const payAt = paymentAfterEntry(result, FEATURES.payAfterEntry)
      if (payAt) {
        leaving = true
        setLeavingToPay(true)
        window.location.assign(payAt)
        leaveTimer.current = setTimeout(() => {
          leaveTimer.current = null
          setLeavingToPay(false)
          setRegistering(false)
          setShowModal(false)
        }, PAY_AFTER_ENTRY_GIVE_UP_MS)
      } else {
        setShowModal(false)
      }
      const data = await getTournament(id)
      setTournament(data.tournament)
      setRoster(data.roster)
      setMyRegistration(data.myRegistration ?? null)
    } catch (err) {
      // The server's refusal of an account with no name yet sends the person to "Finish your profile" (its words show
      // while an admin is logged in as them).
      if (finishProfile.refused(err)) return
      if (membershipAtEntry.on && isMembershipRefusal(err)) { toJoinCheckout(ownChoices()); return }
      setRegisterError(err instanceof Error ? err.message : 'Registration failed')
      // The refusal may mean the event filled, or the player got in from another tab: read it again, so the dialog
      // and the page offer what can be done now (the waitlist, say).
      try {
        const data = await getTournament(id)
        setTournament(data.tournament)
        setRoster(data.roster)
        setMyRegistration(data.myRegistration ?? null)
      } catch { /* the refusal stays on screen */ }
    } finally {
      if (!leaving) setRegistering(false)
    }
  }

  async function handlePayNow() {
    if (!myRegistration) return
    setPayingNow(true)
    setRegisterError(null)
    try {
      const { paymentUrl } = await payRegistration(myRegistration.id)
      window.location.href = paymentUrl
    } catch (err) {
      if (isMembershipRefusal(err) && tournament) {
        keepReturnEvent({ path: `/tournaments/${tournament.id}`, name: tournament.name })
        setMembershipMissing(true)
      }
      setRegisterError(err instanceof Error ? err.message : 'Could not start payment')
    } finally {
      setPayingNow(false)
    }
  }

  async function handleWithdraw() {
    if (!myRegistration || !id) return
    const paid = myRegistration.payment_status === 'paid'
    const ok = window.confirm(
      myRegistration.waitlisted_at
        ? 'Leave the waitlist for this tournament?'
        : `Withdraw from this tournament?${paid ? ' Refunds are up to the organizers; they\'ll be notified.' : ''} Only the director can put you back in.`,
    )
    if (!ok) return
    setWithdrawing(true)
    setRegisterError(null)
    try {
      await updateRegistration(myRegistration.id, { withdrawn: true })
      const data = await getTournament(id)
      setTournament(data.tournament)
      setRoster(data.roster)
      setMyRegistration(data.myRegistration ?? null)
    } catch (err) {
      setRegisterError(err instanceof Error ? err.message : 'Could not withdraw')
    } finally {
      setWithdrawing(false)
    }
  }

  async function handleToggleReminder() {
    if (!id || !user) return
    // Asking for a notice needs a name, as an entry does; taking one off never does.
    if (!reminderOptedIn && finishProfile.first()) return
    setReminderRefusal(null)
    setTogglingReminder(true)
    try {
      if (reminderOptedIn) {
        await optOutTournamentReminder(id)
        setReminderOptedIn(false)
      } else {
        await optInTournamentReminder(id)
        setReminderOptedIn(true)
      }
    } catch (err) {
      // Silent, as before, but for the refusal of an account with no name yet: the step, or its words for an admin.
      if (!finishProfile.refused(err) && isFinishProfileRefusal(err)) setReminderRefusal((err as Error).message)
    } finally {
      setTogglingReminder(false)
    }
  }

  async function handleUpdateByes(byeRounds: number[]) {
    if (!myRegistration) return
    await updateRegistrationByes(myRegistration.id, byeRounds)
    setMyRegistration((prev) => prev ? { ...prev, bye_rounds: byeRounds } : prev)
  }

  function toggleBye(round: number) {
    setSelectedByes((prev) =>
      prev.includes(round) ? prev.filter((r) => r !== round) : [...prev, round].sort((a, b) => a - b),
    )
  }

  // One clear way to register (eventRegister): the status first card, the phone's bar and the placeholder. Look only: the
  // form, the prices and the payment below are the same with it on or off.
  const registerFirst = FEATURES.eventRegister && FEATURES.newEventPage

  // ── Loading / error states ───────────────────────────────────────────────

  // A slow answer keeps the page's title and the way back,
  // over the notice and its Try again.
  if (slow) return (
    <SlowPage title="Tournament" onRetry={askAgain} />
  )
  if (loading && registerFirst) return <EventPageLoading />
  if (loading && FEATURES.loadingShapes) return <PagePlaceholder />
  if (loading) return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
      <p className="text-muted-foreground">Loading tournament…</p>
    </div>
  )

  if (error) return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-12 text-center">
      <LoadNotice alert words={error} onRetry={askAgain} />
      <Button asChild className="mt-6" variant="outline">
        <Link to="/tournaments"><ArrowLeft className="size-4" /> Back</Link>
      </Button>
    </div>
  )

  if (notFound || !tournament) return (
    <NotFoundBody
      title="Tournament not found"
      line="The tournament you asked for is not here. It may have moved, or the address may have a typo."
      back={{
        to: '/tournaments', label: 'Back to tournaments',
      }}
    />
  )

  // ── Derived values ───────────────────────────────────────────────────────

  const status    = statusConfig[tournament.status]
  const isRated   = tournament.is_rated !== 0
  const regStatus = tournament.registration_status ?? 'draft'
  const roundSchedule = tournament.round_schedule ?? []
  const customDetails = tournament.custom_details ?? []
  const maxByes = tournament.rounds - 1
  const hasPairings = pairings.length > 0
  // The unified page's stage, from the dates and the registration switch.
  const stage = eventStage({
    date: tournament.date,
    endDate: tournament.end_date,
    status: tournament.status,
    registrationStatus: regStatus,
    registrationOpensAt: tournament.registration_opens_at ?? null,
    registrationClosesAt: tournament.registration_closes_at || tournament.registration_deadline || null,
  }, nowMs)

  // Withdrawn players are excluded from public display and counts
  const activeRoster = roster.filter((p) => !p.withdrawn_at)
  // Places taken. Where the event has a limit the server counts them, since an unpaid online entry is on the list
  // without taking one.
  const placesFilled = tournament.seats_taken ?? activeRoster.length
  const enteredBySection: Record<string, number> = {}
  for (const player of activeRoster) enteredBySection[player.section] = (enteredBySection[player.section] ?? 0) + 1
  const closesText = tournament.registration_closes_at || tournament.registration_deadline
  const stageNote: React.ReactNode = ({
    before: tournament.registration_opens_at
      ? <>Registration opens {formatCloseTime(tournament.registration_opens_at)}.</>
      : <>Registration has not opened yet. Check back soon.</>,
    open: closesText
      ? <>Registration is open and closes {formatCloseTime(closesText)}.</>
      : <>Registration is open.</>,
    closed: <>Online registration has closed. Ask the director if you still want to play.</>,
    live: <>This event is under way.{hasPairings && <> <Link className="font-medium underline underline-offset-4" to={`/tournaments/${tournament.id}/pairings`}>See pairings</Link>.</>}</>,
    finished: <>This event is over.{hasPairings && <> <Link className="font-medium underline underline-offset-4" to={`/tournaments/${tournament.id}/pairings`}>See the results</Link>.</>}</>,
  } as Record<typeof stage, React.ReactNode>)[stage]
  const subNav: SubNavItem[] = [
    { id: 'overview', label: 'Overview' },
    ...(tournament.sections.length > 0 ? [{ id: 'sections', label: 'Sections and prizes' }] : []),
    ...((tournament.schedules ?? []).some((sc) => sc.rounds.length > 0) ? [{ id: 'schedule', label: 'Schedule' }] : []),
    { id: 'whos-coming', label: "Who's coming" },
    { id: 'venue', label: 'Venue and travel' },
    ...(customDetails.length > 0 ? [{ id: 'good-to-know', label: 'Good to know' }] : []),
    { id: 'pairings', label: 'Pairings', to: hasPairings ? `/tournaments/${tournament.id}/pairings` : undefined, disabled: !hasPairings },
    { id: 'standings', label: 'Standings', to: hasPairings ? `/tournaments/${tournament.id}/pairings${FEATURES.scoreboard ? '?view=standings' : ''}` : undefined, disabled: !hasPairings },
  ]
  const isFull = !!tournament.max_players && placesFilled >= tournament.max_players
  // The one "Who is playing?" list (whoIsPlaying): for a signed-in person with children, where the event still has
  // room. A full event keeps the form, which is the way onto the waitlist. Until the children are read the card
  // says it is loading, so the form is not drawn and then taken away.
  const listPossible = FEATURES.whoIsPlaying && !FEATURES.householdCheckout && !!user && !!authMember && !isFull && regStatus === 'open' && tournament.status === 'upcoming'
  const oneList = listPossible && (familyCount ?? 0) > 0
  const familyLoading = listPossible && familyCount === null && !viewing && !myRegistration && !confirmation
  // Priced as checkout prices it: the section's own prices where it has
  // them, else the tournament's early and late lines. Everyone pays the same
  // for a section; there is no member price. A name with no section (none
  // chosen yet) is priced at the event fee.
  const priceFor = (sectionName: string) =>
    priceShownSection(tournament.sections.find((s) => s.name === sectionName), tournament, nowMs)
  const chosenSection = tournament.sections.find((s) => s.name === selectedSection)
  const chosenRules = chosenSection ? effectiveRules(chosenSection) : {}
  const chosenPrice = priceFor(selectedSection)
  // Only a rating problem blocks the button up front; the grade box sits
  // right below, so an unticked box is checked on submit instead.
  const blockingProblem = user && chosenSection
    ? eligibilityProblem(chosenSection, {
      rating: authMember?.uscf_rating ?? null,
      gradeRange: needsGrade(chosenRules) ? { min: chosenRules.gradeMin ?? 0, max: chosenRules.gradeMax ?? 12 } : null,
    })
    : null
  const confirmed = confirmedRange(chosenSection, gradeTicks)
  const confirmedGrade = confirmed && confirmed !== 'conflict' ? parseGradeRange(confirmed) : null
  const confirmedText = confirmedGrade ? `In ${gradeRangeText(confirmedGrade.min, confirmedGrade.max).slice(3)}` : ''
  const myWithdrawn = !!myRegistration?.withdrawn_at
  const myWaitlisted = !!myRegistration?.waitlisted_at && !myWithdrawn
  const mySectionPaired = !!myRegistration && pairings.some((g) => g.section === myRegistration.section)
  // The last round paired in the person's section: byes up to it are the director's to change.
  const pairedThrough = tournament.status === 'completed' ? tournament.rounds
    : pairings.reduce((n, g) => (g.section === myRegistration?.section && g.round > n ? g.round : n), 0)
  // What the top of the page says to someone already entered, their own entry first. The entry read with the event is
  // the fresh one for the person; their children's come from GET /api/me.
  const childMark = entryMarkHere && !entryMarkHere.self ? entryMarkHere.words : null
  const enteredWords = !myRegistration ? childMark
    : myRegistration.withdrawn_at || myRegistration.payment_status === 'refunded' ? null
      : myRegistration.waitlisted_at ? 'You’re on the waitlist' : 'You’re entered'
  const expiresBefore = isRated && authMember?.uscf_expiration && authMember.uscf_expiration.slice(0, 10) < tournament.date.slice(0, 10)
    ? authMember.uscf_expiration.slice(0, 10) : null

  // The price in one line, as checkout prices each section now, for the card and the phone's bar. Not shown to someone
  // already entered, nor once the event has begun.
  const leadPrice = myRegistration || stage === 'live' || stage === 'finished' ? null
    : fromPrice(tournament.sections.length > 0 ? tournament.sections.map((s) => priceFor(s.name).amount) : [priceFor('').amount])
  // The bar shows only while the card below holds a form this visitor can send.
  const showBar = registerFirst && stage === 'open' && regStatus === 'open' && tournament.status === 'upcoming' && !myRegistration && !confirmation && !viewing
  const formatLine = <>{tournament.rounds}-round <GlossaryLink id="swiss">Swiss</GlossaryLink>{isRated ? ', US Chess-rated' : ', unrated'}</>
  const factsCard = FEATURES.newEventPage ? (
    <EventFactsCard
      name={tournament.name} date={tournament.date} endDate={tournament.end_date} venue={tournament.venue} location={tournament.location}
      organizer={tournament.organizer ?? null}
      fees={feeLadder(tournament.sections, tournament, nowMs)}
      over={stage === 'live' || stage === 'finished'} cancelled={isCancelled(tournament.cancelled_at)}
      format={registerFirst ? formatLine : null}
      timeControl={registerFirst && tournament.time_control ? spellTimeControl(tournament.time_control) : null}
    />
  ) : null

  // Group active roster by section, sorted by name within each section
  const rosterBySectionMap = new Map<string, ApiRosterPlayer[]>()
  for (const player of activeRoster) {
    const sec = player.section ?? 'Unknown'
    if (!rosterBySectionMap.has(sec)) rosterBySectionMap.set(sec, [])
    rosterBySectionMap.get(sec)!.push(player)
  }
  for (const players of rosterBySectionMap.values()) {
    players.sort((a, b) => a.full_name.localeCompare(b.full_name))
  }
  // Preserve section order from tournament.sections
  const sectionOrder = tournament.sections.map((s) => s.name)
  const rosterSections = [
    ...sectionOrder.filter((s) => rosterBySectionMap.has(s)),
    ...[...rosterBySectionMap.keys()].filter((s) => !sectionOrder.includes(s)),
  ]

  return (
    <div>
      {showModal && authMember && (
        <RegistrationModal
          tournament={tournament}
          member={authMember}
          selectedSection={selectedSection}
          byeRounds={selectedByes}
          grade={confirmedText}
          price={chosenPrice}
          waitlist={isFull}
          onConfirm={handleConfirmRegistration}
          onCancel={() => { setShowModal(false); setRegisterError(null) }}
          returnTo={() => submittedBox.current ?? modalOpener.current}
          registering={registering}
          error={registerError}
          leaving={leavingToPay}
        />
      )}

      <PreviewBanner tournamentId={tournament.id} visible={tournament.is_visible} />

      {/* ── Hero ── */}
      {FEATURES.newEventPage ? (
        <>
          <EventBand
            name={tournament.name} date={tournament.date} endDate={tournament.end_date} location={tournament.location}
            rounds={tournament.rounds} timeControl={tournament.time_control} isRated={isRated}
            isStateChampionship={!!tournament.is_state_championship} stage={stage} nowMs={nowMs} cancelled={isCancelled(tournament.cancelled_at)}
            entered={placesFilled} limit={tournament.max_players ?? null}
            hasPairings={hasPairings} tournamentId={tournament.id}
          />
          <EventSubNav items={subNav} />
        </>
      ) : (
      <section className="border-b-[3px] border-lca-gold bg-brand-navy text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
          {!FEATURES.pageHeaderSeal && (
            <Link
              to="/tournaments"
              className="inline-flex min-h-11 items-center gap-1.5 text-sm text-white/55 hover:text-lca-gold transition-colors"
            >
              <ArrowLeft className="size-3.5" /> All tournaments
            </Link>
          )}

          <div className={cn(!FEATURES.pageHeaderSeal && 'mt-4', 'flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between')}>
            <WithSeal trail={[{ label: 'Home', to: '/' }, { label: 'Tournaments', to: '/tournaments' }, { label: tournament.name }]}>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                  {tournament.name}
                </h1>
                <FollowStar kind="event" targetKey={tournament.id} name={tournament.name} showWord />
                <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', status.className)}>
                  {status.label}
                </span>
                {!!tournament.is_state_championship && (
                  <Link to="/champions" className="inline-flex min-h-11 items-center rounded-full bg-lca-gold px-2.5 py-0.5 text-xs font-semibold text-brand-navy hover:bg-lca-gold/90">
                    State Championship
                  </Link>
                )}
                <span className={cn(
                  'rounded-full px-2.5 py-0.5 text-xs font-medium',
                  isRated ? 'bg-blue-500/20 text-blue-200' : 'bg-white/10 text-white/60',
                )}>
                  {isRated ? 'US Chess rated' : 'Unrated'}
                </span>
                {regStatus === 'open' && tournament.status === 'upcoming' && (
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                    Registration open
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-2 text-sm text-white/70 sm:flex-row sm:flex-wrap sm:gap-x-6">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="size-4 flex-shrink-0 text-lca-gold" />
                  {formatDate(tournament.date, { year: true })}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-4 flex-shrink-0 text-lca-gold" />
                  {tournament.location}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="size-4 flex-shrink-0 text-lca-gold" />
                  {tournament.rounds} rounds
                  {tournament.time_control && ` · ${spellTimeControl(tournament.time_control)}`}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="size-4 flex-shrink-0 text-lca-gold" />
                  {tournament.max_players
                    ? `${placesFilled} of ${tournament.max_players} spots filled`
                    : `${activeRoster.length} registered`}
                </span>
              </div>
            </WithSeal>

            {/* Pairings / Results button. Under the new look its words are
                white, as the hero's are: text-ink is navy in the light look,
                and navy on the gold tint over the navy hero reads 1.29:1. */}
            <div className="flex-shrink-0">
              {hasPairings ? (
                <Button
                  asChild
                  size="sm"
                  className={cn('min-h-11', FEATURES.newLook ? 'border-lca-gold/50 bg-lca-gold/15 text-white hover:bg-lca-gold/25 hover:text-white' : 'border-lca-gold/50 bg-lca-gold/15 text-ink hover:bg-lca-gold/25')}
                  variant="outline"
                >
                  <Link to={`/tournaments/${id}/pairings`}>
                    See pairings / results <ChevronRight className="ml-1 size-3.5" />
                  </Link>
                </Button>
              ) : (
                <div className="group relative">
                  <Button
                    size="sm"
                    disabled
                    variant="outline"
                    className="min-h-11 border-white/15 bg-white/5 text-white/30 cursor-not-allowed"
                  >
                    See pairings / results <ChevronRight className="ml-1 size-3.5" />
                  </Button>
                  <div className="pointer-events-none absolute right-0 top-full mt-1.5 w-max rounded-md border border-border bg-popover px-2.5 py-1.5 text-xs text-muted-foreground opacity-0 shadow-md transition-opacity group-hover:opacity-100">
                    Not yet published
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
      )}

      {/* ── Body ── */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
        {/* The one column below 1024 pixels may be narrower than its widest
            item, so on a phone the sections table scrolls in its own box and
            not the whole page sideways. */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">

          {/* ── Main column ── */}
          <div className={cn('space-y-8 lg:col-span-2', registerFirst && MAIN_ON_PHONE)}>
            {isCancelled(tournament.cancelled_at) && (
              <p className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-base font-semibold text-ink">
                {CANCELLED_NOTICE}
              </p>
            )}

            {FEATURES.newEventPage ? (
              <>
                <section id="overview" aria-label="Overview" className="scroll-mt-32 space-y-4">
                  {leftPayment && user && myRegistration?.payment_status !== 'paid' && !isCancelled(tournament.cancelled_at) && (
                    <p role="status" className="rounded-lg border border-lca-gold/40 bg-lca-gold/10 p-4 text-sm text-ink">
                      You left the payment page before paying, so nothing was charged. An entry shows as payment pending
                      until it is paid. <Link className="font-medium underline underline-offset-4" to="/dashboard">Finish paying in My LCA</Link>.
                    </p>
                  )}
                  {backFromStripe && user && (
                    <p role="status" className="rounded-lg border border-ok-200 bg-ok-50 p-4 text-sm text-ink">
                      {BACK_FROM_PAYMENT}{' '}
                      <Link className="font-medium underline underline-offset-4" to="/dashboard?tab=registrations">See my registrations</Link>.
                    </p>
                  )}
                  {enteredWords && !viewing && !isCancelled(tournament.cancelled_at) && (
                    <p data-slot="entered-note" className="flex items-center gap-2 rounded-xl border border-ok-200 bg-ok-50 p-4 text-base font-semibold text-ink">
                      <CheckCircle2 className="size-5 shrink-0 text-ok-700" aria-hidden="true" />
                      {enteredWords}
                    </p>
                  )}
                  {!isCancelled(tournament.cancelled_at) && <StageNotice stage={stage}>{stageNote}</StageNotice>}
                  {tournament.description && <p className="text-muted-foreground">{tournament.description}</p>}
                </section>
                <SectionsGrid
                  sections={tournament.sections}
                  entered={enteredBySection}
                  feeNow={(sec) => priceFor(sec.name).amount}
                  prizeLabel={prizeFundLabel}
                />
                <ScheduleList schedules={tournament.schedules ?? []} timeControl={tournament.time_control} />
              </>
            ) : (
              <>
            {/* About */}
            {(tournament.description || tournament.venue) && (
              <div>
                <h2 className="text-xl font-bold text-ink">About</h2>
                {tournament.description && (
                  <p className="mt-3 text-muted-foreground">{tournament.description}</p>
                )}
                {tournament.venue && (
                  <p className="mt-2 text-sm text-muted-foreground">
                    <span className="font-medium text-ink">Venue:</span> {tournament.venue}
                  </p>
                )}
              </div>
            )}

            {/* Round schedule */}
            {roundSchedule.length > 0 && (
              <div>
                <h2 className="text-xl font-bold text-ink">Round schedule</h2>
                <div className="mt-4 overflow-x-auto rounded-xl border">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b bg-muted/50">
                        <th className="px-4 py-3 font-semibold text-ink">Round</th>
                        <th className="px-4 py-3 font-semibold text-ink">Date</th>
                        <th className="px-4 py-3 font-semibold text-ink">Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {roundSchedule.map((rs) => (
                        <tr key={rs.round} className="border-b last:border-0">
                          <td className="px-4 py-3 font-medium">Round {rs.round}</td>
                          <td className="px-4 py-3 text-muted-foreground">{rs.date ? formatDate(rs.date, { year: true }) : 'Not set'}</td>
                          <td className="px-4 py-3 text-muted-foreground">{rs.time ? formatTime(rs.time) : 'Not set'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Sections */}
            <div>
              <h2 className="text-xl font-bold text-ink">Sections</h2>
              {/* The box the table scrolls in is a named region in the tab
                  order, so a keyboard can reach it and scroll it. */}
              <div className="mt-4 overflow-x-auto rounded-xl border" tabIndex={0} role="region" aria-label="Sections">
                <table className="w-full min-w-[480px] text-left text-sm">
                  <thead>
                    <tr className="border-b bg-muted/50">
                      <th className="px-4 py-3 font-semibold text-ink">Section</th>
                      <th className="px-4 py-3 font-semibold text-ink">Who can enter</th>
                      <th className="px-4 py-3 font-semibold text-ink">Entry fee</th>
                      <th className="px-4 py-3 font-semibold text-ink">Prize fund</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tournament.sections.map((s) => (
                      <tr key={s.name} className="border-b last:border-0">
                        <td className="px-4 py-3 font-medium">{s.name}</td>
                        <td className="px-4 py-3 text-muted-foreground">{describeRules(effectiveRules(s))}</td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {s.entryFee > 0 ? `$${s.entryFee}` : 'Free'}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">{s.prizeFund || prizeFundLabel(s) || 'None'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

              </>
            )}

            {/* Registered players — by section, sorted by name */}
            <div id="whos-coming" className="scroll-mt-32">
              <h2 className="text-xl font-bold text-ink">
                Registered players
                {activeRoster.length > 0 && (
                  <span className="ml-2 text-base font-normal text-muted-foreground">
                    · {activeRoster.length}
                  </span>
                )}
              </h2>
              {activeRoster.length === 0 ? (
                <p className="mt-4 text-sm text-muted-foreground">No players registered yet.</p>
              ) : (
                <div className="mt-4 overflow-hidden rounded-xl border">
                  {rosterSections.map((sectionName) => {
                    const players = rosterBySectionMap.get(sectionName) ?? []
                    return (
                      <div key={sectionName}>
                        <div className="border-b bg-lca-gold/8 px-4 py-2">
                          <span className="text-xs font-semibold uppercase tracking-wide text-ink">
                            {sectionName}
                          </span>
                          <span className="ml-2 text-xs text-muted-foreground">
                            · {players.length} {players.length === 1 ? 'player' : 'players'}
                          </span>
                        </div>
                        <ul className="divide-y">
                          {players.map((player) => (
                            <li
                              key={player.member_id}
                              className="flex items-center justify-between px-4 py-2.5"
                            >
                              <div>
                                <p className="text-sm font-medium text-ink">
                                  {player.full_name}
                                </p>
                                {player.uscf_id && (
                                  <p className="text-xs text-muted-foreground">
                                    US Chess ID {player.uscf_id}
                                  </p>
                                )}
                              </div>
                              {player.uscf_rating != null && (
                                <span className="font-mono text-sm text-muted-foreground">
                                  {player.uscf_rating}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {FEATURES.newEventPage && <VenueTravel venue={tournament.venue} location={tournament.location} />}

            {/* Custom details */}
            {customDetails.length > 0 && (
              <div id="good-to-know" className="scroll-mt-32 space-y-6">
                {customDetails.map((cd, i) => (
                  <div key={i}>
                    <h2 className="text-xl font-bold text-ink">{cd.title}</h2>
                    <p className="mt-2 whitespace-pre-wrap text-muted-foreground">{cd.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ── Sidebar ── */}
          <div className={cn('h-fit space-y-4 lg:sticky lg:top-20', FEATURES.newEventPage && (registerFirst ? 'order-1 lg:order-none lg:top-32' : 'order-first lg:order-none'))}>

            {!registerFirst && factsCard}

            {/* Registration card */}
            <div id={registerFirst ? REGISTER_CARD : undefined} className={cn('overflow-hidden rounded-xl border shadow-sm', registerFirst && 'scroll-mt-32 bg-card')}>
              {registerFirst ? (
                <RegisterLead
                  headingId={REGISTER_HEADING} heading={myRegistration && !viewing ? 'Your registration' : 'Register'}
                  stage={stage} full={isFull} price={leadPrice} entered={placesFilled} limit={tournament.max_players ?? null}
                  closes={stage === 'open' && closesText && !myRegistration ? `Closes ${formatCloseTime(closesText)}` : null}
                />
              ) : (
              <div className="bg-brand-navy px-5 py-4">
                <h2 className="font-semibold text-white">
                  {myRegistration && !viewing ? 'Your registration' : 'Register'}
                </h2>
                {(tournament.registration_closes_at || tournament.registration_deadline) && !myRegistration && (
                  <p className="mt-0.5 text-xs text-white/50">
                    Registration closes {formatCloseTime(tournament.registration_closes_at || tournament.registration_deadline || '')}
                  </p>
                )}
              </div>
              )}

              <div className={cn('bg-card p-5', registerFirst && 'pt-0')}>
                {!registerFirst && <dl className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">{tournament.max_players ? 'Spots filled' : 'Registered'}</dt>
                    <dd className="font-medium">
                      {tournament.max_players ? `${placesFilled} of ${tournament.max_players}` : activeRoster.length || 'None yet'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Format</dt>
                    <dd className="text-right font-medium">
                      {formatLine}
                    </dd>
                  </div>
                  {tournament.time_control && (
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground"><GlossaryLink id="time-control" className="-my-3 inline-flex min-h-11 items-center">Time control</GlossaryLink></dt>
                      <dd className="text-right font-medium">{spellTimeControl(tournament.time_control)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Status</dt>
                    <dd>
                      {regStatus === 'open' && tournament.status === 'upcoming' ? (
                        <span className="rounded-full bg-status-open-tint px-2 py-0.5 text-xs font-medium text-status-open">
                          Open
                        </span>
                      ) : (
                        <span className="text-sm text-muted-foreground capitalize">{regStatus}</span>
                      )}
                    </dd>
                  </div>
                </dl>}

                {/* Already registered */}
                {myRegistration && !confirmation && viewing && (
                  <div className="mt-5 rounded-lg border bg-muted/40 px-3 py-2.5 text-sm">
                    <h3 className="font-medium text-ink">{authMember?.full_name}</h3>
                    <p className="text-muted-foreground">
                      {myWithdrawn
                        ? 'Withdrawn'
                        : `${myWaitlisted ? 'Waitlisted' : 'Registered'} · ${myRegistration.section}${myWaitlisted ? '' : myRegistration.payment_status === 'paid' ? ' · paid' : myRegistration.payment_status === 'refunded' ? ' · refunded' : ' · payment pending'}`}
                    </p>
                  </div>
                )}
                {myRegistration && !confirmation && myWithdrawn && !viewing && (
                  <div className="mt-5 space-y-2 rounded-lg border bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">
                    <p className="font-medium text-foreground">You've withdrawn from this tournament.</p>
                    <p>To be put back in, contact the tournament director.</p>
                    {registerError && <p className="text-destructive">{registerError}</p>}
                  </div>
                )}
                {myRegistration && !confirmation && !myWithdrawn && !viewing && (
                  <div className="mt-5 space-y-3">
                    <div className={cn(
                      'flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium',
                      myWaitlisted
                        ? 'border-border bg-muted/40 text-ink'
                        : myRegistration.payment_status === 'paid'
                        ? 'border-ok-200 bg-ok-50 text-ok'
                        : 'border-lca-gold/40 bg-lca-gold/10 text-ink',
                    )}>
                      <CheckCircle2 className="size-4" />
                      {myWaitlisted ? 'Waitlisted' : 'Registered'} · {myRegistration.section}
                      {!myWaitlisted && myRegistration.payment_status !== 'paid' && !isCancelled(tournament.cancelled_at) && ' · payment pending'}
                    </div>
                    {myWaitlisted && (
                      <p className="text-xs text-muted-foreground">
                        If a spot opens, the director will email you. You won't be charged until then.
                      </p>
                    )}
                    {registerError && (
                      <p className="text-sm text-destructive">{registerError}</p>
                    )}
                    {membershipMissing && (
                      <Button asChild variant="outline" className="min-h-11 w-full"><Link to="/membership">Get your LCA membership</Link></Button>
                    )}
                    {!myWaitlisted && myRegistration.payment_status === 'paid' && tournament.status === 'upcoming' && !isCancelled(tournament.cancelled_at) && tournament.sections.length > 1 && (
                      <p className="text-sm text-muted-foreground">
                        To change your section, <Link to="/contact" className="font-medium text-ink underline">contact the organizers</Link>.
                      </p>
                    )}
                    {!myWaitlisted && myRegistration.payment_status === 'pending' && !isCancelled(tournament.cancelled_at) && (
                      <>
                      {!!myRegistration.payment_amount && <p className="text-sm text-ink">Amount due: {moneyWords(myRegistration.payment_amount)}</p>}
                      <Button
                        type="button"
                        className={cn('w-full', goldBtn)}
                        disabled={payingNow}
                        onClick={handlePayNow}
                      >
                        {payingNow ? 'Redirecting…' : 'Complete payment'}
                      </Button>
                      </>
                    )}
                    {shouldOfferSectionChange({ switchOn: FEATURES.changeSection, entry: myRegistration, tournament }) && !mySectionPaired && !isCancelled(tournament.cancelled_at) && (
                      <ChangeSection
                        tournament={tournament}
                        registrationId={myRegistration.id}
                        currentSection={myRegistration.section}
                        who={null}
                        rating={authMember?.uscf_rating ?? null}
                        onMoved={(section) => {
                          setMyRegistration((prev) => (prev ? { ...prev, section } : prev))
                          getTournament(tournament.id).then((data) => setRoster(data.roster)).catch(() => { /* the roster is read again on the next visit */ })
                        }}
                      />
                    )}
                    {stage !== 'finished' && tournament.status !== 'completed' && (
                      <div>
                        <p className="mb-2 text-xs font-medium text-ink">Bye rounds</p>
                        <ByeRoundsEditor
                          registration={myRegistration}
                          totalRounds={tournament.rounds}
                          pairedThrough={pairedThrough}
                          onSave={handleUpdateByes}
                        />
                      </div>
                    )}
                    {!mySectionPaired && tournament.status !== 'completed' && (
                      <button
                        type="button"
                        onClick={handleWithdraw}
                        disabled={withdrawing}
                        className="w-full text-center text-xs text-muted-foreground underline-offset-2 hover:text-destructive hover:underline"
                      >
                        {withdrawing ? 'Withdrawing…' : myWaitlisted ? 'Leave the waitlist' : 'Withdraw from this tournament'}
                      </button>
                    )}
                  </div>
                )}

                {/* Registration open form */}
                {/* The confirmation stays once the event is read back with the new entry in it. */}
                {(confirmation || !myRegistration) && !viewing && regStatus === 'open' && tournament.status === 'upcoming' && !(oneList && !confirmation) && (
                  familyLoading ? (
                    <p role="status" className="mt-5 text-sm text-muted-foreground">Loading who can play…</p>
                  ) : confirmation ? (
                    <div ref={submittedBox} tabIndex={-1} className="mt-5 space-y-4 rounded-lg border border-ok-200 bg-ok-50 p-4 outline-none">
                      <div className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 size-5 flex-shrink-0 text-ok-700" />
                        <div>
                          <p className="font-medium text-ok-900">{confirmation.waitlisted ? 'You\u2019re on the waitlist' : 'Registration submitted'}</p>
                          <p className="mt-1 text-sm text-ok">{confirmation.message}</p>
                        </div>
                      </div>
                      {warnings.map((w) => (
                        <p key={w} className="rounded-md border border-warn-300 bg-warn-50 p-2.5 text-xs text-warn-900">{w}</p>
                      ))}
                      {confirmation.paymentUrl && !!confirmation.amount && !isCancelled(tournament.cancelled_at) && (
                        <p className="text-sm text-ink">Amount due: {moneyWords(confirmation.amount)}</p>
                      )}
                      {confirmation.paymentUrl && !isCancelled(tournament.cancelled_at) && (
                        <Button asChild className={cn('w-full', goldBtn)}>
                          <a href={confirmation.paymentUrl} target="_blank" rel="noopener noreferrer">
                            Complete payment (Stripe)
                          </a>
                        </Button>
                      )}
                      <Button asChild variant="outline" className="w-full">
                        <Link to="/dashboard">View my profile</Link>
                      </Button>
                    </div>
                  ) : (
                    FEATURES.householdCheckout && !isFull ? <HouseholdRegisterLinks tournamentId={tournament.id} signedIn={!!user} /> : <form onSubmit={handleRegisterClick} className="mt-5 space-y-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="section">Section</Label>
                        <select
                          id="section"
                          className={cn('w-full rounded-md border bg-background px-3 py-2 text-sm', FEATURES.newEventPage && 'min-h-11')}
                          value={selectedSection}
                          onChange={(e) => { setSelectedSection(e.target.value); setGradeTicks(NO_TICKS); setRegisterError(null); refreshNow() }}
                        >
                          {tournament.sections.length > 1 && <option value="" disabled>Choose a section</option>}
                          {tournament.sections.map((s) => {
                            const amount = priceFor(s.name).amount
                            return (
                              <option key={s.name} value={s.name}>
                                {s.name}{amount > 0 ? `, $${amount}` : ''}
                              </option>
                            )
                          })}
                        </select>
                        {chosenSection && <p className="text-xs text-muted-foreground">{describeRules(chosenRules)}</p>}
                      </div>

                      {asksGrade(chosenSection) && (
                        <GradeConfirm section={chosenSection} ticks={gradeTicks} onChange={(next) => { setGradeTicks(next); setRegisterError(null) }} who={null} />
                      )}

                      {blockingProblem && (
                        <p className="rounded-md border border-warn-300 bg-warn-50 p-2.5 text-xs text-warn-900">
                          {blockingProblem} Pick another section, or ask the director if you think this is wrong.
                        </p>
                      )}

                      {expiresBefore && (
                        <p className="rounded-md border border-warn-300 bg-warn-50 p-2.5 text-xs text-warn-900">
                          Your US Chess membership expires {expiresBefore}, before this event. Renew it at uschess.org so your games can be rated.
                        </p>
                      )}

                      {!isFull && chosenSection && (chosenPrice.lines.length > 0) && (
                        <div className="space-y-1 rounded-lg border bg-muted/30 p-3 text-xs">
                          <PriceLines price={chosenPrice} />
                        </div>
                      )}

                      {isFull && (
                        <p className="text-xs text-muted-foreground">
                          This tournament is full{tournament.waitlist_count ? ` (${tournament.waitlist_count} on the waitlist)` : ''}.
                          Join the waitlist and the director will email you if a spot opens. No charge until then.
                        </p>
                      )}

                      {tournament.rounds > 1 && (
                        <div className="space-y-1.5">
                          <Label>
                            Bye rounds{' '}
                            <span className="text-xs font-normal text-muted-foreground">
                              (optional, max {maxByes})
                            </span>
                          </Label>
                          <div className="flex flex-wrap gap-1.5">
                            {Array.from({ length: tournament.rounds }, (_, i) => i + 1).map((round) => {
                              const isSel = selectedByes.includes(round)
                              const wouldExceed = !isSel && selectedByes.length >= maxByes
                              return (
                                <button
                                  key={round}
                                  type="button"
                                  aria-pressed={isSel}
                                  disabled={wouldExceed}
                                  onClick={() => toggleBye(round)}
                                  className={cn(
                                    'inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                                    isSel
                                      ? 'border-brand-navy bg-brand-navy text-white'
                                      : wouldExceed
                                      ? 'cursor-not-allowed border-border text-muted-foreground/40'
                                      : 'border-border text-muted-foreground hover:border-ink/40',
                                  )}
                                >
                                  {isSel && <Check className="size-3.5" aria-hidden="true" />}
                                  Rd {round}
                                </button>
                              )
                            })}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Half-point byes. You can update these later.
                          </p>
                        </div>
                      )}

                      {isRated && user && authMember && !authMember.uscf_id && (
                        <div className="space-y-2 rounded-lg border border-lca-gold/40 bg-lca-gold/5 p-3">
                          <p className="text-sm font-medium text-ink">This event is US Chess rated. You need a US Chess ID to enter.</p>
                          <UsChessIdBox id="entry-uscf-id" who={null} value={typedId} onChange={setTypedId} />
                          <UsChessJoinLine />
                        </div>
                      )}

                      {registerError && (
                        <div ref={refusalBox} role="alert" tabIndex={-1} className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                          {registerError}
                          {isRated && !authMember?.uscf_id && user && (
                            <Link to="/dashboard?tab=profile" className="mt-2 block font-medium underline">
                              Add US Chess ID to your profile →
                            </Link>
                          )}
                          {isRated && !authMember?.uscf_id && user && <span className="block">Or type all 8 digits in the box above and press the button again.</span>}
                        </div>
                      )}

                      {selfNeedsMembership && !isFull && (
                        <p data-slot="membership-needed" className="rounded-md border border-warn-300 bg-warn-50 p-2.5 text-sm text-warn-900">
                          This event needs a current LCA membership, and you don't have one for its date. Add it at the next step and pay once for both.
                        </p>
                      )}

                      <Button type="submit" size="lg" className={cn('min-h-11 w-full', goldBtn)} disabled={registering || !!blockingProblem}>
                        {registering ? 'Submitting…' : isFull ? 'Join the waitlist' : selfNeedsMembership ? 'Continue: membership and entry' : 'Register now'}
                      </Button>

                      {!user && (
                        <p className="text-center text-xs text-muted-foreground">
                          You'll be asked to log in or create an account.
                        </p>
                      )}
                    </form>
                  )
                )}

                {/* Family registration: only renders for members with children */}
                {user && authMember && regStatus === 'open' && tournament.status === 'upcoming' && !FEATURES.householdCheckout && (
                  <FamilyRegistrationPanel
                    tournament={tournament}
                    selfName={authMember.full_name}
                    selfUscfId={authMember.uscf_id ?? null}
                    selfRating={authMember.uscf_rating ?? null}
                    selfRegistered={!!myRegistration || !!confirmation}
                    finishProfile={finishProfile}
                    viewing={viewing}
                    oneList={oneList}
                    carried={chosenFrom(addressQuery, tournament)}
                    onFamily={setFamilyCount}
                    onOwnId={refreshMember}
                    join={membershipAtEntry.on && !isFull ? { selfNeeds: selfNeedsMembership, childNeeds: needsMembership, go: toJoinCheckout } : undefined}
                  />
                )}

                {/* The household checkout, for someone already entered (or looking at a child's page) who has more players to enter. */}
                {FEATURES.householdCheckout && user && authMember && (myRegistration || viewing) && !isFull && regStatus === 'open' && tournament.status === 'upcoming' && (
                  <HouseholdRegisterLinks tournamentId={tournament.id} signedIn familyOnly />
                )}

                {/* Registration not open */}
                {!myRegistration && regStatus !== 'open' && (
                  <div className="mt-5 space-y-3">
                    <p className="text-sm text-muted-foreground">
                      {regStatus === 'closed'
                        ? (isCancelled(tournament.cancelled_at) ? 'This event has been cancelled.' : 'Registration is closed.')
                        : 'Registration isn\'t open yet.'}
                    </p>
                    {user && regStatus !== 'closed' && !viewing && (
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11 w-full"
                        onClick={handleToggleReminder}
                        disabled={togglingReminder}
                      >
                        {reminderOptedIn ? (
                          <><BellOff className="mr-2 size-4" /> Remove notification</>
                        ) : (
                          <><Bell className="mr-2 size-4" /> Notify me when it opens</>
                        )}
                      </Button>
                    )}
                    {reminderRefusal && <p role="alert" className="text-sm text-destructive">{reminderRefusal}</p>}
                    {/* Only while there is still an opening to be told about: a closed or finished event has none. */}
                    {!user && regStatus !== 'closed' && (
                      <Button asChild size="lg" variant="do" className="min-h-11 w-full">
                        <Link to="/login" state={{ from: location.pathname }}>
                          Log in to get notified
                        </Link>
                      </Button>
                    )}
                  </div>
                )}

                {tournament.status !== 'upcoming' && (
                  <p className="mt-4 text-sm text-muted-foreground">
                    {tournament.status === 'active'
                      ? 'This tournament is in progress.'
                      : 'This tournament has concluded.'}
                  </p>
                )}
              </div>
            </div>
            {registerFirst && factsCard}
          </div>
        </div>
      </section>
      {showBar && (
        <MobileRegisterBar
          price={leadPrice} spots={spotsWords(placesFilled, tournament.max_players ?? null)}
          label={isFull ? 'Join the waitlist' : 'Register'} cardId={REGISTER_CARD} headingId={REGISTER_HEADING}
        />
      )}
    </div>
  )
}

/** "$300 in prizes" from the prizes the director set, when there's cash. */
function prizeFundLabel(s: ApiTournamentDetail['sections'][number]): string | null {
  const sum = (slots: Array<{ amount?: number }> = []) => slots.reduce((a, x) => a + Math.max(0, x.amount ?? 0), 0)
  const cash = sum(s.prizes?.place) + (s.prizes?.classes ?? []).reduce((a, c) => a + sum(c.prizes), 0)
  return cash > 0 ? `$${cash} in prizes` : null
}

/** "Fri, Oct 16, 6:00 PM" for a Central wall-clock value like "2026-10-16T18:00". */
function formatCloseTime(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(value)
  if (!m) return value
  const [, y, mo, d, h, mi] = m
  const date = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h ?? 23), Number(mi ?? 59)))
  const day = date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
  if (h === undefined) return day
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })
  return `${day}, ${time} Central`
}
