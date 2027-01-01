// src/pages/TournamentManagePage.tsx
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { applyWalkInLookup, type WalkInFilled } from '@/areas/events/walkInLookup'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { EventConsolePage } from '@/pages/EventConsolePage'
import { EventSetupPage } from '@/pages/EventSetupPage'
import { ArrowLeft, Eye, EyeOff, Trophy, Users } from 'lucide-react'
import { DirectorsModal } from '@/areas/admin/components/DirectorsModal'

import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/usePageTitle'
import {
  adminAddWalkIn,
  adminAnnounce,
  adminLastAnnouncement,
  adminCreatePairings,
  ApiError,
  adminDeleteRoundPairings,
  adminDeleteTournament,
  adminGeneratePairings,
  adminGetRatingReport,
  adminGetTournamentManage,
  adminUpdateGameResult,
  adminUpdateTournament,
  getMe,
  getTournamentCreation,
  lookupUscfRating,
  offerWaitlistSpot,
  requestPayoutAccount,
  updateRegistration,
  updateTournamentRegistration,
  type ApiCustomDetail,
  type ApiManageRosterPlayer,
  type ApiPrizeAward,
  type ApiRatingReport,
  type ApiRoundScheduleItem,
  type ApiSectionDraft,
  type ApiStanding,
  type ApiTournamentCreation,
  type ApiTournamentDetail,
  type ApiTournamentGame,
} from '@/lib/api'
import { cn } from '@/lib/utils'
import { FEATURES } from '@/lib/features'
import { useAuth } from '@/contexts/auth-context'
import { canAccessAdmin, canUseMailing, isViewOnlyAdmin, toolsHomeFor, WORKSPACE_ROLES, holdsScholasticSeat } from '@/areas/admin/roles'
import { ViewOnlyNote } from '@/lib/viewOnly'
import { useViewOnly } from '@/hooks/useViewOnly'
import { ManageEmailTab, ManageStandingsTab, buildReportCsv } from '@/areas/workspace'
import { FeeNoticeStatus } from '@/areas/admin/components/FeeNotice'
import { feesRaised } from '@domain/events/creation'
import { approvalState } from '@domain/events/approval'
import { isCancelled } from '@domain/events/cancelled'
import { ApprovalWait, type WaitingEvent } from '@/areas/clubs/components/ApprovalWait'
import { regionEventsOn } from '@/areas/clubs/switches'
import {
  ALL_SECTIONS, TABS, TIME_CONTROL_PRESETS, VALID_TABS, amountOf, normalizeSchedule,
  pricesPaid, refusedForFees, sectionKeys, type TabId, type FormSnapshot, type PricingForm,
} from '@/areas/events/manageForm'
import { END_BEFORE_START_MESSAGE, MAX_PLAYERS_MESSAGE, ROUNDS_MESSAGE, endBeforeStart, maxPlayersOk, roundsOk } from '@domain/events/basics'
import { ManageDetailsTab } from '@/pages/tournamentManage/ManageDetailsTab'
import { ManageRegistrationTab } from '@/pages/tournamentManage/ManageRegistrationTab'
import { ManageRoundsTab } from '@/pages/tournamentManage/ManageRoundsTab'

/**
 * The manage page, and, with tdConsole on, the two director screens that
 * share its chunk and its guard: the console at /admin/tournaments/:id?view=live
 * and the setup checklist at ?view=setup. With the switch off, or with no
 * view, this is today's page.
 */
export function TournamentManagePage() {
  const [params] = useSearchParams()
  const view = params.get('view')
  if (FEATURES.tdConsole && view === 'live') return <EventConsolePage />
  if (FEATURES.tdConsole && view === 'setup') return <EventSetupPage />
  return <ManageEditor />
}

/** The manage page's state, loading and save handlers, which the page and its tabs read. */
function useManageEditor() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const [tournament, setTournament] = useState<ApiTournamentDetail | null>(null)
  const [roster, setRoster] = useState<ApiManageRosterPlayer[]>([])
  const [games, setGames] = useState<ApiTournamentGame[]>([])
  const [standings, setStandings] = useState<ApiStanding[]>([])
  const [prizes, setPrizes] = useState<ApiPrizeAward[]>([])
  const [standingsView, setStandingsView] = useState<'standings' | 'crosstable'>('standings')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  /** The part of the event whose Save last went through, said beside its button. */
  const [savedPart, setSavedPart] = useState<'details' | 'registration' | 'rounds' | null>(null)
  const [saving, setSaving] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [savingPairings, setSavingPairings] = useState(false)

  // The role the Danger zone reads. An LCA admin sees the zone, and with
  // standingDirectors on so does the creator of an unpublished draft with no
  // entries (creatorMayDelete, below); the server's DELETE decides either way.
  // NOTE: sourced via getMe() to avoid depending on an auth context this file
  // can't see; if the app has a useAuth() hook exposing member.role, swap it in.
  const [myRole, setMyRole] = useState<string | null>(null)
  // Back links go to the admin panel for admins, the workspace for reps/directors.
  const { role: authRole, member: authMember, directedTournamentIds, seats } = useAuth()
  // Someone directing an event with an ordinary member account works from the workspace.
  const backHref = authRole === 'member' ? '/workspace?tab=events' : toolsHomeFor(authRole, 'tournaments')
  // With regionEvents on, a person no tools page lets in (a regional
  // representative who is a plain member and directs no event, whom the
  // workspace would turn away) goes back to My region instead.
  const backToRegion = regionEventsOn() && !canAccessAdmin(authRole) && !WORKSPACE_ROLES.includes(authRole) && directedTournamentIds.length === 0
  // LCA Officers see events like an observer but without the mailing tools.
  const noEmailTab = isViewOnlyAdmin(authRole) && !canUseMailing(authRole) && !directedTournamentIds.includes(id ?? '')
  const visibleTabs = noEmailTab ? TABS.filter((t) => t.id !== 'email') : TABS

  // ── Details tab form state ──
  const [name, setName] = useState('')
  const [date, setDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [location, setLocation] = useState('')
  const [venue, setVenue] = useState('')
  const [description, setDescription] = useState('')
  const [maxPlayers, setMaxPlayers] = useState('')
  const [isRated, setIsRated] = useState(true)
  const [pairingSystem, setPairingSystem] = useState<'uscf' | 'fide'>('uscf')
  const [accelerated, setAccelerated] = useState(false)
  const [stateChampionship, setStateChampionship] = useState(false)
  const [keepApart, setKeepApart] = useState<'family' | 'family_club' | 'none'>('family')
  const [timeControl, setTimeControl] = useState('')
  const [customTimeControl, setCustomTimeControl] = useState('')
  // Each loaded section keeps its id while it is edited and goes back with
  // it on save, so the server matches it by id rather than by name.
  const [sections, setSections] = useState<ApiSectionDraft[]>([])
  const [customPreset, setCustomPreset] = useState('')
  const [customDetails, setCustomDetails] = useState<ApiCustomDetail[]>([])

  // ── Registration tab form state ──
  const [isVisible, setIsVisible] = useState(true)
  const [registrationStatus, setRegistrationStatus] = useState('draft')
  const [registrationClosesAt, setRegistrationClosesAt] = useState('')
  const [pricing, setPricing] = useState({ earlyDeadline: '', earlyDiscount: '', lateAfter: '', lateFee: '' })
  // Whether entering needs a current LCA membership. Only a club-run event
  // can switch it off, and only an LCA admin or that club's rep may change it.
  const [requiresMembership, setRequiresMembership] = useState(true)
  const [waitlist, setWaitlist] = useState<ApiManageRosterPlayer[]>([])
  const [offering, setOffering] = useState<string | null>(null)

  // ── Rounds tab form state ──
  const [rounds, setRounds] = useState('5')
  const [roundSchedule, setRoundSchedule] = useState<ApiRoundScheduleItem[]>([])
  const [autoFillGap, setAutoFillGap] = useState(120)

  // State, not a ref: the dirty-state markers below are derived from this
  // during render, so React has to know when it changes. As a ref, saving a
  // tab left its "unsaved" dot showing until some unrelated state happened
  // to trigger the next render.
  const [snapshot, setSnapshot] = useState<FormSnapshot | null>(null)
  const appliedDefaultTab = useRef(false)

  // '__all__' pairs the next round in every section at once (the default).
  const [generateForm, setGenerateForm] = useState({ round: '1', section: '__all__' })
  const [pairingNotes, setPairingNotes] = useState<string[]>([])
  const [savingStatus, setSavingStatus] = useState(false)
  const [savedGameId, setSavedGameId] = useState<string | null>(null)
  // An observer is view-only here, as on every admin screen, but with
  // standingDirectors on not on an event they direct: the president works on
  // the events they create through their director row, and stays view-only
  // on every other event.
  // So does the Scholastic Director on the events they direct.
  const viewOnly = useViewOnly() && !((FEATURES.standingDirectors || holdsScholasticSeat(seats ?? [])) && !!id && directedTournamentIds.includes(id))
  /** The round the engine will pair next in a section: one past the last paired. */
  const nextRoundFor = (section: string) =>
    games.filter((g) => g.section === section).reduce((max, g) => Math.max(max, g.round), 0) + 1
  // A round or board left null follows the event: the section's current round, and its next free board.
  const [pairingForm, setPairingForm] = useState({
    round: null as string | null, section: 'Open', whiteMemberId: '', blackMemberId: '', board: null as string | null,
  })
  const pairingRound = pairingForm.round ?? String(Math.max(1, nextRoundFor(pairingForm.section) - 1))
  /** The lowest board number not used in a section's round. */
  const freeBoard = (section: string, round: number) => {
    const used = new Set(games.filter((g) => g.section === section && g.round === round).map((g) => g.board))
    let board = 1
    while (used.has(board)) board += 1
    return board
  }
  const pairingBoard = pairingForm.board ?? String(freeBoard(pairingForm.section, Number(pairingRound)))
  // Whether the notes of the last pairing were asked for beside the results, so they are said there.
  const [notesBesideResults, setNotesBesideResults] = useState(false)
  // Saves a dropped connection lost, each said by name with a Retry.
  const [failed, setFailed] = useState<Array<{ key: string; words: string; retry: () => void }>>([])
  const forget = (key: string) => setFailed((list) => list.filter((f) => f.key !== key))
  const remember = (key: string, words: string, retry: () => void) =>
    setFailed((list) => [...list.filter((f) => f.key !== key), { key, words, retry: () => { forget(key); retry() } }])

  // Roster editing
  const [rosterSaving, setRosterSaving] = useState<string | null>(null)

  // Check-in filter for pairing generation (defaults on when any check-ins exist,
  // until the TD touches it)
  const [onlyCheckedIn, setOnlyCheckedIn] = useState(false)
  const onlyCheckedInTouched = useRef(false)

  /** The director's own choice, which the default no longer overrides. */
  const chooseOnlyCheckedIn = (only: boolean) => {
    onlyCheckedInTouched.current = true
    setOnlyCheckedIn(only)
  }

  // Walk-in form
  const [walkIn, setWalkIn] = useState({ fullName: '', uscfId: '', uscfRating: '', section: '' })
  // What the last US Chess look-up filled in, so the next look-up can replace it (src/areas/events/walkInLookup.ts).
  const walkInFilled = useRef<WalkInFilled>(null)
  const [walkInSaving, setWalkInSaving] = useState(false)
  const [walkInLookingUp, setWalkInLookingUp] = useState(false)
  // What the last Look up found wanting, and who the last Add walk-in added.
  const [walkInLookupNote, setWalkInLookupNote] = useState('')
  const [walkInAdded, setWalkInAdded] = useState('')
  const [walkInMarkPaid, setWalkInMarkPaid] = useState(true)
  // With the walkInCheckIn switch on, a walk-in is checked in as it is added unless the director clears the box;
  // the choice is kept from one walk-in to the next.
  const [walkInCheckIn, setWalkInCheckIn] = useState(true)

  // Delete-round control
  const [deleteSection, setDeleteSection] = useState('')
  const [deletingRound, setDeletingRound] = useState(false)

  // Announce
  const [announce, setAnnounce] = useState({ subject: '', body: '' })
  const [announceSending, setAnnounceSending] = useState(false)
  const [announceResult, setAnnounceResult] = useState<string | null>(null)
  // The event's last send to its entrants, read when the Email tab opens, so a send the five-minute run finished shows its counts.
  const [lastAnnouncement, setLastAnnouncement] = useState<string | null>(null)

  // Rating report
  const [report, setReport] = useState<ApiRatingReport | null>(null)
  const [reportLoading, setReportLoading] = useState(false)

  // Danger zone
  const [deleteConfirmName, setDeleteConfirmName] = useState('')
  const [deletingTournament, setDeletingTournament] = useState(false)
  // Every entry in the manage answer, waitlisted and withdrawn ones included,
  // as the server's delete counts them: the roster and the waitlist below
  // each leave some out.
  const [entryCount, setEntryCount] = useState(0)

  // The fee notices, with standingDirectors on: what the signed-in person may
  // do with fees, read once as the page opens; whether their payout request
  // has gone; whether the server refused a raised fee all the same (a page
  // loaded before the rule changed), which G1's panel shows in place of the
  // red strip; and a failed ask's words, the red strip's own, which the
  // status line says while the panel shows, until the next press.
  const [creation, setCreation] = useState<ApiTournamentCreation | null>(null)
  // With regionEvents on: who the server lets move the event through the LCA
  // admins' wait (the manage answer's `approval`, sent only while
  // REGION_EVENTS_ON is set); null when the answer carries none.
  const [approval, setApproval] = useState<NonNullable<ManageData['approval']> | null>(null)
  const [payoutAsked, setPayoutAsked] = useState(false)
  const [feeRefused, setFeeRefused] = useState(false)
  const [askFailure, setAskFailure] = useState<string | null>(null)

  usePageTitle(tournament ? `Manage ${tournament.name}` : 'Manage Tournament')

  type ManageData = Awaited<ReturnType<typeof adminGetTournamentManage>>

  /**
   * Everything a fetch result puts on screen, split out from the fetch
   * itself. The mount effect can then apply it from a promise callback (a
   * mount effect must not call something that sets state synchronously),
   * while the nine mutation handlers below still get one loadManage() to
   * await after they change something.
   */
  function applyManage(data: ManageData) {
    const t = data.tournament
    setTournament(t)
    setApproval(data.approval ?? null)
    splitRoster(data.roster ?? [])
    setGames(data.games)
    setStandings(data.standings)
    setPrizes(data.prizes ?? [])

    // Normalize once so form state, the rounds→schedule sync effect, and the
    // snapshot all agree: no false "unsaved changes" straight after load.
    const nName = t.name ?? ''
    const nDate = (t.date ?? '').slice(0, 10)
    const nEndDate = (t.end_date ?? '').slice(0, 10)
    const nLocation = t.location ?? ''
    const nVenue = t.venue ?? ''
    const nDescription = t.description ?? ''
    const nMaxPlayers = t.max_players != null ? String(t.max_players) : ''
    const nIsRated = t.is_rated !== 0
    const nPairingSystem: 'uscf' | 'fide' = t.pairing_system === 'fide' ? 'fide' : 'uscf'
    const nAccelerated = !!t.accelerated
    const nKeepApart = t.keep_apart ?? 'family'
    const nStateChampionship = !!t.is_state_championship
    const nTimeControl = t.time_control ?? ''
    const nSections = t.sections ?? []
    const nCustomDetails = t.custom_details ?? []
    const nIsVisible = t.is_visible !== 0
    const nRegistrationStatus = t.registration_status ?? 'draft'
    const nRegistrationClosesAt = (t.registration_closes_at ?? '').slice(0, 16)
    const money = (n: number | null | undefined) => (n ? String(n) : '')
    const nPricing = {
      earlyDeadline: (t.early_deadline ?? '').slice(0, 16),
      earlyDiscount: money(t.early_discount),
      lateAfter: (t.late_after ?? '').slice(0, 16),
      lateFee: money(t.late_fee),
    }
    const nRequiresMembership = t.requires_lca_membership !== 0
    const nRounds = String(t.rounds ?? 5)
    const nRoundSchedule = normalizeSchedule(t.round_schedule ?? [], Number(nRounds))

    setName(nName)
    setDate(nDate)
    setEndDate(nEndDate)
    setLocation(nLocation)
    setVenue(nVenue)
    setDescription(nDescription)
    setMaxPlayers(nMaxPlayers)
    setIsRated(nIsRated)
    setPairingSystem(nPairingSystem)
    setAccelerated(nAccelerated)
    setKeepApart(nKeepApart)
    setStateChampionship(nStateChampionship)
    setTimeControl(nTimeControl)
    setCustomTimeControl(
      nTimeControl && !TIME_CONTROL_PRESETS.includes(nTimeControl) ? nTimeControl : '',
    )
    setSections(nSections)
    setCustomDetails(nCustomDetails)
    setIsVisible(nIsVisible)
    setRegistrationStatus(nRegistrationStatus)
    setRegistrationClosesAt(nRegistrationClosesAt)
    setPricing(nPricing)
    setRequiresMembership(nRequiresMembership)
    setRounds(nRounds)
    setRoundSchedule(nRoundSchedule)

    setSnapshot({
      name: nName,
      date: nDate,
      endDate: nEndDate,
      location: nLocation,
      venue: nVenue,
      description: nDescription,
      maxPlayers: nMaxPlayers,
      isRated: nIsRated,
      pairingSystem: nPairingSystem,
      accelerated: nAccelerated,
      keepApart: nKeepApart,
      stateChampionship: nStateChampionship,
      timeControl: nTimeControl,
      sections: JSON.stringify(nSections),
      customDetails: JSON.stringify(nCustomDetails),
      isVisible: nIsVisible,
      registrationStatus: nRegistrationStatus,
      registrationClosesAt: nRegistrationClosesAt,
      pricing: JSON.stringify(nPricing),
      requiresMembership: nRequiresMembership,
      rounds: nRounds,
      roundSchedule: JSON.stringify(nRoundSchedule),
    })

    const defaultSection = nSections[0]?.name ?? 'Open'
    setGenerateForm((p) => ({ ...p, section: nSections.length > 1 ? '__all__' : defaultSection }))
    setPairingForm((p) => ({ ...p, section: defaultSection }))
    // A walk-in's section is chosen by the director, unless there is only one.
    setWalkIn((p) => ({ ...p, section: p.section || (nSections.length === 1 ? defaultSection : '') }))
    setDeleteSection((p) => p || defaultSection)
  }

  /**
   * Refresh the live data (roster, games, standings) without blanking the
   * page or touching any half-edited form. Used after results and other
   * at-the-board actions, which happen dozens of times a round.
   */
  /**
   * Waitlisted entries get their own list; everywhere else sees only real
   * entrants. The Danger zone's count takes every entry, as the server's does.
   */
  function splitRoster(all: ApiManageRosterPlayer[]) {
    setRoster(all.filter((p) => !p.waitlisted_at))
    setWaitlist(all.filter((p) => p.waitlisted_at && !p.withdrawn_at))
    setEntryCount(all.length)
  }

  async function handleOfferSpot(player: ApiManageRosterPlayer) {
    if (!id) return
    if (!window.confirm(`Offer ${player.full_name} a spot in ${player.section}? They'll be emailed${tournament?.max_players && roster.filter((p) => !p.withdrawn_at).length >= tournament.max_players ? ', and the event will go over its player cap' : ''}.`)) return
    setOffering(player.registration_id)
    setError(null)
    try {
      await offerWaitlistSpot(id, player.registration_id)
      await refreshLive()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not offer the spot')
    } finally {
      setOffering(null)
    }
  }

  async function refreshLive() {
    if (!id) return
    try {
      const data = await adminGetTournamentManage(id)
      setTournament(data.tournament)
      splitRoster(data.roster ?? [])
      setGames(data.games)
      setStandings(data.standings)
      setPrizes(data.prizes ?? [])
    } catch (err) {
      // fetch throws a TypeError when the request never got an answer.
      if (err instanceof TypeError) setError('No connection. The page could not be updated.')
      else setError(err instanceof Error ? err.message : 'Failed to refresh')
    }
  }

  /** The read after a save. The page stays drawn while it runs, so whoever saved keeps their place in a long form. */
  async function loadManage() {
    if (!id) return
    setError(null)
    try {
      applyManage(await adminGetTournamentManage(id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tournament')
    }
  }

  useEffect(() => {
    if (!id) return
    let cancelled = false
    adminGetTournamentManage(id)
      .then((data) => { if (!cancelled) applyManage(data) })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load tournament')
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useEffect(() => {
    getMe()
      .then((data) => setMyRole(data.member.role))
      .catch(() => setMyRole(null))
  }, [])

  // With standingDirectors on, the page asks once what the signed-in person
  // may do with fees (GET /api/me/tournament-creation): someone who may not
  // charge one is told before saving a price above the one the page loaded
  // (G1), and a standing director's fees carry their note (G2). An answer
  // that fails draws neither; the save's own check still decides.
  useEffect(() => {
    if (!FEATURES.standingDirectors) return
    let cancelled = false
    getTournamentCreation()
      .then((answer) => { if (!cancelled) setCreation(answer) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])

  // G1's Keep it at $0 takes the panel away with the button pressed in it,
  // which would drop the focus to the page and start the next Tab again at
  // its top. The focus goes instead to the box whose price was put back,
  // once the page has drawn that price, so a screen reader reads the price
  // as it now is: a section's fee box on the Details tab, or the early-entry
  // discount or the late fee box on the Registration tab. An event with no
  // live section, where only a refused save draws the panel, has no fee box,
  // so the Add button beside the custom section's name takes the focus: the
  // last control before the panel's place, in the same card.
  const feeBoxes = useRef(new Map<string, HTMLInputElement>())
  const earlyBox = useRef<HTMLInputElement>(null)
  const lateBox = useRef<HTMLInputElement>(null)
  const addSectionButton = useRef<HTMLButtonElement>(null)
  /** The control to move the focus to once Keep it at $0's prices are drawn. */
  const focusAfterKeep = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const to = focusAfterKeep.current
    focusAfterKeep.current = null
    if (to?.isConnected) to.focus()
  })

  // Default the check-in filter on when any check-ins exist, but never
  // override a choice the TD has made this session.
  useEffect(() => {
    if (!onlyCheckedInTouched.current) {
      setOnlyCheckedIn(roster.some((p) => p.checked_in_at && !p.withdrawn_at))
    }
  }, [roster])

  // Sync round schedule rows when the rounds count changes. Adjusting state
  // during render is React's own answer to resetting on a changed value, and
  // it keeps the times a user has already typed, which is why this cannot
  // just be computed fresh each render.
  const [lastRounds, setLastRounds] = useState(rounds)
  if (rounds !== lastRounds) {
    setLastRounds(rounds)
    const n = Number(rounds)
    if (n && n >= 1) setRoundSchedule((prev) => normalizeSchedule(prev, n))
  }

  // ── Tabs ──

  const tabParam = searchParams.get('tab')
  const activeTab: TabId = (VALID_TABS as readonly string[]).includes(tabParam ?? '') && !(noEmailTab && tabParam === 'email')
    ? (tabParam as TabId)
    : 'details'

  // Default tab (only when no explicit ?tab= in URL), once, after first load:
  // games exist → rounds; else reg not draft → registration; else details.
  useEffect(() => {
    if (loading || !tournament || appliedDefaultTab.current) return
    appliedDefaultTab.current = true
    const param = searchParams.get('tab')
    if (param && (VALID_TABS as readonly string[]).includes(param)) return
    const def: TabId = games.length > 0
      ? 'rounds'
      : registrationStatus !== 'draft'
      ? 'registration'
      : 'details'
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set('tab', def)
      return next
    }, { replace: true })
  }, [loading, tournament]) // eslint-disable-line react-hooks/exhaustive-deps

  // The Email tab reads the event's last send to its entrants, so its counts show even after the page was left.
  useEffect(() => {
    if (activeTab !== 'email' || !id) return
    let live = true
    void (async () => {
      try {
        const { last } = await adminLastAnnouncement(id)
        if (live) setLastAnnouncement(last ? `Last email, "${last.subject}": ${last.words}` : null)
      } catch {
        // The counts are a convenience: the tab works without them.
      }
    })()
    return () => {
      live = false
    }
  }, [activeTab, id, announceResult])

  const snap = snapshot
  const detailsDirty = !!snap && (
    name !== snap.name ||
    date !== snap.date ||
    endDate !== snap.endDate ||
    location !== snap.location ||
    venue !== snap.venue ||
    description !== snap.description ||
    maxPlayers !== snap.maxPlayers ||
    isRated !== snap.isRated ||
    pairingSystem !== snap.pairingSystem ||
    accelerated !== snap.accelerated ||
    keepApart !== snap.keepApart ||
    stateChampionship !== snap.stateChampionship ||
    timeControl !== snap.timeControl ||
    JSON.stringify(sections) !== snap.sections ||
    JSON.stringify(customDetails) !== snap.customDetails
  )
  // The membership switch: club-run events only (an LCA-run event always
  // requires a membership), for an LCA admin or the organizing club's rep.
  const showMembershipSwitch = FEATURES.membershipRequirementSwitch &&
    !!tournament?.club_id &&
    (authRole === 'lca_admin' || (authRole === 'club_rep' && authMember?.club_id === tournament.club_id))
  // The Danger zone for the event's creator, with standingDirectors on: an
  // unpublished draft with no entries, every entry counted as the server
  // counts them, so a draft whose only entry is waitlisted shows no zone.
  // The server's DELETE decides; it refuses a creator who has lost the grant.
  const creatorMayDelete = FEATURES.standingDirectors && !!tournament && !!authMember &&
    tournament.created_by === authMember.id && tournament.is_visible === 0 && entryCount === 0
  const registrationDirty = !!snap && (
    isVisible !== snap.isVisible ||
    registrationStatus !== snap.registrationStatus ||
    registrationClosesAt !== snap.registrationClosesAt ||
    JSON.stringify(pricing) !== snap.pricing ||
    requiresMembership !== snap.requiresMembership
  )
  const scheduleDirty = !!snap && (
    rounds !== snap.rounds ||
    JSON.stringify(roundSchedule) !== snap.roundSchedule
  )
  const dirtyByTab: Partial<Record<TabId, boolean>> = {
    details: detailsDirty,
    registration: registrationDirty,
    rounds: scheduleDirty,
  }
  // "Saved." beside a Save button goes as soon as something under that button is edited again, and stays gone.
  if (savedPart && dirtyByTab[savedPart]) setSavedPart(null)

  /** Whether a typed price is above the one the page loaded, at any tier of any section, as the server's fee rule compares a save. */
  function typedAboveLoaded(s: FormSnapshot): boolean {
    const loaded = JSON.parse(s.sections) as ApiSectionDraft[]
    const entryFee = tournament?.entry_fee ?? 0
    return feesRaised(
      pricesPaid(loaded, sectionKeys(loaded, loaded), JSON.parse(s.pricing) as PricingForm, entryFee),
      pricesPaid(sections, sectionKeys(sections, loaded), pricing, entryFee),
    )
  }
  // G1, with standingDirectors on: for someone the creation answer says may
  // not charge a fee, once a typed price is above the price the page loaded.
  // It is drawn under the sections table and under the Registration tab's
  // prices, and while it shows both Save buttons are held, so a one-event
  // director puts the loaded prices back, or asks for a payout account,
  // before saving. The server's refusal of a raise, if one comes all the
  // same, draws it too.
  const raised = FEATURES.standingDirectors && !!creation && !creation.canChargeFees && !!snap && typedAboveLoaded(snap)
  const feeNoticeShows = raised || feeRefused

  // With regionEvents on, a representative's club event shows the LCA admins'
  // wait, read from the event's own columns through approvalState, with the
  // moves the server's answer allows; until it is approved, Publish is not
  // drawn and the reason stands in its place. With it off, or for an event
  // not marked, the page is as before.
  const waitingEvent: WaitingEvent | null = regionEventsOn() && approval && tournament && id
    ? {
        id,
        name: tournament.name,
        needs_lca_approval: tournament.needs_lca_approval ?? 0,
        approval_requested_at: tournament.approval_requested_at ?? null,
        approved_at: tournament.approved_at ?? null,
      }
    : null
  const waitState = waitingEvent ? approvalState(waitingEvent) : 'not_marked'
  const publishHeld = waitState === 'draft' || waitState === 'in_review'
  /** A move went through: the event's four columns as the answer gives them, and once approved it is public, as the move wrote it. */
  function applyApproval(answer: { needs_lca_approval: 0 | 1; approval_requested_at: string | null; approved_at: string | null; approved_by: string | null }) {
    setTournament((now) => (now ? {
      ...now,
      needs_lca_approval: answer.needs_lca_approval,
      approval_requested_at: answer.approval_requested_at,
      approved_at: answer.approved_at,
      approved_by: answer.approved_by,
      ...(answer.approved_at ? { is_visible: 1 } : {}),
    } : now))
    if (answer.approved_at) {
      setIsVisible(true)
      setSnapshot((now) => (now ? { ...now, isVisible: true } : now))
    }
  }
  /**
   * The server refused a move with 409, so the event is not as the page drew
   * it: the manage answer is read again and the wait's part of it applied,
   * the event's four columns and who may move it, leaving every field a
   * person may be typing in as it is. A read that fails changes nothing; the
   * panel's status line already says why nothing changed.
   */
  async function rereadWait() {
    if (!id) return
    try {
      const data = await adminGetTournamentManage(id)
      setApproval(data.approval ?? null)
      applyApproval({
        needs_lca_approval: data.tournament.needs_lca_approval === 1 ? 1 : 0,
        approval_requested_at: data.tournament.approval_requested_at ?? null,
        approved_at: data.tournament.approved_at ?? null,
        approved_by: data.tournament.approved_by ?? null,
      })
    } catch {
      // Nothing more to say: the status line has the server's words.
    }
  }
  // A failed ask's words go with the panel that drew them, so a panel drawn
  // again later says its title and not an old failure.
  if (askFailure && !feeNoticeShows) setAskFailure(null)
  // G2, a standing director's note, goes under the sections table alone, and
  // only on an event they created: it tells them the fees are paid out to
  // them after the event, which is not so on an event an LCA admin or a club
  // rep created and named them on. It gives way to G1, which a refused save
  // can draw for them all the same (a grant lost since the page opened), so
  // the two never show together.
  const standingFeeNote = FEATURES.standingDirectors && creation?.grant === 'standing_director' &&
    !!tournament && !!authMember && tournament.created_by === authMember.id && !feeNoticeShows

  function resetFormsFromSnapshot() {
    const s = snapshot
    if (!s) return
    setName(s.name)
    setDate(s.date)
    setEndDate(s.endDate)
    setLocation(s.location)
    setVenue(s.venue)
    setDescription(s.description)
    setMaxPlayers(s.maxPlayers)
    setIsRated(s.isRated)
    setPairingSystem(s.pairingSystem)
    setAccelerated(s.accelerated)
    setKeepApart(s.keepApart)
    setStateChampionship(s.stateChampionship)
    setTimeControl(s.timeControl)
    setCustomTimeControl(
      s.timeControl && !TIME_CONTROL_PRESETS.includes(s.timeControl) ? s.timeControl : '',
    )
    setSections(JSON.parse(s.sections) as ApiSectionDraft[])
    setCustomDetails(JSON.parse(s.customDetails) as ApiCustomDetail[])
    setIsVisible(s.isVisible)
    setRegistrationStatus(s.registrationStatus)
    setRegistrationClosesAt(s.registrationClosesAt)
    setPricing(JSON.parse(s.pricing))
    setRounds(s.rounds)
    setRoundSchedule(JSON.parse(s.roundSchedule) as ApiRoundScheduleItem[])
    setFeeRefused(false)
  }

  /**
   * G1's Keep it at $0: every price the comparison reads goes back to what
   * the page loaded, each section's entry fee and the whole of the
   * Registration tab's prices, both dates included, so an event the
   * president priced goes back to its price and a free one to $0; a section
   * added on the page goes back to $0, as it reads in the comparison. The
   * rest of each form is kept as it was typed. For a press from the keyboard
   * (a click whose detail is 0) the focus, on the button that goes with the
   * panel, moves to the box whose price was put back: on the Registration tab
   * the early-entry discount's when its amount or its end changes, and the
   * late fee's otherwise; on the Details tab the fee box of the first section
   * whose fee changes, or the first section's, and with no live section the
   * Add button beside the custom section's name. A tap or a mouse press moves
   * no focus, since a price box given the focus opens the number keyboard on
   * a tablet. The press clears a failed ask's words from the status line.
   */
  function keepLoadedPrices(fromKeyboard = true) {
    const s = snapshot
    if (!s) return
    const loaded = JSON.parse(s.sections) as ApiSectionDraft[]
    const was = JSON.parse(s.pricing) as PricingForm
    const keys = sectionKeys(sections, loaded)
    const kept = sections.map((sec, i) => ({ ...sec, entryFee: loaded.find((l) => l.id === keys[i])?.entryFee ?? 0 }))
    setSections(kept)
    setPricing(was)
    setFeeRefused(false)
    setAskFailure(null)
    if (!fromKeyboard) return
    if (activeTab === 'registration') {
      const earlyChanged = pricing.earlyDiscount !== was.earlyDiscount || pricing.earlyDeadline !== was.earlyDeadline
      focusAfterKeep.current = earlyChanged ? earlyBox.current : lateBox.current
    } else {
      const firstChanged = sections.find((sec, i) => sec.entryFee !== kept[i].entryFee) ?? sections[0]
      focusAfterKeep.current = (firstChanged && feeBoxes.current.get(firstChanged.name)) || addSectionButton.current
    }
  }

  /**
   * G1's ask: one payout request about this event. A failed one is drawn as
   * the page's other failed actions are, in the red strip, and the status
   * line says the same words until the next press; the promise rejects, so
   * the panel puts the focus back on the ask.
   */
  async function askForPayoutAccount() {
    if (!id) return
    setAskFailure(null)
    try {
      await requestPayoutAccount(id)
      setPayoutAsked(true)
    } catch (err) {
      const words = err instanceof Error ? err.message : 'Could not send the request'
      setError(words)
      setAskFailure(words)
      throw err
    }
  }

  function selectTab(next: TabId) {
    if (next === activeTab) return
    const anyDirty = detailsDirty || registrationDirty || scheduleDirty
    if (anyDirty) {
      if (!window.confirm('You have unsaved changes. Discard them and switch tabs?')) return
      resetFormsFromSnapshot()
    }
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev)
      p.set('tab', next)
      return p
    }, { replace: true })
  }

  // ── Save handlers (dirty-diff: only changed keys go on the wire) ──

  async function handleSaveDetails() {
    const s = snapshot
    if (!id || !s) return
    if (!name.trim() || !date || !location.trim()) {
      setError('Name, start date, and location are required.')
      return
    }
    if (endBeforeStart(date, endDate)) {
      setError(END_BEFORE_START_MESSAGE)
      return
    }
    if (!maxPlayersOk(maxPlayers)) {
      setError(MAX_PLAYERS_MESSAGE)
      return
    }
    const body: Parameters<typeof adminUpdateTournament>[1] = {}
    if (name !== s.name) body.name = name.trim()
    if (date !== s.date) body.date = date
    if (endDate !== s.endDate) body.endDate = endDate || null
    if (location !== s.location) body.location = location.trim()
    if (venue !== s.venue) body.venue = venue.trim() || null
    if (description !== s.description) body.description = description.trim() || null
    if (maxPlayers !== s.maxPlayers) body.maxPlayers = maxPlayers ? Number(maxPlayers) : null
    if (isRated !== s.isRated) body.isRated = isRated
    if (pairingSystem !== s.pairingSystem) body.pairingSystem = pairingSystem
    if (accelerated !== s.accelerated) body.accelerated = accelerated
    if (keepApart !== s.keepApart) body.keepApart = keepApart
    if (stateChampionship !== s.stateChampionship) body.isStateChampionship = stateChampionship
    if (timeControl !== s.timeControl) body.timeControl = timeControl || null
    if (JSON.stringify(sections) !== s.sections) body.sections = sections
    if (JSON.stringify(customDetails) !== s.customDetails) body.customDetails = customDetails
    if (Object.keys(body).length === 0) return

    setSaving(true)
    setSavedPart(null)
    setError(null)
    setFeeRefused(false)
    try {
      await adminUpdateTournament(id, body)
      await loadManage()
      setSavedPart('details')
    } catch (err) {
      if (refusedForFees(err)) setFeeRefused(true)
      else setError(err instanceof Error ? err.message : 'Failed to save details')
    } finally {
      setSaving(false)
    }
  }

  async function handleSaveRegistrationSettings() {
    const s = snapshot
    if (!id || !s) return
    const body: Parameters<typeof adminUpdateTournament>[1] = {}
    if (isVisible !== s.isVisible) body.isVisible = isVisible
    if (registrationClosesAt !== s.registrationClosesAt) {
      body.registrationClosesAt = registrationClosesAt || null
    }
    if (JSON.stringify(pricing) !== s.pricing) {
      const was = JSON.parse(s.pricing) as typeof pricing
      if (pricing.earlyDeadline !== was.earlyDeadline) body.earlyDeadline = pricing.earlyDeadline || null
      if (pricing.earlyDiscount !== was.earlyDiscount) body.earlyDiscount = amountOf(pricing.earlyDiscount)
      if (pricing.lateAfter !== was.lateAfter) body.lateAfter = pricing.lateAfter || null
      if (pricing.lateFee !== was.lateFee) body.lateFee = amountOf(pricing.lateFee)
    }
    // Sent only when changed: the server refuses the field from anyone but an
    // LCA admin or the organizing club's rep, which an assigned director
    // saving other settings must never trip over.
    if (requiresMembership !== s.requiresMembership) body.requiresLcaMembership = requiresMembership
    const statusChanged = registrationStatus !== s.registrationStatus
    if (Object.keys(body).length === 0 && !statusChanged) return

    setSaving(true)
    setSavedPart(null)
    setError(null)
    setFeeRefused(false)
    try {
      if (Object.keys(body).length > 0) {
        await adminUpdateTournament(id, body)
      }
      if (statusChanged) {
        // registration_status lives on its own endpoint: never fold it into the main PATCH
        await updateTournamentRegistration(id, {
          registration_status: registrationStatus as 'draft' | 'open' | 'closed',
        })
      }
      await loadManage()
      setSavedPart('registration')
    } catch (err) {
      if (refusedForFees(err)) setFeeRefused(true)
      else setError(err instanceof Error ? err.message : 'Failed to save registration settings')
    } finally {
      setSaving(false)
    }
  }

  async function handleSaveSchedule() {
    const s = snapshot
    if (!id || !s) return
    const body: Parameters<typeof adminUpdateTournament>[1] = {}
    if (rounds !== s.rounds) {
      if (!roundsOk(Number(rounds))) {
        setError(ROUNDS_MESSAGE)
        return
      }
      body.rounds = Number(rounds)
    }
    if (JSON.stringify(roundSchedule) !== s.roundSchedule) body.roundSchedule = roundSchedule
    if (Object.keys(body).length === 0) return

    setSaving(true)
    setSavedPart(null)
    setError(null)
    try {
      await adminUpdateTournament(id, body)
      await loadManage()
      setSavedPart('rounds')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save schedule')
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteTournament() {
    if (!id || !tournament) return
    if (deleteConfirmName.trim() !== tournament.name) return
    if (!window.confirm(
      `Permanently delete "${tournament.name}"? All registrations, pairings, and results will be removed. This cannot be undone.`,
    )) return
    setDeletingTournament(true)
    setError(null)
    try {
      await adminDeleteTournament(id)
      navigate('/admin/tournaments')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete tournament')
      setDeletingTournament(false)
    }
  }

  // ── Everything below is moved, not rewritten ──

  function autoFillSchedule() {
    if (!roundSchedule[0]?.date || !roundSchedule[0]?.time) return
    const baseDate = new Date(`${roundSchedule[0].date}T${roundSchedule[0].time}`)
    if (isNaN(baseDate.getTime())) return
    setRoundSchedule((prev) =>
      prev.map((r, i) => {
        if (i === 0) return r
        const d = new Date(baseDate.getTime() + i * autoFillGap * 60 * 1000)
        // Local date parts: toISOString() is UTC and would move evening
        // rounds to the next day.
        const pad = (n: number) => String(n).padStart(2, '0')
        const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
        const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`
        return { ...r, date, time }
      }),
    )
  }

  function addSectionPreset(presetName: string) {
    if (sections.some((s) => s.name === presetName)) return
    setSections((prev) => [...prev, { name: presetName, entryFee: 0 }])
  }

  function addCustomSection() {
    const sectionName = customPreset.trim()
    if (!sectionName || sections.some((s) => s.name === sectionName)) return
    setSections((prev) => [...prev, { name: sectionName, entryFee: 0 }])
    setCustomPreset('')
  }

  function removeSection(sectionName: string) {
    setSections((prev) => prev.filter((s) => s.name !== sectionName))
  }

  function updateSectionFee(sectionName: string, fee: string) {
    setSections((prev) =>
      prev.map((s) => s.name === sectionName ? { ...s, entryFee: Number(fee) } : s),
    )
  }

  function updateSectionPrize(sectionName: string, prizeFund: string) {
    setSections((prev) =>
      prev.map((s) => s.name === sectionName ? { ...s, prizeFund } : s),
    )
  }

  async function handleSetStatus(status: 'active' | 'completed') {
    if (!id) return
    if (status === 'completed') {
      // A section with players that has not reached the last round: finishing now is allowed (an event cut short),
      // but never by a stray tap, so the question names what is still unplayed.
      const short = sections
        .filter((sec) => roster.some((p) => !p.withdrawn_at && p.section === sec.name))
        .map((sec) => ({ name: sec.name, paired: nextRoundFor(sec.name) - 1 }))
        .filter((sec) => sec.paired < (tournament?.rounds ?? 0))
      const question = short.length > 0
        ? `Not every round has been played: ${short.map((sec) => `${sec.name} has ${sec.paired} of ${tournament?.rounds} rounds paired`).join(', ')}. Finish this event anyway? The public page will show these as final standings.`
        : 'Finish this event? The public page will show final standings.'
      if (!window.confirm(question)) return
    }
    setSavingStatus(true)
    setError(null)
    try {
      await adminUpdateTournament(id, { status })
      await refreshLive()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the event')
    } finally {
      setSavingStatus(false)
    }
  }

  /** Pairs the next round: of the sections named, else of the Section box's choice. A finished section is left alone. */
  async function handleGeneratePairings(only?: string[]) {
    if (!id || !tournament) return
    const all = !only && generateForm.section === ALL_SECTIONS
    // Every section with players in it that has rounds left, each at its own next round.
    const targets = (only ?? (all ? sections.map((s) => s.name) : [generateForm.section]))
      .filter((name) => !all || roster.some((p) => !p.withdrawn_at && p.section === name))
      .filter((name) => nextRoundFor(name) <= tournament.rounds)
    setNotesBesideResults(!!only)
    if (targets.length === 0) { setError('No section has players to pair.'); return }
    await pairSections(targets, false)
  }

  /** A round past the event's last, for a playoff: asked about, and only for the section named. */
  async function handleExtraRound(section: string) {
    if (!tournament || !window.confirm(
      `${tournament.name} has ${tournament.rounds} rounds. Pair an extra round (for a playoff) in ${section}?`,
    )) return
    setNotesBesideResults(false)
    await pairSections([section], true)
  }

  async function pairSections(targets: string[], allowExtraRound: boolean) {
    if (!id) return
    setGenerating(true)
    setError(null)
    setPairingNotes([])
    const notes: string[] = []
    let paired = 0
    for (const name of targets) {
      const round = nextRoundFor(name)
      try {
        const result = await adminGeneratePairings(id, { round, section: name, onlyCheckedIn, allowExtraRound })
        paired += 1
        for (const w of result.warnings ?? []) notes.push(targets.length > 1 ? `${name}: ${w}` : w)
      } catch (err) {
        // One section not ready (results missing, say) mustn't stop the rest.
        notes.push(`${name}: ${err instanceof Error ? err.message : 'could not be paired'}`)
      }
    }
    if (targets.length > 1) notes.unshift(`Paired ${paired} of ${targets.length} sections.`)
    setPairingNotes(notes)
    await refreshLive()
    setGenerating(false)
  }

  async function handleDeleteLastRound() {
    if (!id || !deleteSection) return
    const sectionRounds = games.filter((g) => g.section === deleteSection).map((g) => g.round)
    if (sectionRounds.length === 0) return
    const lastRound = Math.max(...sectionRounds)
    if (!window.confirm(
      `Delete all round ${lastRound} pairings and results in ${deleteSection}? This cannot be undone.`,
    )) return
    setDeletingRound(true)
    setError(null)
    try {
      await adminDeleteRoundPairings(id, lastRound, deleteSection)
      await refreshLive()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete round')
    } finally {
      setDeletingRound(false)
    }
  }

  /**
   * Saves one board, asking first if it would replace an entered result.
   * Returns false if the director backed out.
   */
  async function savePairing(
    round: number,
    section: string,
    pairing: { board: number; whiteMemberId: string | null; blackMemberId: string | null; bye?: 'half' | 'zero' },
  ): Promise<boolean> {
    if (!id) return false
    const send = (confirmReplace: boolean) => adminCreatePairings(id, { round, section, pairings: [pairing], confirmReplace })
    let result
    try {
      result = await send(false)
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        if (!window.confirm(`${err.message}`)) return false
        result = await send(true)
      } else {
        throw err
      }
    }
    setPairingNotes(result.warnings ?? [])
    await refreshLive()
    return true
  }

  async function handleSwapColors(game: ApiTournamentGame) {
    if (!game.black_member_id) return
    setError(null)
    try {
      await savePairing(game.round, game.section, {
        board: game.board,
        whiteMemberId: game.black_member_id,
        blackMemberId: game.white_member_id,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not swap colors')
    }
  }

  async function handleBye(section: string, round: number, memberId: string, bye: 'half' | 'zero', board = freeBoard(section, round)) {
    setError(null)
    try {
      await savePairing(round, section, { board, whiteMemberId: memberId, blackMemberId: null, bye })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not give the bye')
    }
  }

  async function handleAddPairing(event: FormEvent) {
    event.preventDefault()
    if (!id) return
    setSavingPairings(true)
    setError(null)
    try {
      const result = await savePairing(Number(pairingRound), pairingForm.section, {
        board: Number(pairingBoard),
        whiteMemberId: pairingForm.whiteMemberId || null,
        blackMemberId: pairingForm.blackMemberId || null,
      })
      if (!result) return
      setPairingForm((p) => ({
        ...p, whiteMemberId: '', blackMemberId: '', board: null,
      }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add pairing')
    } finally {
      setSavingPairings(false)
    }
  }

  async function handleResultChange(gameId: string, result: string) {
    if (!id) return
    const game = games.find((g) => g.id === gameId)
    const before = game?.result
    const key = `result:${gameId}`
    forget(key)
    // Show it straight away; put it back if the save fails.
    setGames((prev) => prev.map((g) => (g.id === gameId ? { ...g, result } : g)))
    setSavedGameId(null)
    try {
      await adminUpdateGameResult(id, gameId, result)
      setSavedGameId(gameId)
      await refreshLive()
    } catch (err) {
      setGames((prev) => prev.map((g) => (g.id === gameId ? { ...g, result: before ?? g.result } : g)))
      if (err instanceof TypeError && game) {
        remember(key, `No connection. The result for board ${game.board} in ${game.section}, round ${game.round}, was not saved.`,
          () => { void handleResultChange(gameId, result) })
      } else {
        setError(err instanceof Error ? err.message : 'Failed to update result')
      }
    }
  }

  async function handleRosterUpdate(
    player: ApiManageRosterPlayer,
    patch: {
      section?: string
      paymentStatus?: 'paid' | 'pending' | 'refunded'
      byeRounds?: number[]
      withdrawn?: boolean
      checkedIn?: boolean
    },
  ) {
    if (patch.withdrawn === true && player.waitlisted_at && !window.confirm(
      `Remove ${player.full_name} from the waitlist?`,
    )) return
    if (patch.withdrawn === true && !player.waitlisted_at && !window.confirm(
      `Withdraw ${player.full_name}? They won't be paired in later rounds. Results already played stand, and you can reinstate them.`,
    )) return
    if (patch.section && patch.section !== player.section && !window.confirm(
      `Move ${player.full_name} from ${player.section} to ${patch.section}?`,
    )) return
    await saveRoster(player, patch)
  }

  /** The save itself, after any question has been answered, so a Retry asks nothing twice. */
  async function saveRoster(player: ApiManageRosterPlayer, patch: Parameters<typeof handleRosterUpdate>[1]) {
    const key = `player:${player.registration_id}:${Object.keys(patch).join()}`
    forget(key)
    setRosterSaving(player.registration_id)
    setError(null)
    try {
      const result = await updateRegistration(player.registration_id, patch)
      if (result.feeNote) setError(result.feeNote) // surfaced as a warning, not a failure
      await refreshLive()
    } catch (err) {
      if (err instanceof TypeError) {
        const words = patch.checkedIn === undefined ? `The change for ${player.full_name} was not saved.`
          : patch.checkedIn ? `${player.full_name} was not checked in.` : `The check-in for ${player.full_name} was not undone.`
        remember(key, `No connection. ${words}`, () => { void saveRoster(player, patch) })
      } else {
        setError(err instanceof Error ? err.message : 'Failed to update registration')
      }
    } finally {
      setRosterSaving(null)
    }
  }

  async function handleWalkInLookup() {
    if (!walkIn.uscfId.trim()) return
    setWalkInLookingUp(true)
    setWalkInLookupNote('')
    try {
      const r = await lookupUscfRating(walkIn.uscfId.trim())
      if (r.upstreamUnavailable) setWalkInLookupNote('US Chess could not be reached. Type the name and rating yourself.')
      else if (!r.name && r.rating == null) setWalkInLookupNote('US Chess has no player with that ID. Check the number.')
      setWalkIn((p) => {
        const next = applyWalkInLookup(p, r, walkInFilled.current)
        walkInFilled.current = next.filled
        return next.form
      })
    } catch (err) {
      setWalkInLookupNote(`${err instanceof Error ? err.message : 'The look up did not go through'}. Type the name and rating yourself if you need to.`)
    } finally {
      setWalkInLookingUp(false)
    }
  }

  async function handleAddWalkIn(event: FormEvent) {
    event.preventDefault()
    if (!id || !walkIn.fullName.trim() || !walkIn.section) return
    setWalkInSaving(true)
    setError(null)
    setWalkInAdded('')
    try {
      await adminAddWalkIn(id, {
        fullName: walkIn.fullName.trim(),
        uscfId: walkIn.uscfId.trim() || null,
        uscfRating: walkIn.uscfRating ? Number(walkIn.uscfRating) : null,
        section: walkIn.section,
        markPaid: walkInMarkPaid,
        ...(FEATURES.walkInCheckIn ? { checkIn: walkInCheckIn } : {}),
      })
      setWalkIn({ fullName: '', uscfId: '', uscfRating: '', section: walkIn.section })
      walkInFilled.current = null
      setWalkInLookupNote('')
      setWalkInAdded(`Added ${walkIn.fullName.trim()} to ${walkIn.section}.`)
      // The roster alone is read again. A full reload blanked the page, sent the director back to its top
      // with a line of walk-ins waiting, and threw away anything typed in the settings above.
      await refreshLive()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add walk-in')
    } finally {
      setWalkInSaving(false)
    }
  }

  async function handleSendAnnouncement() {
    if (!id || !announce.subject.trim() || !announce.body.trim()) return
    const activeCount = roster.filter(
      (p) => !p.withdrawn_at && !p.member_id.startsWith('guest-'),
    ).length
    if (!window.confirm(`Send this email to ${activeCount} active entrants?`)) return
    setAnnounceSending(true)
    setAnnounceResult(null)
    setError(null)
    try {
      const result = await adminAnnounce(id, {
        subject: announce.subject.trim(),
        body: announce.body.trim(),
      })
      setAnnounceResult(result.words)
      if (result.failed === 0) setAnnounce({ subject: '', body: '' })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send announcement')
    } finally {
      setAnnounceSending(false)
    }
  }

  async function handleLoadReport() {
    if (!id) return
    setReportLoading(true)
    setError(null)
    try {
      const data = await adminGetRatingReport(id)
      setReport(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load rating report')
    } finally {
      setReportLoading(false)
    }
  }

  function handleDownloadCsv() {
    if (!report) return
    const csv = buildReportCsv(report)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${report.tournament.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-rating-report.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return {
    id, navigate, searchParams, setSearchParams, tournament, setTournament, roster, setRoster, games,
    setGames, standings, setStandings, prizes, setPrizes, standingsView, setStandingsView, loading,
    setLoading, error, setError, saving, setSaving, generating, setGenerating, savingPairings,
    setSavingPairings, myRole, setMyRole, authRole, authMember, directedTournamentIds, backHref,
    backToRegion, noEmailTab, visibleTabs, name, setName, date, setDate, endDate, setEndDate,
    location, setLocation, venue, setVenue, description, setDescription, maxPlayers, setMaxPlayers,
    isRated, setIsRated, pairingSystem, setPairingSystem, accelerated, setAccelerated,
    stateChampionship, setStateChampionship, keepApart, setKeepApart, timeControl, setTimeControl,
    customTimeControl, setCustomTimeControl, sections, setSections, customPreset, setCustomPreset,
    customDetails, setCustomDetails, isVisible, setIsVisible, registrationStatus,
    setRegistrationStatus, registrationClosesAt, setRegistrationClosesAt, pricing, setPricing,
    requiresMembership, setRequiresMembership, waitlist, setWaitlist, offering, setOffering, rounds,
    setRounds, roundSchedule, setRoundSchedule, autoFillGap, setAutoFillGap, snapshot, setSnapshot,
    appliedDefaultTab, generateForm, setGenerateForm, pairingNotes, setPairingNotes, savingStatus,
    setSavingStatus, savedGameId, setSavedGameId, viewOnly, nextRoundFor, pairingForm, pairingRound,
    pairingBoard, chooseOnlyCheckedIn, notesBesideResults, failed, forget, handleExtraRound, handleBye,
    setPairingForm, rosterSaving, setRosterSaving, onlyCheckedIn, setOnlyCheckedIn,
    onlyCheckedInTouched, walkIn, setWalkIn, walkInSaving, setWalkInSaving, walkInLookingUp,
    setWalkInLookingUp, walkInMarkPaid, setWalkInMarkPaid, walkInCheckIn, setWalkInCheckIn, deleteSection, setDeleteSection,
    deletingRound, setDeletingRound, announce, setAnnounce, announceSending, setAnnounceSending,
    announceResult, setAnnounceResult, lastAnnouncement, setLastAnnouncement, report, setReport,
    reportLoading, setReportLoading, deleteConfirmName, setDeleteConfirmName, deletingTournament,
    setDeletingTournament, entryCount, setEntryCount, creation, setCreation, approval, setApproval,
    payoutAsked, setPayoutAsked, feeRefused, setFeeRefused, askFailure, setAskFailure, applyManage,
    splitRoster, handleOfferSpot, refreshLive, loadManage, feeBoxes, earlyBox, lateBox,
    addSectionButton, focusAfterKeep, lastRounds, setLastRounds, tabParam, activeTab, snap,
    savedPart, detailsDirty, showMembershipSwitch, creatorMayDelete, registrationDirty, scheduleDirty,
    dirtyByTab, typedAboveLoaded, raised, feeNoticeShows, waitingEvent, waitState, publishHeld,
    applyApproval, rereadWait, standingFeeNote, resetFormsFromSnapshot, keepLoadedPrices,
    askForPayoutAccount, selectTab, handleSaveDetails, handleSaveRegistrationSettings,
    handleSaveSchedule, handleDeleteTournament, autoFillSchedule, addSectionPreset, addCustomSection,
    removeSection, updateSectionFee, updateSectionPrize, handleSetStatus, handleGeneratePairings,
    handleDeleteLastRound, savePairing, handleSwapColors, handleAddPairing, handleResultChange,
    walkInLookupNote, setWalkInLookupNote, walkInAdded,
    handleRosterUpdate, handleWalkInLookup, handleAddWalkIn, handleSendAnnouncement,
    handleLoadReport, handleDownloadCsv,
  }
}

/** What the manage page and its Details, Registration and Rounds tabs read from useManageEditor. */
export type ManageEditorState = ReturnType<typeof useManageEditor>

function ManageEditor() {
  // The Directors window on this page, for a regional representative, who has no tournament list to open it from.
  const { role: viewerRole, member: viewer, managedClubs } = useAuth()
  const [directorsOpen, setDirectorsOpen] = useState(false)
  const m = useManageEditor()
  const {
    id, tournament, roster, games, standings, prizes, standingsView, setStandingsView, loading,
    error, backHref, backToRegion, visibleTabs, isRated, sections, isVisible, registrationStatus,
    rounds, savingStatus, viewOnly, deleteSection, announce, setAnnounce, announceSending,
    announceResult, lastAnnouncement, report, reportLoading, approval, askFailure, activeTab,
    dirtyByTab, feeNoticeShows, waitingEvent, waitState, applyApproval, rereadWait, selectTab, failed,
    handleSetStatus, handleSendAnnouncement, handleLoadReport, handleDownloadCsv, nextRoundFor,
  } = m

  // A save's button sits at the foot of a long tab, and the line that says
  // why a save did not happen is drawn at the top: when it appears or its
  // words change, and it is out of view, it is brought into view, so a press
  // of Save is never followed by nothing the person can see.
  const errorLine = useRef<HTMLParagraphElement | null>(null)
  useEffect(() => {
    const line = errorLine.current
    if (!error || !line) return
    const box = line.getBoundingClientRect()
    if (box.top < 0 || box.bottom > window.innerHeight) line.scrollIntoView({ block: 'center' })
  }, [error])

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
        <p className="text-muted-foreground">Loading tournament...</p>
      </div>
    )
  }

  if (!tournament) {
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 text-center">
        <p className="text-destructive">{error ?? 'Tournament not found'}</p>
        <Button asChild className="mt-4" variant="outline">
          <Link to={backHref}>Back to tournaments</Link>
        </Button>
      </div>
    )
  }

  // A regional representative names directors on a club event in their region that they drafted (the server's
  // canAssignDirectors decides again).
  const namesDirectors = regionEventsOn() && viewerRole !== 'lca_admin' && !!viewer && tournament.created_by === viewer.id &&
    !!tournament.club_id && (managedClubs ?? []).some((c) => c.id === tournament.club_id)

  const activeRoster = roster.filter((p) => !p.withdrawn_at)
  // Finished or cancelled, the event has one status, and nothing about registering or coming up.
  const over = tournament.status === 'completed' || isCancelled(tournament.cancelled_at)
  const checkedInCount = roster.filter((p) => p.checked_in_at && !p.withdrawn_at).length
  const roundsCount = Number(rounds) || tournament.rounds
  // The round every section with players has reached: a section that lags is not counted past.
  const playing = sections.filter((s) => activeRoster.some((p) => p.section === s.name))
  const roundsPaired = games.length === 0 ? 0 : playing.length > 0
    ? Math.min(...playing.map((s) => nextRoundFor(s.name) - 1))
    : Math.max(...games.map((g) => g.round))
  const sectionsInGames = [...new Set(games.map((g) => g.section))]
  const deleteSectionRounds = games
    .filter((g) => g.section === deleteSection)
    .map((g) => g.round)
  const deleteLastRound = deleteSectionRounds.length > 0
    ? Math.max(...deleteSectionRounds)
    : null

  return (
    // Every control on the page is at least 44 pixels each way (a tick box keeps its own size).
    <div className="[&_button]:min-h-11 [&_select]:min-h-11 [&_textarea]:min-h-11 [&_input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=hidden])]:min-h-11 [&_button]:min-w-11">
      {directorsOpen && <DirectorsModal tournament={tournament} onClose={() => setDirectorsOpen(false)} />}
      {/* Hero */}
      <section className="border-b-4 border-lca-gold bg-brand-navy text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
          <Link to={backToRegion ? '/workspace/region' : backHref} className="inline-flex min-h-11 items-center gap-1.5 text-sm text-white/70 hover:text-lca-gold">
            <ArrowLeft className="size-4" />{backToRegion ? 'My region' : 'All Tournaments'}
          </Link>
          {namesDirectors && (
            <Button type="button" variant="outline" className="ml-4" onClick={() => setDirectorsOpen(true)}>
              <Users className="mr-1.5 size-4" aria-hidden="true" /> Directors
            </Button>
          )}
          <div className="mt-4 flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <Trophy className="size-8 text-lca-gold" />
              <div>
                <h1 className="text-3xl font-bold">{tournament.name}</h1>
                <div className="mt-1 flex items-center gap-2 flex-wrap">
                  {!over && <span className="text-white/80 text-sm">{tournament.status}</span>}
                  <span className={cn(
                    'rounded-full px-2 py-0.5 text-xs font-medium',
                    isVisible ? 'bg-green-500/20 text-green-300' : 'bg-white/10 text-white/50',
                  )}>
                    {isVisible
                      ? <><Eye className="inline size-3 mr-1" />Visible</>
                      : <><EyeOff className="inline size-3 mr-1" />Hidden</>}
                  </span>
                  {!over && <span className={cn(
                    'rounded-full px-2 py-0.5 text-xs font-medium',
                    registrationStatus === 'open'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : registrationStatus === 'closed'
                      ? 'bg-red-500/20 text-red-300'
                      : 'bg-white/10 text-white/50',
                  )}>
                    Reg: {registrationStatus}
                  </span>}
                  {over && !isCancelled(tournament.cancelled_at) && (
                    <span className="rounded-full bg-ok-100 px-2 py-0.5 text-xs font-medium text-ok-900">Finished</span>
                  )}
                  {isCancelled(tournament.cancelled_at) && (
                    <span className="rounded-full bg-bad-100 px-2 py-0.5 text-xs font-medium text-bad-700">Cancelled</span>
                  )}
                </div>
              </div>
            </div>
            {/* Stat strip */}
            <div className="flex gap-6 text-sm">
              <div>
                <p className="text-2xl font-bold text-lca-gold">{activeRoster.length}</p>
                <p className="text-white/60">registered</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-lca-gold">{checkedInCount}</p>
                <p className="text-white/60">checked in</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-lca-gold">{roundsPaired}<span className="text-base font-normal text-white/60">/{roundsCount}</span></p>
                <p className="text-white/60">rounds paired</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Tab bar */}
      {/* It sticks under the site's own header, which is sticky too and writes its height to --header-h. At top-0 the tabs slid behind that header and were gone as soon as the page was scrolled. */}
      <div className="border-b bg-surface sticky top-[var(--header-h,0px)] z-10">
        <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 sm:px-6">
          {visibleTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => selectTab(t.id)}
              aria-current={activeTab === t.id ? 'true' : undefined}
              className={cn(
                // shrink-0: the page gives every button a least width, which would otherwise let a tab be
                // squeezed narrower than its words on a phone, so the names ran together; the bar scrolls instead.
                'relative shrink-0 whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium transition-colors',
                activeTab === t.id
                  ? 'border-lca-gold text-ink font-semibold'
                  : 'border-transparent text-muted-foreground hover:text-ink',
              )}
            >
              {t.label}
              {dirtyByTab[t.id] && (
                <span
                  className="ml-1.5 inline-block size-1.5 rounded-full bg-lca-gold align-middle"
                  title="Unsaved changes"
                />
              )}
            </button>
          ))}
        </div>
        {/* A failed action's words, kept on screen with the tabs: the director is often far down a long roster or a round's boards when something is refused, and words drawn at the top of the page were never seen. A failed payout ask is already said by the fee notice's own status line, so it is not said twice. */}
        {failed.map((f) => (
          <div key={f.key} role="alert" className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 sm:px-6 pb-2">
            <p className="min-w-0 flex-1 basis-48 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {f.words}
            </p>
            <button type="button" onClick={f.retry} className="shrink-0 rounded-lg border px-3 text-sm font-semibold text-ink hover:border-ink/40">
              Retry
            </button>
            <button type="button" onClick={() => m.forget(f.key)} className="shrink-0 rounded-lg border px-3 text-sm font-medium text-ink hover:border-ink/40">
              Dismiss
            </button>
          </div>
        ))}
        {error && (
          <div role={askFailure ? undefined : 'alert'} className="mx-auto flex max-w-6xl items-start gap-2 px-4 sm:px-6 pb-2">
            <p ref={errorLine} className="min-w-0 flex-1 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
            <button type="button" onClick={() => m.setError(null)} className="shrink-0 rounded-lg border px-3 text-sm font-medium text-ink hover:border-ink/40">
              Dismiss
            </button>
          </div>
        )}
      </div>

      <section className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6 py-12">
        {/* With standingDirectors on, the line a screen reader hears as G1 shows, under the sections table or under the prices, and after a failed ask the red strip's words. It is visually hidden, and drawn first so that no other child's spacing changes. */}
        {FEATURES.standingDirectors && <FeeNoticeStatus shows={feeNoticeShows} failure={askFailure} />}
        {waitingEvent && approval && waitState !== 'not_marked' && (
          <ApprovalWait event={waitingEvent} maySubmit={approval.maySubmit} mayDecide={approval.mayDecide} onMoved={applyApproval} onStale={() => { void rereadWait() }} help />
        )}

        <ViewOnlyNote viewOnly={viewOnly}>View only: you can see everything about this event and email its entrants from the Email tab. Changes are made by the organizers.</ViewOnlyNote>

        {/* ══════════ DETAILS ══════════ */}
        {activeTab === 'details' && (
          <ManageDetailsTab m={m} tournament={tournament} />
        )}

        {/* ══════════ REGISTRATION ══════════ */}
        {activeTab === 'registration' && (
          <ManageRegistrationTab m={m} tournament={tournament} activeRoster={activeRoster} checkedInCount={checkedInCount} roundsCount={roundsCount} />
        )}

        {/* ══════════ ROUNDS ══════════ */}
        {activeTab === 'rounds' && (
          <ManageRoundsTab m={m} tournament={tournament} sectionsInGames={sectionsInGames} deleteLastRound={deleteLastRound} />
        )}

        {/* ══════════ STANDINGS ══════════ */}
        {activeTab === 'standings' && (
          <ManageStandingsTab
            tournament={tournament}
            tournamentId={id}
            viewOnly={viewOnly}
            sections={sections}
            games={games}
            standings={standings}
            prizes={prizes}
            standingsView={standingsView}
            onStandingsView={setStandingsView}
            savingStatus={savingStatus}
            onSetStatus={handleSetStatus}
            isRated={isRated}
            report={report}
            reportLoading={reportLoading}
            onLoadReport={handleLoadReport}
            onDownloadCsv={handleDownloadCsv}
          />
        )}

        {/* ══════════ EMAIL ══════════ */}
        {activeTab === 'email' && (
          <ManageEmailTab
            roster={roster}
            announce={announce}
            onAnnounce={setAnnounce}
            announceResult={announceResult}
            lastAnnouncement={lastAnnouncement}
            announceSending={announceSending}
            onSend={handleSendAnnouncement}
          />
        )}

        {/* In a box of its own: the link the button draws is inline, so the section's gap would not reach it. */}
        <div>
          <Button asChild variant="outline" className="min-h-11">
            <Link to={`/tournaments/${id}`}>View public tournament page</Link>
          </Button>
        </div>
      </section>
    </div>
  )
}