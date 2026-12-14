// src/areas/events/manageForm.ts
// The manage page's form pieces that hold no state: its presets, its tabs, the
// snapshot its fields are compared against, and the reckoning of section fees
// its saves use. They moved here from src/pages/TournamentManagePage.tsx
// unchanged, so the page holds only the editor itself.
import type { ApiRoundScheduleItem, ApiSectionDraft } from '@/lib/api'
import { FEATURES } from '@/lib/features'
import { gradeRangeText, parseGradeRange } from '@/lib/sectionRules'
import { FEES_NEED_PAYOUT_ACCOUNT } from '@domain/events/creation'
import { tierFees } from '@domain/events/sections'

export const SECTION_PRESETS = [
  'Open', 'U2200', 'U2000', 'U1800', 'U1600',
  'U1400', 'U1200', 'U1000', 'K-12', 'K-8', 'K-5', 'Blitz', 'Quick',
]

export const TIME_CONTROL_PRESETS = [
  'G/60+5', 'G/90+30', 'G/120+30', 'G/30+5', 'G/15+2', 'G/5+2', 'G/3+2',
]

export const ROUND_GAP_OPTIONS = [
  { label: '1.5 hours', minutes: 90 },
  { label: '2 hours', minutes: 120 },
  { label: '2.5 hours', minutes: 150 },
  { label: '3 hours', minutes: 180 },
  { label: '3.5 hours', minutes: 210 },
  { label: '4 hours', minutes: 240 },
]

export const VALID_TABS = ['details', 'registration', 'rounds', 'standings', 'email'] as const
export type TabId = (typeof VALID_TABS)[number]

export const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'details', label: 'Details' },
  { id: 'registration', label: 'Registration' },
  { id: 'rounds', label: 'Rounds' },
  { id: 'standings', label: 'Standings' },
  { id: 'email', label: 'Email' },
]

/** Snapshot of the last-saved server state; every form field is compared
 *  against this to (a) mark tabs dirty and (b) build the minimal PATCH body. */
export interface FormSnapshot {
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

export function normalizeSchedule(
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
export function gradeNote(range: string): string {
  const r = parseGradeRange(range)
  return r ? gradeRangeText(r.min, r.max) : ''
}

/** The Registration tab's prices as its boxes hold them, text. */
export interface PricingForm {
  earlyDeadline: string
  earlyDiscount: string
  lateAfter: string
  lateFee: string
}

/** A dollar box as the save sends it: blank is $0, and anything below $0 is $0. */
export const amountOf = (v: string) => (v.trim() === '' ? 0 : Math.max(0, Number(v) || 0))

/**
 * Each section's key in the fee comparison: its id, or for a section added on
 * the page, the id of a loaded section of the same name that no other section
 * holds, as the server's save matches a section sent without one
 * (savedSectionFees in functions/utils/events/sectionsRepo.ts), and otherwise
 * its name, as a new section.
 */
export function sectionKeys(edited: readonly ApiSectionDraft[], loaded: readonly ApiSectionDraft[]): string[] {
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
export function pricesPaid(sections: readonly ApiSectionDraft[], keys: readonly string[], pricing: PricingForm, entryFee: number) {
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
export function refusedForFees(err: unknown): boolean {
  return FEATURES.standingDirectors && err instanceof Error && err.message === FEES_NEED_PAYOUT_ACCOUNT
}

export const ALL_SECTIONS = '__all__'
