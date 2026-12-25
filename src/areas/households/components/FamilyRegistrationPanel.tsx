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
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, CheckCircle2, Users } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { createBatchRegistration, getMyChildren, type ApiChild, type ApiTournamentDetail } from '@/lib/api'
import { cn } from '@/lib/utils'
import { GOLD_BUTTON as GOLD } from '@/lib/brand'
import { effectiveRules, eligibilityProblem, needsGrade } from '@/lib/sectionRules'
import { confirmedRange, GradeConfirm, NO_TICKS, type GradeTicks } from '@/areas/events'
import { priceShownSection } from '@/lib/pricing'
import { useNow } from '@/hooks/useNow'
import { FEATURES } from '@/lib/features'
import { familyPagePath, type FamilyViewChild } from '@/areas/households/familyView'
import { ChangeSection, shouldOfferSectionChange } from '@/areas/registration'
import type { FinishProfileGate } from '@/components/auth/useFinishProfileFirst'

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

export function FamilyRegistrationPanel({ tournament, selfName, selfUscfId, selfRating = null, selfRegistered, finishProfile, viewing = null }: {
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
}) {
  const [children, setChildren] = useState<ApiChild[] | null>(null)
  const [choices, setChoices] = useState<Record<string, Choice>>({})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<{ message: string; paymentUrl: string | null } | null>(null)
  // The time the prices below are shown for. Checkout prices each entry on
  // the server when it is made, so this follows the clock (a timer, plus a
  // fresh read on loading and on every change to who is playing or where)
  // and the total on the button is what checkout will charge.
  const [nowMs, refreshNow] = useNow()
  const [loadFailed, setLoadFailed] = useState(false)
  // Cleared by an entry that went through, so the switched view's child is not picked again while the page reloads.
  const [preselect, setPreselect] = useState(true)
  const defaultSection = tournament.sections[0]?.name ?? ''

  useEffect(() => {
    let cancelled = false
    getMyChildren(tournament.id)
      .then((list) => { if (!cancelled) { setChildren(list); setLoadFailed(false); refreshNow() } })
      .catch(() => { if (!cancelled) { setChildren([]); setLoadFailed(true) } })
    return () => { cancelled = true }
  }, [tournament.id, refreshNow])

  if (FEATURES.familyView && viewing && loadFailed) {
    return (
      <div className="mt-6 border-t pt-5">
        <p role="alert" className="text-sm text-destructive">The players on your account could not be loaded. Reload the page to try again.</p>
      </div>
    )
  }
  if (!children || children.length === 0) return null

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
  const choiceOf = (p: Player): Choice => choices[keyOf(p)] ?? {
    selected: preselect && !!viewing && p.memberId === viewing.childId, section: defaultSection, byes: [], ticks: NO_TICKS,
  }
  const setChoice = (p: Player, patch: Partial<Choice>) => {
    setChoices((prev) => ({ ...prev, [keyOf(p)]: { ...choiceOf(p), ...patch } }))
    refreshNow()
  }

  const picked = players.filter((p) => choiceOf(p).selected)
  const sectionOf = (name: string) => tournament.sections.find((s) => s.name === name)
  // Priced as the tournament page and checkout price one entry: by the
  // section alone, the same for every player.
  const feeOf = (section: string) => priceShownSection(sectionOf(section), tournament, nowMs).amount
  const total = picked.reduce((sum, p) => sum + feeOf(choiceOf(p).section), 0)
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

  async function submit() {
    // An account with no name yet finishes its profile first, so the placeholder never reaches the entry list.
    if (finishProfile?.first()) return
    setSubmitting(true)
    setError(null)
    try {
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
      setError(err instanceof Error ? err.message : 'Registration failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mt-6 border-t pt-5">
      <div className="flex items-center gap-2">
        <Users className="size-4 text-gold-ink" />
        <p className="text-sm font-semibold text-ink">Register your family</p>
      </div>

      {entered.length > 0 && (
        <ul className="mt-3 space-y-1.5">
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

      {done && (
        <p className="mt-3 rounded-lg border border-ok-200 bg-ok-50 p-3 text-sm text-ok">{done.message}</p>
      )}

      {players.length === 0 ? (
        <p className="mt-3 text-xs text-muted-foreground">Everyone on your account is entered.</p>
      ) : (
        <div className="mt-3 space-y-2">
          {players.map((p) => {
            const c = choiceOf(p)
            return (
              <div key={keyOf(p)} className={cn('rounded-lg border p-3', c.selected && 'border-ink/40 bg-ink/[0.03]')}>
                <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
                  <input type="checkbox" className="size-4 accent-ink" checked={c.selected}
                    onChange={(e) => setChoice(p, { selected: e.target.checked })} />
                  <span className="truncate">{p.name}</span>
                </label>
                {c.selected && (
                  <div className="mt-2.5 space-y-2 pl-6">
                    <select aria-label={`Section for ${p.name}`}
                      className="w-full rounded-md border bg-background px-2.5 py-1.5 text-sm"
                      value={c.section} onChange={(e) => setChoice(p, { section: e.target.value, ticks: NO_TICKS })}>
                      {tournament.sections.map((s) => {
                        const fee = feeOf(s.name)
                        return <option key={s.name} value={s.name}>{s.name}{fee > 0 ? `, $${fee}` : ''}</option>
                      })}
                    </select>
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
                        <span className="mr-1 text-xs text-muted-foreground">Byes:</span>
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
            <p className="text-xs text-destructive">
              This is a rated event: {missingUscf.map((p) => p.name).join(', ')} {missingUscf.length === 1 ? 'needs' : 'need'} a US Chess ID.{' '}
              <Link to={addIdAt} className="underline">Add it on your profile</Link>
            </p>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}

          <Button type="button" className={cn('w-full', GOLD)}
            disabled={submitting || picked.length === 0 || missingUscf.length > 0 || blocked}
            onClick={submit}>
            {submitting
              ? 'Registering…'
              : picked.length === 0
                ? 'Choose who is playing'
                : FEATURES.familyView && picked.length === 1
                  ? total > 0
                    ? `Register ${nameOf(picked[0])}, pay $${total}`
                    : `Register ${nameOf(picked[0])}`
                  : total > 0
                    ? `Register ${picked.length} · pay $${total}`
                    : `Register ${picked.length}`}
          </Button>
          <p className="text-center text-[11px] text-muted-foreground">One checkout for everyone you select.</p>
        </div>
      )}
    </div>
  )
}
