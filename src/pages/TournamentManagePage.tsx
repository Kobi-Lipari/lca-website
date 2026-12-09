// src/pages/TournamentManagePage.tsx
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle, ArrowLeft, Download, Eye, EyeOff, FileText, Mail, Plus,
  Sparkles, Trash2, Trophy, UserPlus,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
import { canAccessAdmin, canUseMailing, isViewOnlyAdmin, toolsHomeFor, WORKSPACE_ROLES } from '@/areas/admin/roles'
import { ViewOnlyFieldset, ViewOnlyNote } from '@/lib/viewOnly'
import { useViewOnly } from '@/hooks/useViewOnly'
import { StandingsTable } from '@/areas/live/components/StandingsTable'
import { ResultsEntry } from '@/areas/live/components/ResultsEntry'
import { SectionRulesEditor } from '@/areas/events/components/SectionRulesEditor'
import { gradeRangeText, parseGradeRange } from '@/lib/sectionRules'
import { PrizesEditor } from '@/areas/events/components/PrizesEditor'
import { UsChessUploadPanel } from '@/areas/events/components/UsChessUploadPanel'
import { Crosstable } from '@/areas/live/components/Crosstable'
import { PrizeWinners } from '@/areas/events/components/PrizeWinners'
import { FeeNotice, FeeNoticeStatus } from '@/areas/admin/components/FeeNotice'
import { FEES_NEED_PAYOUT_ACCOUNT, feesRaised } from '@domain/events/creation'
import { tierFees } from '@domain/events/sections'
import { approvalState, WAITING_FOR_APPROVAL } from '@domain/events/approval'
import { ApprovalWait, type WaitingEvent } from '@/areas/clubs/components/ApprovalWait'
import { AnnounceAskPanel } from '@/areas/clubs/components/AnnounceAskPanel'
import { clubPagesOn, regionEventsOn } from '@/areas/clubs/switches'

const goldButtonClass = 'bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90'

const SECTION_PRESETS = [
  'Open', 'U2200', 'U2000', 'U1800', 'U1600',
  'U1400', 'U1200', 'U1000', 'K-12', 'K-8', 'K-5', 'Blitz', 'Quick',
]

const TIME_CONTROL_PRESETS = [
  'G/60+5', 'G/90+30', 'G/120+30', 'G/30+5', 'G/15+2', 'G/5+2', 'G/3+2',
]

const ROUND_GAP_OPTIONS = [
  { label: '1.5 hours', minutes: 90 },
  { label: '2 hours', minutes: 120 },
  { label: '2.5 hours', minutes: 150 },
  { label: '3 hours', minutes: 180 },
  { label: '3.5 hours', minutes: 210 },
  { label: '4 hours', minutes: 240 },
]

/** A date or time box takes the focus into its parts, and a keyboard's focus there does not match focus-visible on the box, so the site's ring does not show; this draws an outline while the box holds the focus at all. */
const DATE_RING = 'focus-within:ring-3 focus-within:ring-focus'

const VALID_TABS = ['details', 'registration', 'rounds', 'standings', 'email'] as const
type TabId = (typeof VALID_TABS)[number]

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'details', label: 'Details' },
  { id: 'registration', label: 'Registration' },
  { id: 'rounds', label: 'Rounds' },
  { id: 'standings', label: 'Standings' },
  { id: 'email', label: 'Email' },
]

/** Snapshot of the last-saved server state; every form field is compared
 *  against this to (a) mark tabs dirty and (b) build the minimal PATCH body. */
interface FormSnapshot {
  name: string
  date: string
  endDate: string
  location: string
  venue: string
  description: string
  maxPlayers: string
  isRated: boolean
  pairingSystem: 'uscf' | 'fide'
  accelerated: boolean
  keepApart: 'family' | 'family_club' | 'none'
  stateChampionship: boolean
  timeControl: string
  sections: string // JSON
  customDetails: string // JSON
  isVisible: boolean
  registrationStatus: string
  registrationClosesAt: string
  pricing: string // JSON
  requiresMembership: boolean
  rounds: string
  roundSchedule: string // JSON
}

function normalizeSchedule(
  raw: ApiRoundScheduleItem[],
  n: number,
): ApiRoundScheduleItem[] {
  const count = Number.isFinite(n) && n >= 1 ? n : 1
  const next: ApiRoundScheduleItem[] = []
  for (let i = 1; i <= count; i++) {
    const existing = raw.find((r) => r.round === i)
    next.push(existing ?? { round: i, date: '', time: '' })
  }
  return next
}

/** "in 8th grade or below" from a confirmed range like "0-8". */
function gradeNote(range: string): string {
  const r = parseGradeRange(range)
  return r ? gradeRangeText(r.min, r.max) : ''
}

/** The Registration tab's prices as its boxes hold them, text. */
interface PricingForm {
  earlyDeadline: string
  earlyDiscount: string
  lateAfter: string
  lateFee: string
}

/** A dollar box as the save sends it: blank is $0, and anything below $0 is $0. */
const amountOf = (v: string) => (v.trim() === '' ? 0 : Math.max(0, Number(v) || 0))

/**
 * Each section's key in the fee comparison: its id, or for a section added on
 * the page, the id of a loaded section of the same name that no other section
 * holds, as the server's save matches a section sent without one
 * (savedSectionFees in functions/utils/events/sectionsRepo.ts), and otherwise
 * its name, as a new section.
 */
function sectionKeys(edited: readonly ApiSectionDraft[], loaded: readonly ApiSectionDraft[]): string[] {
  const held = new Set(edited.flatMap((s) => (s.id ? [s.id] : [])))
  return edited.map((s) => {
    if (s.id) return s.id
    const same = loaded.find((l) => !!l.id && l.name === s.name && !held.has(l.id))
    if (!same?.id) return `new:${s.name}`
    held.add(same.id)
    return same.id
  })
}

/**
 * What an entrant pays at each tier of each section, the lists feesRaised
 * compares (domain/events/creation.ts). The manage answer gives a section its
 * worked-out prices only, never an own early or late price, so each section
 * is read with its entry fee as its regular price and no own tier, and the
 * event's discount and late fee come from the Registration tab's boxes as the
 * save sends them. That is exact while no section has an own tier price,
 * which none has until the setup checklist's Fees step sets one.
 */
function pricesPaid(sections: readonly ApiSectionDraft[], keys: readonly string[], pricing: PricingForm, entryFee: number) {
  const event = {
    entry_fee: entryFee,
    early_deadline: pricing.earlyDeadline || null,
    early_discount: amountOf(pricing.earlyDiscount),
    late_after: pricing.lateAfter || null,
    late_fee: amountOf(pricing.lateFee),
  }
  return sections.map((s, i) => ({ key: keys[i], fees: tierFees({ feeRegular: s.entryFee, feeEarly: null, feeLate: null }, event) }))
}

/**
 * The server's refusal of a raised fee, with standingDirectors on: the page
 * draws it as G1's panel, never in the red strip. With the switch off every
 * error is drawn as today.
 */
function refusedForFees(err: unknown): boolean {
  return FEATURES.standingDirectors && err instanceof Error && err.message === FEES_NEED_PAYOUT_ACCOUNT
}

const ALL_SECTIONS = '__all__'

function buildReportCsv(report: ApiRatingReport): string {
  const rounds = report.tournament.rounds
  const header = ['Section', 'Pairing#', 'Name', 'USCF ID', 'Pre-Rating', 'Total']
  for (let r = 1; r <= rounds; r++) {
    header.push(`Rd${r}`, `Rd${r} Opp`, `Rd${r} Color`)
  }
  const esc = (v: string | number | null) => {
    const s = v == null ? '' : String(v)
    return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s
  }
  const lines = [header.join(',')]
  for (const section of report.sections) {
    for (const p of section.players) {
      const row = [
        esc(section.name), p.pairingNum, esc(p.name), esc(p.uscfId),
        p.preRating ?? '', p.score,
      ]
      for (let r = 1; r <= rounds; r++) {
        const entry = p.rounds.find((x) => x.round === r)
        row.push(entry?.code ?? 'U', entry?.opponentPairingNum ?? '', entry?.color ?? '')
      }
      lines.push(row.join(','))
    }
  }
  return lines.join('\n')
}

export function TournamentManagePage() {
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
  const { role: authRole, member: authMember, directedTournamentIds } = useAuth()
  // Someone directing an event with an ordinary member account works from the workspace.
  const backHref = authRole === 'member' ? '/workspace?tab=events' : toolsHomeFor(authRole, 'tournaments')
  // With regionEvents on, a person no tools page lets in (a regional
  // representative who is a plain member and directs no event, whom the
  // workspace would turn away) goes back to My region instead.
  const backToRegion = regionEventsOn() && !canAccessAdmin(authRole) && !WORKSPACE_ROLES.includes(authRole) && directedTournamentIds.length === 0
  // LCA Officers see events like an observer but without the mailing tools.
  const noEmailTab = isViewOnlyAdmin(authRole) && !canUseMailing(authRole)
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
  const viewOnly = useViewOnly() && !(FEATURES.standingDirectors && !!id && directedTournamentIds.includes(id))
  /** The round the engine will pair next in a section: one past the last paired. */
  const nextRoundFor = (section: string) =>
    games.filter((g) => g.section === section).reduce((max, g) => Math.max(max, g.round), 0) + 1
  const [pairingForm, setPairingForm] = useState({
    round: '1', section: 'Open', whiteMemberId: '', blackMemberId: '', board: '1',
  })

  // Roster editing
  const [rosterSaving, setRosterSaving] = useState<string | null>(null)

  // Check-in filter for pairing generation (defaults on when any check-ins exist,
  // until the TD touches it)
  const [onlyCheckedIn, setOnlyCheckedIn] = useState(false)
  const onlyCheckedInTouched = useRef(false)

  // Walk-in form
  const [walkIn, setWalkIn] = useState({ fullName: '', uscfId: '', uscfRating: '', section: '' })
  const [walkInSaving, setWalkInSaving] = useState(false)
  const [walkInLookingUp, setWalkInLookingUp] = useState(false)
  const [walkInMarkPaid, setWalkInMarkPaid] = useState(true)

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
    setWalkIn((p) => ({ ...p, section: p.section || defaultSection }))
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
      setError(err instanceof Error ? err.message : 'Failed to refresh')
    }
  }

  async function loadManage() {
    if (!id) return
    setLoading(true)
    setError(null)
    try {
      applyManage(await adminGetTournamentManage(id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tournament')
    } finally {
      setLoading(false)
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
    setError(null)
    setFeeRefused(false)
    try {
      await adminUpdateTournament(id, body)
      await loadManage()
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
    if (rounds !== s.rounds) body.rounds = Number(rounds)
    if (JSON.stringify(roundSchedule) !== s.roundSchedule) body.roundSchedule = roundSchedule
    if (Object.keys(body).length === 0) return

    setSaving(true)
    setError(null)
    try {
      await adminUpdateTournament(id, body)
      await loadManage()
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
    if (status === 'completed' && !window.confirm('Finish this event? The public page will show final standings.')) return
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

  async function handleGeneratePairings() {
    if (!id || !tournament) return
    const all = generateForm.section === ALL_SECTIONS
    // Every section with players in it, each at its own next round.
    const targets = (all ? sections.map((s) => s.name) : [generateForm.section])
      .filter((name) => !all || roster.some((p) => !p.withdrawn_at && p.section === name))
    if (targets.length === 0) { setError('No section has players to pair.'); return }
    const extra = targets.filter((name) => nextRoundFor(name) > tournament.rounds)
    let allowExtraRound = false
    if (extra.length > 0) {
      if (!window.confirm(
        `${tournament.name} has ${tournament.rounds} rounds. Pair an extra round (for a playoff) in ${extra.join(', ')}?`,
      )) return
      allowExtraRound = true
    }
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
    pairing: { board: number; whiteMemberId: string | null; blackMemberId: string | null },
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

  async function handleAddPairing(event: FormEvent) {
    event.preventDefault()
    if (!id) return
    setSavingPairings(true)
    setError(null)
    try {
      const result = await savePairing(Number(pairingForm.round), pairingForm.section, {
        board: Number(pairingForm.board),
        whiteMemberId: pairingForm.whiteMemberId || null,
        blackMemberId: pairingForm.blackMemberId || null,
      })
      if (!result) return
      setPairingForm((p) => ({
        ...p, whiteMemberId: '', blackMemberId: '',
        board: String(Number(p.board) + 1),
      }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add pairing')
    } finally {
      setSavingPairings(false)
    }
  }

  async function handleResultChange(gameId: string, result: string) {
    if (!id) return
    const before = games.find((g) => g.id === gameId)?.result
    // Show it straight away; put it back if the save fails.
    setGames((prev) => prev.map((g) => (g.id === gameId ? { ...g, result } : g)))
    setSavedGameId(null)
    try {
      await adminUpdateGameResult(id, gameId, result)
      setSavedGameId(gameId)
      await refreshLive()
    } catch (err) {
      setGames((prev) => prev.map((g) => (g.id === gameId ? { ...g, result: before ?? g.result } : g)))
      setError(err instanceof Error ? err.message : 'Failed to update result')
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
    setRosterSaving(player.registration_id)
    setError(null)
    try {
      const result = await updateRegistration(player.registration_id, patch)
      if (result.feeNote) setError(result.feeNote) // surfaced as a warning, not a failure
      await refreshLive()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update registration')
    } finally {
      setRosterSaving(null)
    }
  }

  async function handleWalkInLookup() {
    if (!walkIn.uscfId.trim()) return
    setWalkInLookingUp(true)
    try {
      const r = await lookupUscfRating(walkIn.uscfId.trim())
      setWalkIn((p) => ({
        ...p,
        uscfRating: r.rating != null ? String(r.rating) : p.uscfRating,
        fullName: p.fullName || (r.name ?? ''),
      }))
    } catch { /* lookup is best-effort */ } finally {
      setWalkInLookingUp(false)
    }
  }

  async function handleAddWalkIn(event: FormEvent) {
    event.preventDefault()
    if (!id || !walkIn.fullName.trim() || !walkIn.section) return
    setWalkInSaving(true)
    setError(null)
    try {
      await adminAddWalkIn(id, {
        fullName: walkIn.fullName.trim(),
        uscfId: walkIn.uscfId.trim() || null,
        uscfRating: walkIn.uscfRating ? Number(walkIn.uscfRating) : null,
        section: walkIn.section,
        markPaid: walkInMarkPaid,
      })
      setWalkIn({ fullName: '', uscfId: '', uscfRating: '', section: walkIn.section })
      await loadManage()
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

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-12">
        <p className="text-muted-foreground">Loading tournament...</p>
      </div>
    )
  }

  if (!tournament) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-12 text-center">
        <p className="text-destructive">{error ?? 'Tournament not found'}</p>
        <Button asChild className="mt-4" variant="outline">
          <Link to={backHref}>Back to tournaments</Link>
        </Button>
      </div>
    )
  }

  const activeRoster = roster.filter((p) => !p.withdrawn_at)
  const checkedInCount = roster.filter((p) => p.checked_in_at && !p.withdrawn_at).length
  const roundsCount = Number(rounds) || tournament.rounds
  const roundsPaired = games.length > 0 ? Math.max(...games.map((g) => g.round)) : 0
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
      {/* Hero */}
      <section className="border-b-4 border-lca-gold bg-brand-navy text-white">
        <div className="mx-auto max-w-6xl px-6 py-12">
          <Link to={backToRegion ? '/workspace/region' : backHref} className="inline-flex min-h-11 items-center gap-1.5 text-sm text-white/70 hover:text-lca-gold">
            <ArrowLeft className="size-4" />{backToRegion ? 'My region' : 'All Tournaments'}
          </Link>
          <div className="mt-4 flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <Trophy className="size-8 text-lca-gold" />
              <div>
                <h1 className="text-3xl font-bold">{tournament.name}</h1>
                <div className="mt-1 flex items-center gap-2 flex-wrap">
                  <span className="text-white/80 text-sm">{tournament.status}</span>
                  <span className={cn(
                    'rounded-full px-2 py-0.5 text-xs font-medium',
                    isVisible ? 'bg-green-500/20 text-green-300' : 'bg-white/10 text-white/50',
                  )}>
                    {isVisible
                      ? <><Eye className="inline size-3 mr-1" />Visible</>
                      : <><EyeOff className="inline size-3 mr-1" />Hidden</>}
                  </span>
                  <span className={cn(
                    'rounded-full px-2 py-0.5 text-xs font-medium',
                    registrationStatus === 'open'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : registrationStatus === 'closed'
                      ? 'bg-red-500/20 text-red-300'
                      : 'bg-white/10 text-white/50',
                  )}>
                    Reg: {registrationStatus}
                  </span>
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
      <div className="border-b bg-surface sticky top-0 z-10">
        <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-6">
          {visibleTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => selectTab(t.id)}
              aria-current={activeTab === t.id ? 'true' : undefined}
              className={cn(
                'relative whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium transition-colors',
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
      </div>

      <section className="mx-auto max-w-6xl space-y-8 px-6 py-12">
        {/* With standingDirectors on, the line a screen reader hears as G1 shows, under the sections table or under the prices, and after a failed ask the red strip's words. It is visually hidden, and drawn first so that no other child's spacing changes. */}
        {FEATURES.standingDirectors && <FeeNoticeStatus shows={feeNoticeShows} failure={askFailure} />}
        {error && (
          <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}

        {waitingEvent && approval && waitState !== 'not_marked' && (
          <ApprovalWait event={waitingEvent} maySubmit={approval.maySubmit} mayDecide={approval.mayDecide} onMoved={applyApproval} onStale={() => { void rereadWait() }} help />
        )}

        <ViewOnlyNote viewOnly={viewOnly}>View only: you can see everything about this event and email its entrants from the Email tab. Changes are made by the organizers.</ViewOnlyNote>

        {/* ══════════ DETAILS ══════════ */}
        {activeTab === 'details' && (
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
                  <p className="text-xs text-muted-foreground">Leave blank for one-day events.</p>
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
                        isRated ? 'border-brand-navy bg-brand-navy text-white' : 'border-border text-muted-foreground')}
                    >US Chess Rated</button>
                    <button type="button"
                      onClick={() => setIsRated(false)}
                      className={cn('flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                        !isRated ? 'border-brand-navy bg-brand-navy text-white' : 'border-border text-muted-foreground')}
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
                          ? 'border-brand-navy bg-brand-navy text-white'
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
                          ? 'border-brand-navy bg-brand-navy text-white cursor-default'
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
                {detailsDirty && !saving && (
                  <Button type="button" variant="outline" onClick={resetFormsFromSnapshot}>
                    Discard changes
                  </Button>
                )}
              </div>
            </div>

            {/* With mailAsk on, "Ask LCA to announce this" (change G of the mail work), under the event's details, where the approval panel above has already said whether LCA approved it. The server decides who sees it; an observer sees its state line only. It is read again when the approval moves, since that decides whether LCA may be asked. */}
            {id && <AnnounceAskPanel key={waitState} eventId={id} eventName={tournament.name} viewOnly={viewOnly} />}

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
        )}

        {/* ══════════ REGISTRATION ══════════ */}
        {activeTab === 'registration' && (
          <ViewOnlyFieldset viewOnly={viewOnly}>
          <div className="space-y-8">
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
                      className={cn('flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                        isVisible ? 'border-brand-navy bg-brand-navy text-white' : 'border-border text-muted-foreground hover:border-ink/40')}
                    >Visible to public</button>
                    <button type="button"
                      onClick={() => setIsVisible(false)}
                      className={cn('flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                        !isVisible ? 'border-brand-navy bg-brand-navy text-white' : 'border-border text-muted-foreground hover:border-ink/40')}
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
              <Button
                type="button"
                className={goldButtonClass}
                disabled={saving || !registrationDirty || feeNoticeShows}
                onClick={handleSaveRegistrationSettings}
              >
                {saving ? 'Saving…' : 'Save registration settings'}
              </Button>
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
                Withdrawing removes a player from future pairings. Played games stand. Refunds are
                handled manually in the Stripe dashboard. Nothing is refunded automatically.
              </p>
              {roster.length === 0 ? (
                <p className="mt-4 text-sm text-muted-foreground">No players registered yet.</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[840px] text-left text-sm">
                    <thead>
                      <tr className="border-b bg-muted/50">
                        <th className="px-3 py-2 font-semibold">Check-in</th>
                        <th className="px-3 py-2 font-semibold">Name</th>
                        <th className="px-3 py-2 font-semibold">USCF ID</th>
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
                                className={cn(
                                  'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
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
                                    : 'bg-lca-gold/20 text-ink',
                                )}
                                value={player.payment_status}
                                disabled={busy || withdrawn}
                                onChange={(e) =>
                                  handleRosterUpdate(player, {
                                    paymentStatus: e.target.value as 'paid' | 'pending' | 'refunded',
                                  })
                                }
                              >
                                <option value="pending">pending</option>
                                <option value="paid">paid</option>
                                <option value="refunded">refunded</option>
                              </select>
                            </td>
                            <td className="px-3 py-2">
                              <div className="flex flex-wrap gap-1">
                                {Array.from({ length: roundsCount }, (_, i) => i + 1).map((round) => {
                                  const isSel = (player.bye_rounds ?? []).includes(round)
                                  return (
                                    <button
                                      key={round}
                                      type="button"
                                      disabled={busy || withdrawn}
                                      title={`Round ${round} bye`}
                                      onClick={() => {
                                        const current = player.bye_rounds ?? []
                                        const next = isSel
                                          ? current.filter((r) => r !== round)
                                          : [...current, round].sort((a, b) => a - b)
                                        handleRosterUpdate(player, { byeRounds: next })
                                      }}
                                      className={cn(
                                        'size-6 rounded-full border text-[11px] font-medium transition-colors',
                                        isSel
                                          ? 'border-brand-navy bg-brand-navy text-white'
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
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={busy}
                                onClick={() => handleRosterUpdate(player, { withdrawn: !withdrawn })}
                              >
                                {withdrawn ? 'Reinstate' : 'Withdraw'}
                              </Button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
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
                        <Button type="button" size="sm" className={goldButtonClass}
                          disabled={offering === p.registration_id}
                          onClick={() => handleOfferSpot(p)}>
                          {offering === p.registration_id ? 'Offering…' : 'Offer spot'}
                        </Button>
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
            <div className="rounded-xl border bg-card p-6 shadow-sm">
              <div className="flex items-center gap-2">
                <UserPlus className="size-5 text-gold-ink" />
                <h2 className="text-lg font-bold text-ink">Add walk-in player</h2>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Registers a player without a site account. Collect payment at the door.
              </p>
              <form onSubmit={handleAddWalkIn} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="space-y-2 lg:col-span-1">
                  <Label htmlFor="wi-uscf">USCF ID {isRated ? '' : '(optional)'}</Label>
                  <div className="flex gap-1.5">
                    <Input id="wi-uscf" value={walkIn.uscfId}
                      onChange={(e) => setWalkIn((p) => ({ ...p, uscfId: e.target.value }))}
                      required={isRated} />
                    <Button type="button" variant="outline" size="sm" className="shrink-0"
                      onClick={handleWalkInLookup}
                      disabled={walkInLookingUp || !walkIn.uscfId.trim()}>
                      {walkInLookingUp ? '…' : 'Look up'}
                    </Button>
                  </div>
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
                <div className="space-y-2">
                  <Label>Payment</Label>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setWalkInMarkPaid(true)}
                      className={cn('flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                        walkInMarkPaid ? 'border-brand-navy bg-brand-navy text-white' : 'border-border text-muted-foreground')}>
                      Paid (cash/check)
                    </button>
                    <button type="button" onClick={() => setWalkInMarkPaid(false)}
                      className={cn('flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                        !walkInMarkPaid ? 'border-brand-navy bg-brand-navy text-white' : 'border-border text-muted-foreground')}>
                      Pending
                    </button>
                  </div>
                </div>
                <div className="sm:col-span-2 lg:col-span-5">
                  <Button type="submit" className={goldButtonClass} disabled={walkInSaving}>
                    {walkInSaving ? 'Adding…' : 'Add walk-in'}
                  </Button>
                </div>
              </form>
            </div>
          </div>
          </ViewOnlyFieldset>
        )}

        {/* ══════════ ROUNDS ══════════ */}
        {activeTab === 'rounds' && (
          <ViewOnlyFieldset viewOnly={viewOnly}>
          <div className="space-y-8">
            {/* Rounds count + schedule */}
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

              <Button
                type="button"
                className={goldButtonClass}
                disabled={saving || !scheduleDirty}
                onClick={handleSaveSchedule}
              >
                {saving ? 'Saving…' : 'Save schedule'}
              </Button>
            </div>

            {/* Generate pairings */}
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
                  {generateForm.section === ALL_SECTIONS && new Set(sections.map((s) => nextRoundFor(s.name))).size > 1 ? (
                    <p className="rounded-md border bg-muted/30 px-3 py-2 text-xs text-ink">
                      {sections.map((s) => `${s.name}: Rd ${nextRoundFor(s.name)}`).join(' · ')}
                    </p>
                  ) : (
                    <p className="rounded-md border bg-muted/30 px-3 py-2 text-sm font-medium text-ink">
                      Round {nextRoundFor(generateForm.section === ALL_SECTIONS ? sections[0]?.name ?? '' : generateForm.section)}
                      <span className="font-normal text-muted-foreground"> of {tournament?.rounds}</span>
                    </p>
                  )}
                </div>
                <div className="flex items-end">
                  <Button
                    type="button"
                    className={cn('w-full', goldButtonClass)}
                    disabled={generating}
                    onClick={handleGeneratePairings}
                  >
                    {generating
                      ? 'Pairing…'
                      : generateForm.section === ALL_SECTIONS
                        ? (new Set(sections.map((s) => nextRoundFor(s.name))).size === 1
                          ? `Pair round ${nextRoundFor(sections[0]?.name ?? '')}, all sections`
                          : 'Pair next round, all sections')
                        : `Pair round ${nextRoundFor(generateForm.section)}`}
                  </Button>
                </div>
                <label className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground sm:col-span-3">
                  <input
                    type="checkbox"
                    checked={onlyCheckedIn}
                    onChange={(e) => {
                      onlyCheckedInTouched.current = true
                      setOnlyCheckedIn(e.target.checked)
                    }}
                  />
                  Only pair checked-in players
                  {onlyCheckedIn && (
                    <span className="text-xs">
                      ({roster.filter((p) => p.checked_in_at && !p.withdrawn_at && (generateForm.section === ALL_SECTIONS || p.section === generateForm.section)).length} checked in{generateForm.section === ALL_SECTIONS ? '' : ` in ${generateForm.section}`})
                    </span>
                  )}
                </label>
                {pairingNotes.length > 0 && (
                  <ul className="space-y-1 rounded-lg border border-lca-gold/40 bg-lca-gold/10 px-3 py-2 text-sm text-ink sm:col-span-3">
                    {pairingNotes.map((note) => <li key={note}>{note}</li>)}
                  </ul>
                )}
              </div>
            </div>

            {/* Manual pairing */}
            <details className="rounded-xl border bg-card p-6 shadow-sm">
              <summary className="min-h-11 cursor-pointer py-2 text-lg font-bold text-ink">
                Manual pairing override
              </summary>
              <form onSubmit={handleAddPairing} className="mt-4">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="space-y-2">
                    <Label>Round</Label>
                    <Input type="number" min={1} aria-label="Round" value={pairingForm.round}
                      onChange={(e) => setPairingForm((p) => ({ ...p, round: e.target.value }))} required />
                  </div>
                  <div className="space-y-2">
                    <Label>Section</Label>
                    <select aria-label="Section" className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      value={pairingForm.section}
                      onChange={(e) => setPairingForm((p) => ({ ...p, section: e.target.value }))}>
                      {sections.map((s) => (
                        <option key={s.name} value={s.name}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label>Board</Label>
                    <Input type="number" min={1} aria-label="Board" value={pairingForm.board}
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

            {/* Pairings & results */}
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
                tournamentId={id}
                savedGameId={savedGameId}
              />
            </div>
          </div>
          </ViewOnlyFieldset>
        )}

        {/* ══════════ STANDINGS ══════════ */}
        {activeTab === 'standings' && (
          <>
            {tournament && !viewOnly && (() => {
              const pendingCount = games.filter((g) => g.result === 'pending').length
              const roundsDone = sections.every((sec) =>
                games.some((g) => g.section === sec.name && g.round >= tournament.rounds))
              const finished = tournament.status === 'completed'
              return (
                <div className={cn('flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4',
                  finished ? 'border-ok-200 bg-ok-50' : 'bg-card')}>
                  <div className="text-sm">
                    <p className="font-semibold text-ink">
                      {finished ? 'This event is finished' : roundsDone && pendingCount === 0 ? 'All rounds are in' : 'Event in progress'}
                    </p>
                    <p className="text-muted-foreground">
                      {finished
                        ? 'The public page shows final standings. Reopen it if a result needs correcting.'
                        : pendingCount > 0
                          ? `${pendingCount} result${pendingCount === 1 ? '' : 's'} still to enter.`
                          : 'Finish the event to show final standings and close it out.'}
                    </p>
                  </div>
                  <Button type="button" variant={finished ? 'outline' : 'default'} size="sm"
                    className={finished ? '' : goldButtonClass}
                    disabled={savingStatus || (!finished && pendingCount > 0)}
                    onClick={() => handleSetStatus(finished ? 'active' : 'completed')}>
                    {finished ? 'Reopen event' : 'Finish event'}
                  </Button>
                </div>
              )
            })()}
            <div className="rounded-xl border bg-card p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-ink">Standings</h2>
                {standings.length > 0 && (
                  <div className="inline-flex rounded-lg border p-0.5 text-sm" role="tablist" aria-label="Standings view">
                    {(['standings', 'crosstable'] as const).map((v) => (
                      <button key={v} type="button" role="tab" aria-selected={standingsView === v} onClick={() => setStandingsView(v)}
                        className={standingsView === v ? 'rounded-md bg-brand-navy px-3 py-1 font-medium text-white' : 'rounded-md px-3 py-1 text-muted-foreground hover:text-ink'}>
                        {v === 'standings' ? 'Standings' : 'Crosstable'}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {standings.length === 0 ? (
                <p className="mt-4 text-sm text-muted-foreground">Standings appear once results are recorded.</p>
              ) : (
                <div className="mt-4">
                  {sections.map((sec) => (
                    <div key={sec.name}>
                      <PrizeWinners
                        prizes={prizes}
                        standings={standings}
                        sectionName={sec.name}
                        note={tournament?.status === 'completed'
                          ? 'Shown on the public page.'
                          : 'Provisional: updates as results come in, and goes on the public page when you finish the event.'}
                      />
                      {standingsView === 'standings'
                        ? <StandingsTable standings={standings} sectionName={sec.name} showHeading={sections.length > 1} />
                        : <Crosstable standings={standings} pairings={games} sectionName={sec.name} rounds={tournament?.rounds ?? 0} showHeading={sections.length > 1} />}
                    </div>
                  ))}
                  {sections.every((s) => !s.prizes) && (
                    <p className="text-xs text-muted-foreground">
                      Set prizes on the Details tab (Sections, Prizes column) and the winners are worked out here, with ties split the US Chess way.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* US Chess rating report */}
            {isRated && (
              <div className="rounded-xl border bg-card p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <FileText className="size-5 text-gold-ink" />
                    <h2 className="text-lg font-bold text-ink">US Chess rating report</h2>
                  </div>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={reportLoading} onClick={handleLoadReport}>
                      {reportLoading ? 'Loading…' : report ? 'Refresh report' : 'View report'}
                    </Button>
                    {report && (
                      <Button type="button" variant="outline" size="sm" onClick={handleDownloadCsv}>
                        <Download className="mr-1 size-3.5" />Download CSV
                      </Button>
                    )}
                  </div>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Submit at uschess.org → your affiliate dashboard → Tournament Rating Reports → New Event.
                  Upload the three files made below, or choose Start Blank and key in each section from the
                  table. Only affiliate-authorized certified TDs can submit.
                </p>

                {report && (
                  <div className="mt-4 space-y-6">
                    {id && <UsChessUploadPanel key={JSON.stringify(report.upload?.settings ?? null)} tournamentId={id} report={report} canEdit={!viewOnly} />}
                    {report.validationErrors.length > 0 && (
                      <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                        <p className="font-semibold">Fix these before submitting to US Chess:</p>
                        <ul className="mt-1 list-disc pl-5">
                          {report.validationErrors.map((e, i) => <li key={i}>{e}</li>)}
                        </ul>
                      </div>
                    )}
                    {report.sections.map((section) => (
                      <div key={section.name}>
                        <h3 className="mb-2 text-base font-semibold text-ink">{section.name}</h3>
                        <div className="overflow-x-auto rounded-lg border">
                          <table className="w-full text-left text-sm">
                            <thead>
                              <tr className="border-b bg-muted/50">
                                <th className="px-3 py-2">#</th>
                                <th className="px-3 py-2">Name</th>
                                <th className="px-3 py-2">USCF ID</th>
                                <th className="px-3 py-2">Rating</th>
                                <th className="px-3 py-2">Total</th>
                                {Array.from({ length: report.tournament.rounds }, (_, i) => i + 1).map((r) => (
                                  <th key={r} className="px-3 py-2">Rd {r}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {section.players.map((p) => (
                                <tr key={p.pairingNum} className="border-b last:border-0">
                                  <td className="px-3 py-2 font-medium">{p.pairingNum}</td>
                                  <td className="px-3 py-2">{p.name}</td>
                                  <td className={cn('px-3 py-2 font-mono text-xs', !p.uscfId && 'text-destructive font-semibold')}>
                                    {p.uscfId ?? 'MISSING'}
                                  </td>
                                  <td className="px-3 py-2 text-muted-foreground">{p.preRating ?? 'unr.'}</td>
                                  <td className="px-3 py-2 font-semibold">
                                    {p.score % 1 === 0 ? p.score : p.score.toFixed(1)}
                                  </td>
                                  {Array.from({ length: report.tournament.rounds }, (_, i) => i + 1).map((r) => {
                                    const entry = p.rounds.find((x) => x.round === r)
                                    return (
                                      <td key={r} className="px-3 py-2 font-mono text-xs">
                                        {entry
                                          ? `${entry.code}${entry.opponentPairingNum ?? ''}${entry.color ? `/${entry.color}` : ''}`
                                          : 'U'}
                                      </td>
                                    )
                                  })}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* ══════════ EMAIL ══════════ */}
        {activeTab === 'email' && (
          <div className="rounded-xl border bg-card p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <Mail className="size-5 text-gold-ink" />
              <h2 className="text-lg font-bold text-ink">Email all entrants</h2>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Will send to {roster.filter((p) => !p.withdrawn_at && !p.member_id.startsWith('guest-')).length} active
              entrants. Walk-ins and withdrawn players are not emailed.
            </p>
            <div className="mt-4 space-y-3">
              <div className="space-y-2">
                <Label htmlFor="announce-subject">Subject</Label>
                <Input
                  id="announce-subject"
                  value={announce.subject}
                  placeholder="e.g. Round 3 moved to 3:00 PM"
                  onChange={(e) => setAnnounce((p) => ({ ...p, subject: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="announce-body">Message</Label>
                <textarea
                  id="announce-body"
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm min-h-[120px]"
                  value={announce.body}
                  onChange={(e) => setAnnounce((p) => ({ ...p, body: e.target.value }))}
                />
              </div>
              <div role="status" aria-live="polite">
                {announceResult ? (
                  <p className="text-sm font-medium text-ink">{announceResult}</p>
                ) : lastAnnouncement ? (
                  <p className="text-sm text-muted-foreground">{lastAnnouncement}</p>
                ) : null}
              </div>
              <Button
                type="button"
                className={goldButtonClass}
                disabled={announceSending || !announce.subject.trim() || !announce.body.trim()}
                onClick={handleSendAnnouncement}
              >
                {announceSending ? 'Sending…' : 'Send announcement'}
              </Button>
            </div>
          </div>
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