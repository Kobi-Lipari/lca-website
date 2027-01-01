// src/areas/households/components/FamilyRegistrationPanel.tsx
//
// "Who's playing?" on a tournament page, for parents with children on their
// account: pick any of the children (and yourself, if not already entered),
// choose each one's section and byes, and pay for everyone in one checkout.
// Renders nothing for members without children, so the page is unchanged
// for everyone else.
//
// With familyView on (decision 104): while a parent has switched to a
// child's page, the panel opens with that child chosen, once the children
// have loaded and only if the child is not entered yet; the parent stays
// unticked, and after a free entry the child is not picked again. With one
// player picked the button names them ("Register Child One, pay $20"), so
// the parent reads whose entry it is before paying. While the view is on, a
// list that fails to load says so in words, and "Add it on your profile"
// points at the child's page when that child is the only one missing an ID.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, CheckCircle2, Users } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { createBatchRegistration, getMyChildren, updateChild, updateMe, type ApiChild, type ApiTournamentDetail } from '@/lib/api'
import { cn } from '@/lib/utils'
import { GOLD_BUTTON as GOLD } from '@/lib/brand'
import { effectiveRules, eligibilityProblem, needsGrade } from '@/lib/sectionRules'
import { confirmedRange, GradeConfirm, NO_TICKS, type ChosenEntry, type GradeTicks } from '@/areas/events'
import { priceShownSection } from '@/lib/pricing'
import { ApiError } from '@/lib/http'
import { MEMBERSHIP_NEEDED_CODE } from '@domain/membership/requirement'
import { useNow } from '@/hooks/useNow'
import { FEATURES } from '@/lib/features'
import { familyPagePath, type FamilyViewChild } from '@/areas/households/familyView'
import { ChangeSection, shouldOfferSectionChange, type JoinChoices } from '@/areas/registration'
import type { FinishProfileGate } from '@/components/auth/useFinishProfileFirst'

/** Where someone with no US Chess ID joins and is given one. */
const USCHESS_JOIN_URL = 'https://new.uschess.org/join-us-chess'

/** A whole US Chess ID, as the server takes it. */
export const US_CHESS_ID_TYPED = /^\d{8}$/

/** The box an entry form gives for a missing US Chess ID. `who` is a child's name, null for the person signed in. */
export function UsChessIdBox({ id, who, value, onChange }: { id: string; who: string | null; value: string; onChange: (value: string) => void }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-ink">{who ? `US Chess ID for ${who}` : 'US Chess ID'}</label>
      <input id={id} inputMode="numeric" maxLength={8} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)}
        className="min-h-11 w-full rounded-md border bg-background px-3 py-2 text-base" />
    </div>
  )
}

export function UsChessJoinLine() {
  return (
    <p className="text-sm text-muted-foreground">
      No ID yet? <a href={USCHESS_JOIN_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-medium text-ink underline">Join US Chess</a> to get one.
    </p>
  )
}

interface Player {
  /** undefined = the signed-in member */
  memberId?: string
  name: string
  uscfId: string | null
  rating: number | null
}

interface Choice {
  selected: boolean
  section: string
  byes: number[]
  /** Grade-range boxes ticked (grade sections and grade prizes). */
  ticks: GradeTicks
}

/** What the one list says under its heading (whoIsPlaying). */
export const WHO_IS_PLAYING_HINT = 'Tick everyone who is playing. One payment covers them all.'

export function FamilyRegistrationPanel({ tournament, selfName, selfUscfId, selfRating = null, selfRegistered, finishProfile, viewing = null, oneList = false, carried, onFamily, onOwnId, join }: {
  tournament: ApiTournamentDetail
  selfName: string
  selfUscfId: string | null
  selfRating?: number | null
  selfRegistered: boolean
  /**
   * The checks of "Finish your profile" (useFinishProfileFirst, decision 103): run as the checkout is pressed, and on
   * its failure. The page hands them down, so this panel needs no router of its own.
   */
  finishProfile?: FinishProfileGate
  /** The child a parent has switched to (decision 104), from the page's useFamilyView; null otherwise. */
  viewing?: FamilyViewChild | null
  /**
   * The one "Who is playing?" list (whoIsPlaying): the page draws this panel in place of its own Register form, so it
   * takes the form's place in the card, names itself "Who is playing?", shows the total and keeps every target 44
   * pixels tall.
   */
  oneList?: boolean
  /**
   * What was chosen before signing in (chosenEntry). The form that asked did not say who it was for, so each player
   * ticked starts with the section and byes, and the first one with the grade boxes: a box is a statement about one
   * child, so it is never made for a second.
   */
  carried?: ChosenEntry
  /** Told how many children the account has once they are read (0 when there are none or the read failed). */
  onFamily?: (children: number) => void
  /** Told that the person's own US Chess ID was saved here. */
  onOwnId?: () => Promise<void>
  /**
   * With joinAndEnter on: who needs an LCA membership before entering, and the way to the checkout that adds it, with
   * what is chosen here. Left out, the panel enters everyone itself.
   */
  join?: { selfNeeds: boolean; childNeeds: (child: ApiChild) => boolean; go: (choices: JoinChoices) => void }
}) {
  const [children, setChildren] = useState<ApiChild[] | null>(null)
  const [choices, setChoices] = useState<Record<string, Choice>>({})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [typedIds, setTypedIds] = useState<Record<string, string>>({})
  // A refusal takes the focus to its words, by the button.
  const refusalLine = useRef<HTMLParagraphElement>(null)
  const [refusals, setRefusals] = useState(0)
  useEffect(() => {
    if (refusals) refusalLine.current?.focus()
  }, [refusals])
  const [done, setDone] = useState<{ message: string; paymentUrl: string | null } | null>(null)
  // The time the prices below are shown for. Checkout prices each entry on
  // the server when it is made, so this follows the clock (a timer, plus a
  // fresh read on loading and on every change to who is playing or where)
  // and the total on the button is what checkout will charge.
  const [nowMs, refreshNow] = useNow()
  const [loadFailed, setLoadFailed] = useState(false)
  // Cleared by an entry that went through, so the switched view's child is not picked again while the page reloads.
  const [preselect, setPreselect] = useState(true)
  // The player who took the grade boxes ticked before signing in: the first one ticked.
  const [gradeHolder, setGradeHolder] = useState<string | null>(null)
  const carriedTicks = !!carried && (carried.ticks.section || carried.ticks.prizes.length > 0)
  // Nothing is chosen for a player, but for the only section there is.
  const defaultSection = tournament.sections.length === 1 ? tournament.sections[0].name : ''
  // The page's listener, kept in a ref so a new function on each draw does not read the children again.
  const onFamilyRef = useRef(onFamily)
  useEffect(() => { onFamilyRef.current = onFamily })

  useEffect(() => {
    let cancelled = false
    getMyChildren(tournament.id)
      .then((list) => { if (!cancelled) { setChildren(list); setLoadFailed(false); refreshNow(); onFamilyRef.current?.(list.length) } })
      .catch(() => { if (!cancelled) { setChildren([]); setLoadFailed(true); onFamilyRef.current?.(0) } })
    return () => { cancelled = true }
  }, [tournament.id, refreshNow])

  if (FEATURES.familyView && viewing && loadFailed) {
    return (
      <div className="mt-6 border-t pt-5">
        <p role="alert" className="text-sm text-destructive">The players on your account could not be loaded. Reload the page to try again.</p>
      </div>
    )
  }
  if (!children) return null
  if (children.length === 0) {
    // A parent with no child on the account yet is told where to add one, on an event with grade sections.
    if (loadFailed || !tournament.sections.some((s) => needsGrade(effectiveRules(s)))) return null
    return (
      <p data-slot="add-child-first" className="mt-6 border-t pt-5 text-sm text-ink">
        Entering your child? <Link to="/dashboard?family=setup#family" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">Add your child in My LCA</Link> first, then come back to this page.
      </p>
    )
  }

  const maxByes = Math.max(tournament.rounds - 1, 0)

  const entered = children.filter((c) => c.registration)
  /** An unpaid entry of a child gets Change section (changeSection). */
  const offersChange = (c: ApiChild) => !!c.registration && shouldOfferSectionChange({ switchOn: FEATURES.changeSection, entry: c.registration, tournament })
  const players: Player[] = [
    ...(selfRegistered ? [] : [{ name: `${selfName} (me)`, uscfId: selfUscfId, rating: selfRating }]),
    ...children.filter((c) => !c.registration).map((c) => ({
      memberId: c.id, name: c.full_name, uscfId: c.uscf_id, rating: c.uscf_rating,
    })),
  ]

  const keyOf = (p: Player) => p.memberId ?? 'self'
  /** A player's own name, without "(me)". */
  const nameOf = (p: Player) => (p.memberId ? p.name : selfName)
  // Until a choice is made for a player, the switched view's child starts chosen; players holds only those not entered.
  const choiceOf = (p: Player): Choice => {
    const made = choices[keyOf(p)]
    if (made) return made
    const viewed = preselect && !!viewing && p.memberId === viewing.childId
    return {
      selected: viewed, section: carried?.section || defaultSection, byes: carried?.byes ?? [],
      ticks: viewed && carried ? carried.ticks : NO_TICKS,
    }
  }
  const setChoice = (p: Player, patch: Partial<Choice>) => {
    const next = { ...choiceOf(p), ...patch }
    if (patch.selected && carriedTicks && !viewing && gradeHolder === null && !choices[keyOf(p)]) {
      next.ticks = carried.ticks
      setGradeHolder(keyOf(p))
    }
    setChoices((prev) => ({ ...prev, [keyOf(p)]: next }))
    setError(null)
    refreshNow()
  }
  const rounds = carried?.byes ?? []
  const roundWords = rounds.length > 1 ? `${rounds.slice(0, -1).join(', ')} and ${rounds[rounds.length - 1]}` : String(rounds[0])
  const carriedWords = [
    carried?.section && tournament.sections.length > 1 ? `the ${carried.section} section` : '',
    rounds.length > 0 ? `${rounds.length === 1 ? 'a bye in round' : 'byes in rounds'} ${roundWords}` : '',
  ].filter(Boolean).join(' and ')

  const picked = players.filter((p) => choiceOf(p).selected)
  const sectionOf = (name: string) => tournament.sections.find((s) => s.name === name)
  // Priced as the tournament page and checkout price one entry: by the
  // section alone, the same for every player.
  const feeOf = (section: string) => (sectionOf(section) ? priceShownSection(sectionOf(section), tournament, nowMs).amount : 0)
  const unsectioned = picked.filter((p) => !choiceOf(p).section)
  const total = unsectioned.length ? 0 : picked.reduce((sum, p) => sum + feeOf(choiceOf(p).section), 0)
  const missingUscf = tournament.is_rated !== 0 ? picked.filter((p) => !p.uscfId) : []
  // The child's page holds the viewed child's ID; anyone else's is in My LCA.
  const addIdAt = viewing && missingUscf.length === 1 && missingUscf[0].memberId === viewing.childId
    ? familyPagePath(viewing.childId)
    // A child's ID is set on the family card of My LCA, the parent's own on the profile.
    : missingUscf.some((p) => p.memberId) ? '/dashboard?tab=family' : '/dashboard?tab=profile'
  /** Rating problems; the grade box is checked separately (it sits right there). */
  const problemOf = (p: Player) => {
    const s = sectionOf(choiceOf(p).section)
    if (!s) return null
    const r = effectiveRules(s)
    return eligibilityProblem(s, { rating: p.rating, gradeRange: needsGrade(r) ? { min: r.gradeMin ?? 0, max: r.gradeMax ?? 12 } : null })
  }
  const gradeUnconfirmed = (p: Player) => {
    const c = choiceOf(p)
    const s = sectionOf(c.section)
    return (!!s && needsGrade(effectiveRules(s)) && !c.ticks.section) || confirmedRange(s, c.ticks) === 'conflict'
  }
  const blocked = picked.some((p) => problemOf(p) || gradeUnconfirmed(p))
  const needsJoin = !!join && picked.some((p) => (p.memberId ? children.some((k) => k.id === p.memberId && join.childNeeds(k)) : join.selfNeeds))
  const toCheckout = () => join?.go(Object.fromEntries(picked.map((p) => {
    const c = choiceOf(p)
    return [p.memberId ?? 'self', { selected: true, section: c.section, byes: c.byes, ticks: c.ticks }]
  })))
  /** Why the button is off, in words, for each player holding it back. */
  const blockedWhy = picked.flatMap((p) => {
    if (problemOf(p)) return [`Choose another section for ${nameOf(p)}.`]
    if (!gradeUnconfirmed(p)) return []
    const c = choiceOf(p)
    return [confirmedRange(sectionOf(c.section), c.ticks) === 'conflict'
      ? `Untick a grade box for ${nameOf(p)}, since they cannot all be true.`
      : `Tick the grade box for ${nameOf(p)} to continue.`]
  })

  async function submit() {
    // An account with no name yet finishes its profile first, so the placeholder never reaches the entry list.
    if (finishProfile?.first()) return
    const refuse = (words: string) => { setError(words); setRefusals((n) => n + 1) }
    if (unsectioned.length > 0) { refuse(`Choose a section for ${unsectioned.map(nameOf).join(', ')}.`); return }
    const idOf = (p: Player) => (typedIds[keyOf(p)] ?? '').trim()
    const noId = missingUscf.filter((p) => !US_CHESS_ID_TYPED.test(idOf(p)))
    if (noId.length > 0) { refuse(`Enter the 8 digit US Chess ID for ${noId.map(nameOf).join(', ')} in the box above.`); return }
    setSubmitting(true)
    setError(null)
    try {
      for (const p of missingUscf) {
        const uscfId = idOf(p)
        if (p.memberId) {
          await updateChild(p.memberId, { uscfId })
          setChildren((list) => list && list.map((k) => (k.id === p.memberId ? { ...k, uscf_id: uscfId } : k)))
        } else {
          await updateMe({ uscfId })
          await onOwnId?.()
        }
      }
      if (needsJoin) { toCheckout(); return }
      const result = await createBatchRegistration(
        tournament.id,
        picked.map((p) => {
          const c = choiceOf(p)
          const range = confirmedRange(sectionOf(c.section), c.ticks)
          return { memberId: p.memberId, section: c.section, byeRounds: c.byes, gradeRange: range === 'conflict' ? null : range }
        }),
      )
      if (result.paymentUrl) {
        window.location.assign(result.paymentUrl)
        return
      }
      setDone({ message: result.message, paymentUrl: null })
      setChoices({})
      setPreselect(false)
      // Free entries are confirmed immediately. Reload so the roster, the
      // spots count and (if you entered yourself) your own registration
      // box all reflect it.
      window.setTimeout(() => window.location.reload(), 1200)
    } catch (err) {
      // The server's refusal of an account with no name yet sends the person to the step; while an admin is logged in
      // as them, its words show here as any failure's do.
      if (finishProfile?.refused(err)) return
      // The server asks for a membership the page did not know was missing.
      if (join && err instanceof ApiError && (err.body as { code?: string } | undefined)?.code === MEMBERSHIP_NEEDED_CODE) { toCheckout(); return }
      refuse(err instanceof Error ? err.message : 'Registration failed')
    } finally {
      setSubmitting(false)
    }
  }

  const Heading = oneList ? 'h3' : 'div'
  return (
    <div className={oneList ? 'mt-5' : 'mt-6 border-t pt-5'} data-slot={oneList ? 'who-is-playing' : undefined}>
      {/* One heading, drawn as the list's own h3 with whoIsPlaying on and as the panel's line otherwise. */}
      <Heading id={oneList ? 'who-is-playing-heading' : undefined} className={cn('flex items-center gap-2', oneList && 'text-base font-semibold text-ink')}>
        <Users className="size-4 text-gold-ink" aria-hidden={oneList ? true : undefined} />
        {oneList ? 'Who is playing?' : <p className="text-sm font-semibold text-ink">Register your family</p>}
      </Heading>
      {oneList && players.length > 0 && <p className="mt-1 text-sm text-muted-foreground">{WHO_IS_PLAYING_HINT}</p>}

      {entered.length > 0 && (
        <ul className="mt-3 space-y-1.5" aria-label={oneList ? 'Already entered' : undefined}>
          {entered.map((c) => (
            <li key={c.id} className={cn('text-sm text-ok', offersChange(c) ? 'space-y-2' : 'flex items-center gap-2')}>
              {offersChange(c) ? (
                <>
                  <span className="flex items-center gap-2">
                    <CheckCircle2 className="size-4 flex-shrink-0" />
                    <span className="truncate">{c.full_name} · {c.registration!.section} · payment pending</span>
                  </span>
                  <ChangeSection
                    tournament={tournament}
                    registrationId={c.registration!.id}
                    currentSection={c.registration!.section}
                    who={c.full_name}
                    rating={c.uscf_rating}
                    onMoved={(section) => setChildren((list) => list && list.map((k) => (k.id === c.id && k.registration ? { ...k, registration: { ...k.registration, section } } : k)))}
                  />
                </>
              ) : (
              <>
              <CheckCircle2 className="size-4 flex-shrink-0" />
              <span className="truncate">
                {c.full_name} · {c.registration!.section}
                {c.registration!.withdrawn_at ? ' · withdrawn' : c.registration!.waitlisted_at ? ' · waitlisted' : c.registration!.payment_status !== 'paid' ? ' · payment pending' : ''}
              </span>
              </>
              )}
            </li>
          ))}
        </ul>
      )}
      {entered.some((c) => !c.registration!.withdrawn_at && !c.registration!.waitlisted_at && c.registration!.payment_status === 'pending') && (
        <p className="mt-2 text-xs text-muted-foreground">
          To pay for a pending entry, <Link to="/dashboard" className="font-medium text-ink underline">go to My LCA</Link>.
        </p>
      )}

      {tournament.status === 'upcoming' && tournament.sections.length > 1 && entered.some((c) => !c.registration!.withdrawn_at && !c.registration!.waitlisted_at && c.registration!.payment_status === 'paid') && (
        <p className="mt-2 text-sm text-muted-foreground">
          To change the section of a paid entry, <Link to="/contact" className="font-medium text-ink underline">contact the organizers</Link>.
        </p>
      )}

      {players.length > 0 && (carriedWords || carriedTicks) && (
        <p className="mt-2 text-sm text-ink">
          {carriedWords && `Before you signed in you chose ${carriedWords}. Each player you tick starts with that.`}
          {carriedTicks && ' The grade box you ticked is filled in for the first player you tick only.'}
          {' '}Check each player before you register.
        </p>
      )}

      {done && (
        <p className="mt-3 rounded-lg border border-ok-200 bg-ok-50 p-3 text-sm text-ok">{done.message}</p>
      )}

      {players.length === 0 ? (
        <p className={cn('mt-3 text-muted-foreground', oneList ? 'text-sm' : 'text-xs')}>Everyone on your account is entered.</p>
      ) : (
        <div className="mt-3 space-y-2" role={oneList ? 'group' : undefined} aria-labelledby={oneList ? 'who-is-playing-heading' : undefined}>
          {players.map((p) => {
            const c = choiceOf(p)
            return (
              <div key={keyOf(p)} className={cn('rounded-lg border', oneList ? 'px-3 py-1' : 'p-3', c.selected && 'border-ink/40 bg-ink/[0.03]')}>
                <label className={cn('flex cursor-pointer items-center gap-2.5 text-sm font-medium', oneList && 'min-h-11 gap-3 text-base')}>
                  <input type="checkbox" className={cn('accent-ink', oneList ? 'size-5 shrink-0' : 'size-4')} checked={c.selected}
                    onChange={(e) => setChoice(p, { selected: e.target.checked })} />
                  <span className={oneList ? 'min-w-0 break-words' : 'truncate'}>{p.name}</span>
                  {oneList && c.selected && feeOf(c.section) > 0 && <span className="ml-auto shrink-0 text-sm font-semibold tabular-nums text-ink">${feeOf(c.section)}</span>}
                </label>
                {c.selected && (
                  <div className={cn('space-y-2', oneList ? 'mb-2 mt-1' : 'mt-2.5 pl-6')}>
                    <select aria-label={`Section for ${p.name}`}
                      className={cn('w-full rounded-md border bg-background px-2.5 py-1.5 text-sm', oneList && 'min-h-11 text-base')}
                      value={c.section} onChange={(e) => setChoice(p, { section: e.target.value, ticks: NO_TICKS })}>
                      {tournament.sections.length > 1 && <option value="" disabled>Choose a section</option>}
                      {tournament.sections.map((s) => {
                        const fee = feeOf(s.name)
                        return <option key={s.name} value={s.name}>{s.name}{fee > 0 ? `, $${fee}` : ''}</option>
                      })}
                    </select>
                    {missingUscf.includes(p) && (
                      <UsChessIdBox id={`family-uscf-${keyOf(p)}`} who={nameOf(p)} value={typedIds[keyOf(p)] ?? ''}
                        onChange={(value) => { setError(null); setTypedIds((now) => ({ ...now, [keyOf(p)]: value })) }} />
                    )}
                    <GradeConfirm
                      section={sectionOf(c.section)}
                      ticks={c.ticks}
                      onChange={(ticks) => setChoice(p, { ticks })}
                      who={p.memberId ? p.name : null}
                      compact
                    />
                    {problemOf(p) && (
                      <p className="text-xs text-warn-800">{problemOf(p)}</p>
                    )}
                    {maxByes > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        <span className={cn('mr-1 text-xs', oneList ? 'text-ink' : 'text-muted-foreground')}>Byes:</span>
                        {Array.from({ length: tournament.rounds }, (_, i) => i + 1).map((round) => {
                          const on = c.byes.includes(round)
                          const blocked = !on && c.byes.length >= maxByes
                          return (
                            <button key={round} type="button" aria-pressed={on} disabled={blocked}
                              onClick={() => setChoice(p, { byes: on ? c.byes.filter((r) => r !== round) : [...c.byes, round].sort((a, b) => a - b) })}
                              className={cn('inline-flex min-h-11 min-w-11 items-center justify-center gap-0.5 rounded-full border px-2 py-0.5 text-[11px] font-medium',
                                on ? 'border-brand-navy bg-brand-navy text-white'
                                  : blocked ? 'cursor-not-allowed border-border text-muted-foreground/40'
                                  : 'border-border text-muted-foreground hover:border-ink/40')}>
                              {on && <Check className="size-3" aria-hidden="true" />}
                              {round}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}

          {missingUscf.length > 0 && (
            <>
              <p className="text-xs text-destructive">
                This is a rated event: {missingUscf.map((p) => p.name).join(', ')} {missingUscf.length === 1 ? 'needs' : 'need'} a US Chess ID.{' '}
                <Link to={addIdAt} className="underline">Add it on your profile</Link>, or type it above.
              </p>
              <UsChessJoinLine />
            </>
          )}

          {oneList && picked.length > 0 && (
            <p className="flex items-baseline justify-between border-t pt-3 text-sm text-ink">
              <span>{picked.length === 1 ? '1 player' : `${picked.length} players`}</span>
              <span className="text-base font-semibold tabular-nums">{unsectioned.length > 0 ? 'Choose a section to see the total' : total > 0 ? `Total $${total}` : 'No entry fee'}</span>
            </p>
          )}

          {blockedWhy.length > 0 && <p id="family-blocked-why" className="text-sm text-ink">{blockedWhy.join(' ')}</p>}
          {needsJoin && <p className="text-sm text-ink">This event needs a current LCA membership. Add it at the next step and pay once for both.</p>}
          {error && <p ref={refusalLine} role="alert" tabIndex={-1} className="text-sm text-destructive">{error}</p>}
          <Button type="button" className={cn('w-full', oneList && 'min-h-11', GOLD)}
            disabled={submitting || picked.length === 0 || blocked}
            aria-describedby={blockedWhy.length > 0 ? 'family-blocked-why' : undefined}
            onClick={submit}>
            {submitting
              ? 'Registering…'
              : picked.length === 0
                ? 'Choose who is playing'
                : needsJoin
                ? 'Continue: membership and entry'
                : FEATURES.familyView && picked.length === 1
                  ? total > 0
                    ? `Register ${nameOf(picked[0])}, pay $${total}`
                    : `Register ${nameOf(picked[0])}`
                  : total > 0
                    ? oneList ? `Register ${picked.length}, pay $${total}` : `Register ${picked.length} · pay $${total}`
                    : `Register ${picked.length}`}
          </Button>
          {!oneList && <p className="text-center text-[11px] text-muted-foreground">One checkout for everyone you select.</p>}
        </div>
      )}
    </div>
  )
}
