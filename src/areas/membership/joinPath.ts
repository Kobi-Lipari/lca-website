// src/areas/membership/joinPath.ts
//
// The guided join and renew path (joinPath in src/lib/features.ts): one
// question per screen, with the membership picked on the button that was
// pressed carried all the way to the payment. This file holds the parts that
// are not drawn: the steps and their order, the answers and where they are
// kept, the checks on each answer, and the tier facts the screens say.
// src/pages/JoinPathPage.tsx draws it.
//
// The payment is the one the Membership page already starts: the same
// checkout call, for the same tier, at the price in domain/membership/tiers.ts.

import { MEMBERSHIP_TIER_PRICES, isMembershipTier, type MembershipTier } from '@domain/membership/tiers'
import { FAMILY_MEMBERSHIP_CHILDREN } from '@domain/households/family'
import { PRICE_FOR } from '@domain/membership/priceFor'
import { keptTier } from '@/components/auth/profileStep'
import type { ApiMember } from './api'

/** The steps of the path, in their order. */
export const JOIN_STEPS = ['tier', 'start', 'about', 'uschess', 'password', 'check', 'email'] as const
export type JoinStep = (typeof JOIN_STEPS)[number]

/** The three numbered questions, as "Step 1 of 3" counts them. */
export const NUMBERED_STEPS = ['about', 'uschess', 'password'] as const satisfies readonly JoinStep[]

export function isJoinStep(value: unknown): value is JoinStep {
  return typeof value === 'string' && (JOIN_STEPS as readonly string[]).includes(value)
}

/** The order the tiers are offered in, Family last, as on the Membership page. */
export const TIER_ORDER: readonly MembershipTier[] = ['adult', 'scholastic', 'senior', 'family']

export interface TierFacts {
  readonly id: MembershipTier
  /** The tier in one word. */
  readonly short: string
  /** Who it is for, in a few words. */
  readonly who: string
  readonly price: number
  /**
   * For the two tiers bound to an age, the sentence the person ticks to say
   * the tier fits them, before the payment. The same words the Membership
   * page asks a signed-in member to tick.
   */
  readonly confirmation?: string
}

export const TIER_FACTS: Readonly<Record<MembershipTier, TierFacts>> = {
  adult: { id: 'adult', short: 'Adult', who: 'For anyone 18 and up', price: MEMBERSHIP_TIER_PRICES.adult },
  scholastic: {
    id: 'scholastic',
    short: 'Scholastic',
    who: 'For students in kindergarten through grade 12',
    price: MEMBERSHIP_TIER_PRICES.scholastic,
    confirmation: PRICE_FOR.scholastic,
  },
  senior: {
    id: 'senior',
    short: 'Senior',
    who: 'For anyone 65 and up',
    price: MEMBERSHIP_TIER_PRICES.senior,
    confirmation: PRICE_FOR.senior,
  },
  family: {
    id: 'family',
    short: 'Family',
    who: `For you and up to ${FAMILY_MEMBERSHIP_CHILDREN} children`,
    price: MEMBERSHIP_TIER_PRICES.family,
  },
}

/** The tier in the address, or null when it names none of the four. */
export function tierFrom(value: string | null | undefined): MembershipTier | null {
  return isMembershipTier(value) ? value : null
}

/**
 * The tier a signed-in member's renewal starts on when the address names
 * none: the one they held last, as the Membership page's choice starts
 * (startingTier in src/pages/MembershipPage.tsx). A child covered by a
 * guardian's family membership starts on Scholastic, since a child cannot
 * hold the family membership; anyone with no membership yet, or a tier the
 * price list does not hold, starts on Adult.
 */
export function renewalTier(member: ApiMember | null): MembershipTier {
  if (!member) return 'adult'
  if (member.guardian_id && member.membership_type === 'family') return 'scholastic'
  const held = member.membership_type
  const hadOne = member.membership_status === 'active' || member.membership_status === 'expired'
  if (hadOne && isMembershipTier(held)) return held
  // Never a member: the membership picked before the email was confirmed, if one was.
  return tierFrom(keptTier(member.email)) ?? 'adult'
}

/** One person US Chess's name search found, as much as the path keeps of them. */
export interface UsChessPick {
  readonly uscfId: string
  readonly fullName: string
  readonly state: string | null
}

/** The answer to "Your US Chess ID": a record picked, or one of the two ways to go on without one. */
export type UsChessAnswer =
  | { readonly kind: 'player'; readonly player: UsChessPick }
  | { readonly kind: 'notMe' }
  | { readonly kind: 'none' }

/**
 * Everything the person has answered so far. The password is not here: it
 * stays in the page's memory only, and is never written anywhere.
 */
export interface JoinAnswers {
  readonly firstName: string
  readonly lastName: string
  readonly email: string
  readonly usChess: UsChessAnswer | null
}

export const EMPTY_ANSWERS: JoinAnswers = { firstName: '', lastName: '', email: '', usChess: null }

/** Where the answers are kept while the tab is open, so Back, Change and a reload keep them. */
export const ANSWERS_KEY = 'lca_join_answers'

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : ''
}

function usChessFrom(value: unknown): UsChessAnswer | null {
  if (!value || typeof value !== 'object') return null
  const v = value as { kind?: unknown; player?: unknown }
  if (v.kind === 'notMe' || v.kind === 'none') return { kind: v.kind }
  if (v.kind === 'player' && v.player && typeof v.player === 'object') {
    const p = v.player as { uscfId?: unknown; fullName?: unknown; state?: unknown }
    const uscfId = text(p.uscfId, 20)
    if (!/^\d{6,10}$/.test(uscfId)) return null
    return { kind: 'player', player: { uscfId, fullName: text(p.fullName, 200), state: typeof p.state === 'string' ? p.state.slice(0, 40) : null } }
  }
  return null
}

/** The answers kept for this tab, or none when nothing usable is kept. */
export function readAnswers(storage: Pick<Storage, 'getItem'> | null): JoinAnswers {
  try {
    const raw = storage?.getItem(ANSWERS_KEY)
    if (!raw) return EMPTY_ANSWERS
    const parsed = JSON.parse(raw) as Record<string, unknown>
    return {
      firstName: text(parsed.firstName, 100),
      lastName: text(parsed.lastName, 100),
      email: text(parsed.email, 254),
      usChess: usChessFrom(parsed.usChess),
    }
  } catch {
    return EMPTY_ANSWERS
  }
}

export function writeAnswers(storage: Pick<Storage, 'setItem'> | null, answers: JoinAnswers): void {
  try {
    storage?.setItem(ANSWERS_KEY, JSON.stringify(answers))
  } catch {
    // A full or blocked store only costs the answers on a reload.
  }
}

export function clearAnswers(storage: Pick<Storage, 'removeItem'> | null): void {
  try {
    storage?.removeItem(ANSWERS_KEY)
  } catch {
    // Nothing kept, nothing to clear.
  }
}

/** The box both sign-up forms require, the line under it, and what is said when it is not ticked. No date of birth is asked. */
export const AGE_BOX = 'I am 13 or older.'
export const AGE_LINE = `Under 13? A parent or guardian creates their own account and adds the child to it. There they can buy the child's Scholastic membership, $${MEMBERSHIP_TIER_PRICES.scholastic} a year.`
export const AGE_PROBLEM = 'Tick the box to say you are 13 or older.'

/** The shortest password the sign-up takes, the same as the Create account form. */
export const PASSWORD_MIN = 6

/** A field's problem, in the words shown under it, keyed by the field's name. */
export type FieldErrors = Readonly<Record<string, string>>

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function checkAbout(a: Pick<JoinAnswers, 'firstName' | 'lastName' | 'email'>): FieldErrors {
  const errors: Record<string, string> = {}
  if (!a.firstName.trim()) errors.firstName = 'Enter your first name.'
  if (!a.lastName.trim()) errors.lastName = 'Enter your last name.'
  if (!a.email.trim()) errors.email = 'Enter your email address.'
  else if (!EMAIL.test(a.email.trim())) errors.email = 'Enter an email address like name@example.com.'
  return errors
}

export function checkUsChess(answer: UsChessAnswer | null): FieldErrors {
  return answer ? {} : { uschess: 'Pick yourself, or one of the two choices under the list.' }
}

export function checkPassword(password: string): FieldErrors {
  if (!password) return { password: 'Make a password.' }
  if (password.length < PASSWORD_MIN) return { password: `Use at least ${PASSWORD_MIN} characters.` }
  return {}
}

/**
 * The first step a signed-out person still has to answer, so a step opened
 * out of order (a bookmark, a reload that lost the password) goes back to it.
 */
export function firstUnanswered(answers: JoinAnswers, hasPassword: boolean): JoinStep | null {
  if (Object.keys(checkAbout(answers)).length > 0) return 'about'
  if (!answers.usChess) return 'uschess'
  if (!hasPassword) return 'password'
  return null
}

/** Where a step sits among the numbered three, from 1, or null for the screens outside the count. */
export function stepNumber(step: JoinStep): number | null {
  const i = (NUMBERED_STEPS as readonly string[]).indexOf(step)
  return i < 0 ? null : i + 1
}

/** The step before this one, for a signed-out join. */
export function previousStep(step: JoinStep): JoinStep | null {
  switch (step) {
    case 'about': return 'start'
    case 'uschess': return 'about'
    case 'password': return 'uschess'
    case 'check': return 'password'
    case 'start': return 'tier'
    default: return null
  }
}

/** The step after this one, for a signed-out join. */
export function nextStep(step: JoinStep): JoinStep | null {
  switch (step) {
    case 'tier': return 'start'
    case 'start': return 'about'
    case 'about': return 'uschess'
    case 'uschess': return 'password'
    case 'password': return 'check'
    default: return null
  }
}

/** The address of one screen of the path, keeping the tier. */
export function pathTo(mode: 'join' | 'renew', step: JoinStep | null, tier: MembershipTier | null, from?: 'check'): string {
  const params = new URLSearchParams()
  if (tier) params.set('tier', tier)
  if (step) params.set('step', step)
  if (from) params.set('from', from)
  const query = params.toString()
  return `/${mode}${query ? `?${query}` : ''}`
}

/** The last four digits of a US Chess ID, as the screens show it. */
export function idEnding(uscfId: string): string {
  return uscfId.slice(-4)
}

/** What US Chess's name search gave: the players found, Louisiana first, or that US Chess could not be reached. */
export interface UsChessSearch {
  readonly state: 'done' | 'down'
  readonly players: readonly UsChessPick[]
}

/** The most players the US Chess question lists. */
export const US_CHESS_MOST = 6

/** US Chess's name search (/api/uscf/search, which needs no sign-in), Louisiana players first. */
export async function searchUsChess(firstName: string, lastName: string, signal?: AbortSignal): Promise<UsChessSearch> {
  const params = new URLSearchParams({ lastName: lastName.trim(), firstName: firstName.trim() })
  const response = await fetch(`/api/uscf/search?${params}`, { signal })
  const data = (await response.json().catch(() => ({}))) as { upstreamUnavailable?: boolean; players?: { uscfId?: unknown; fullName?: unknown; state?: unknown }[] }
  if (!response.ok || data.upstreamUnavailable) return { state: 'down', players: [] }
  const players = (Array.isArray(data.players) ? data.players : [])
    .flatMap((p) => (typeof p.uscfId === 'string' && typeof p.fullName === 'string'
      ? [{ uscfId: p.uscfId, fullName: p.fullName, state: typeof p.state === 'string' ? p.state : null }]
      : []))
    .sort((a, b) => Number(b.state === 'LA') - Number(a.state === 'LA'))
    .slice(0, US_CHESS_MOST)
  return { state: 'done', players }
}
