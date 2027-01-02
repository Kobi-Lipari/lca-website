// src/pages/JoinPathPage.tsx
//
// /join and /renew while joinPath is on (src/lib/features.ts): joining and
// renewing as one short guided path, one question per screen.
//
// Joining, signed out: a start page for the membership picked on the button
// that was pressed (who it is for, the price, what to have ready, how long it
// takes), then three numbered questions (About you, Your US Chess ID, Make a
// password), a page to check the answers, and the payment. The name is asked
// once and used for the US Chess search; the password is asked once, with a
// Show button. The account is made when the person presses Continue to
// payment, and the payment starts at once when the sign-up gives a session.
// When the address has to be confirmed first, the last screen says so, and
// signing in afterwards comes straight back to the payment for the same
// membership.
//
// With membershipChooser on, the Membership page's one button opens the first question straight away: the start page is no longer on the
// way (/join?tier=adult opens "About you" as well), and what it said (who the membership is for, what to have ready, how long it takes,
// for Family what to do after paying) is said under the membership line on "About you". /join with no membership keeps its chooser.
//
// Renewing, or joining while signed in: the check page with the membership
// filled in, then the payment. Signed out, /renew goes straight to Log in and
// comes back here.
//
// Every screen has one heading that takes the focus when the screen changes,
// labelled fields, errors said under the field and in a summary that is read
// out, a Back that keeps every answer, and targets at least 44 pixels tall.
// The membership is in the address (?tier=) on every screen, so it is never
// lost. The payment is the Membership page's own: the same checkout call for
// the same tier at the same price.
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'

import { forgetPlace, keepPlace } from '@/components/auth/profileStep'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/contexts/auth-context'
import { usePageMeta, usePageTitle } from '@/hooks/usePageTitle'
import { createMembershipCheckout, getMyChildren, type ApiChild, type ApiMember } from '@/lib/api'
import { ChildScholasticBuy } from '@/areas/households/components/ChildScholasticBuy'
import { membershipWords } from '@/areas/households/childPageWords'
import { ACTION_SIZE } from '@/lib/brand'
import { FEATURES } from '@/lib/features'
import { useSignupsPaused } from '@/lib/siteSettings'
import { formatDate } from '@/lib/format'
import { focusFromScript } from '@/lib/routeFocus'
import { cn } from '@/lib/utils'
import { joinName } from '@domain/members/nameParts'
import type { MembershipTier } from '@domain/membership/tiers'
import { TICK_SELF } from '@domain/membership/priceFor'
import {
  NUMBERED_STEPS,
  PASSWORD_MIN,
  TIER_FACTS,
  TIER_ORDER,
  checkAbout,
  checkPassword,
  checkUsChess,
  clearAnswers,
  firstUnanswered,
  idEnding,
  isJoinStep,
  nextStep,
  pathTo,
  previousStep,
  readAnswers,
  renewalTier,
  searchUsChess,
  stepNumber,
  tierFrom,
  writeAnswers,
  type FieldErrors,
  type JoinAnswers,
  type JoinStep,
  type UsChessAnswer,
  type UsChessPick,
  AGE_BOX,
  AGE_LINE,
  AGE_PROBLEM,
} from '@/areas/membership/joinPath'

type Mode = 'join' | 'renew'

/** Said on the first question: whose name it asks, and who goes first for a young student. */
const WHOSE_NAME = 'Enter the name of the person joining, the one who will log in.'
const PARENT_FIRST = 'A student under 13 needs a parent or guardian to join first, in their own name, and then add the student.'

/** The key the Membership page keeps a started payment's id under, read by the success page. */
const PENDING_PAYMENT_KEY = 'lca_pending_payment_id'

/** A plain link that is at least 44 pixels tall. */
const TALL_LINK = 'inline-flex min-h-11 items-center font-medium text-ink underline underline-offset-2'

function store(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    return null
  }
}

/**
 * Whether the person has moved within the path since the page opened. The first screen's focus is the route's own
 * (src/components/RouteFocus.tsx); after that only the query changes, which RouteFocus leaves to the page.
 */
const MovedContext = createContext(false)

/** The heading of the screen: the page's one h1, given the focus when the person reaches this screen from another. */
function useStepFocus() {
  const ref = useRef<HTMLHeadingElement>(null)
  const moved = useContext(MovedContext)
  useEffect(() => {
    if (!moved || !ref.current) return
    window.scrollTo({ top: 0 })
    focusFromScript(ref.current)
  }, [moved])
  return ref
}

/** A box at the top of a screen that lists what to fix, read out as it appears; each line moves to its field. */
function ErrorSummary({ errors, labels }: { errors: FieldErrors; labels: Record<string, string> }) {
  const keys = Object.keys(errors)
  if (keys.length === 0) return null
  return (
    <div role="alert" className="mb-6 rounded-lg border-2 border-destructive px-4 py-3">
      <h2 className="text-base font-bold text-ink">There is a problem</h2>
      <ul className="mt-1">
        {keys.map((key) => (
          <li key={key}>
            <a
              href={`#jp-${key}`}
              className="inline-flex min-h-11 items-center font-medium text-destructive underline underline-offset-2"
              onClick={(event) => {
                event.preventDefault()
                document.getElementById(`jp-${key}`)?.focus()
              }}
            >
              {labels[key] ? `${labels[key]}: ` : ''}{errors[key]}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** One labelled text field, its hint and its error, tied to it so a screen reader reads both with it. */
function Field({
  name, label, value, onChange, error, hint, type = 'text', autoComplete, after, inputMode,
}: {
  name: string
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  hint?: string
  type?: string
  autoComplete?: string
  after?: ReactNode
  inputMode?: 'email' | 'text'
}) {
  const id = `jp-${name}`
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined
  return (
    <div className="mt-5">
      <label htmlFor={id} className="block text-base font-semibold text-ink">{label}</label>
      {hint && <p id={hintId} className="mt-1 text-sm text-ink-muted">{hint}</p>}
      {error && <p id={errorId} className="mt-1 text-sm font-semibold text-destructive">{error}</p>}
      <div className="mt-2 flex items-stretch gap-2">
        <Input
          id={id}
          name={name}
          type={type}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          inputMode={inputMode}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn('h-11 text-base md:text-base', error && 'border-destructive')}
        />
        {after}
      </div>
    </div>
  )
}

/** "‹ Back", "Step 1 of 3" and a bar for the three numbered questions. */
function StepTop({ back, step }: { back: { to: string }; step: JoinStep }) {
  const n = stepNumber(step)
  return (
    <div className="mb-4">
      <Link to={back.to} className={TALL_LINK}>
        <span aria-hidden="true">‹&nbsp;</span>Back
      </Link>
      {n !== null && (
        <>
          <p className="mt-2 text-sm font-semibold text-ink-muted">Step {n} of {NUMBERED_STEPS.length}</p>
          <div aria-hidden="true" className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-lca-gold" style={{ width: `${Math.round((n / NUMBERED_STEPS.length) * 100)}%` }} />
          </div>
        </>
      )}
    </div>
  )
}

/** The membership picked, in one line with a way to change it. */
function TierLine({ tier, change }: { tier: MembershipTier; change: string }) {
  const facts = TIER_FACTS[tier]
  return (
    <p className="mb-5 flex flex-wrap items-center gap-x-3 rounded-lg border bg-card px-4 py-2 text-base text-ink">
      <span><span className="font-semibold">{facts.short}</span> membership, ${facts.price} a year</span>
      <Link to={change} className={cn(TALL_LINK, 'ml-auto')}>
        Change<span className="sr-only"> membership</span>
      </Link>
    </p>
  )
}

/** A radio button drawn as a row at least 44 pixels tall, the whole row its label. */
function RadioRow({ name, value, checked, onChange, label, hint, invalid, describedBy, id }: {
  name: string
  value: string
  checked: boolean
  onChange: () => void
  label: string
  hint?: string
  invalid?: boolean
  describedBy?: string
  id?: string
}) {
  return (
    <label
      className={cn(
        'mt-3 flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border bg-card px-4 py-3',
        checked ? 'border-lca-gold ring-2 ring-lca-gold/30' : 'hover:border-ink/30',
      )}
    >
      <input
        id={id}
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        data-tier-radio=""
        className="mt-0.5 size-5 shrink-0 accent-ink"
      />
      <span className="min-w-0">
        <span className="block text-base font-semibold text-ink">{label}</span>
        {hint && <span className="block text-sm text-ink-muted">{hint}</span>}
      </span>
    </label>
  )
}

/** The page's own frame: one narrow column. */
function Column({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">{children}</div>
}

function ContinueButton({ children = 'Continue', busy = false, disabled = false, describedBy }: { children?: ReactNode; busy?: boolean; disabled?: boolean; describedBy?: string }) {
  return (
    <Button type="submit" variant="gold" className={cn('mt-8 w-full sm:w-auto', ACTION_SIZE, 'text-base')} disabled={busy || disabled} aria-describedby={describedBy}>
      {children}
    </Button>
  )
}

// ---------------------------------------------------------------------------
// The screens

function TierScreen({ tier, onPick, back, mode }: { tier: MembershipTier | null; onPick: (tier: MembershipTier) => void; back: { to: string }; mode: Mode }) {
  const ref = useStepFocus()
  const [picked, setPicked] = useState<MembershipTier | null>(tier)
  const [error, setError] = useState<string | null>(null)
  usePageMeta('join')
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!picked) {
      setError('Pick a membership.')
      document.getElementById('jp-tier')?.focus()
      return
    }
    onPick(picked)
  }
  return (
    <Column>
      <StepTop back={back} step="tier" />
      <form onSubmit={submit} noValidate>
        <ErrorSummary errors={error ? { tier: error } : {}} labels={{ tier: 'Membership' }} />
        <fieldset aria-describedby={error ? 'jp-tier-error' : undefined}>
          <legend>
            <h1 ref={ref} className="text-3xl font-bold text-ink">{mode === 'renew' ? 'Which membership are you renewing?' : 'Which membership?'}</h1>
          </legend>
          {error && <p id="jp-tier-error" className="mt-2 text-sm font-semibold text-destructive">{error}</p>}
          {TIER_ORDER.map((id, index) => (
            <RadioRow
              key={id}
              id={index === 0 ? 'jp-tier' : undefined}
              name="tier"
              value={id}
              checked={picked === id}
              onChange={() => { setPicked(id); setError(null) }}
              label={`${TIER_FACTS[id].short}, $${TIER_FACTS[id].price} a year`}
              hint={TIER_FACTS[id].who}
              invalid={!!error}
            />
          ))}
        </fieldset>
        <ContinueButton />
      </form>
    </Column>
  )
}

function StartScreen({ tier }: { tier: MembershipTier }) {
  const ref = useStepFocus()
  const facts = TIER_FACTS[tier]
  usePageTitle(`Join as ${facts.short}`)
  return (
    <Column>
      <StepTop back={{ to: '/membership' }} step="start" />
      <p className="text-sm font-semibold uppercase tracking-wide text-ink-muted">Membership</p>
      <h1 ref={ref} className="mt-1 text-3xl font-bold text-ink">Join as {facts.short}</h1>
      <p className="mt-2 text-3xl font-bold text-ink">
        ${facts.price} <span className="text-base font-medium text-ink-muted">a year</span>
      </p>
      <ul className="mt-4 list-disc space-y-1 pl-6 text-base text-ink">
        <li>{facts.who}</li>
        <li>{PARENT_FIRST}</li>
        <li>You'll need your email address, and your US Chess ID if you have one</li>
        <li>It takes about 2 minutes</li>
        {tier === 'family' && <li>After you pay, add your children in My LCA and they are covered</li>}
      </ul>
      <Button asChild variant="gold" className={cn('mt-8 w-full sm:w-auto', ACTION_SIZE, 'text-base')}>
        <Link to={pathTo('join', 'about', tier)}>Start</Link>
      </Button>
      <p className="mt-6 text-base text-ink">
        <Link to={pathTo('join', 'tier', tier)} className={TALL_LINK}>Pick a different membership</Link>
      </p>
      <p className="text-base text-ink">
        Already a member? <Link to={pathTo('renew', null, tier)} className={TALL_LINK}>Renew</Link>
      </p>
    </Column>
  )
}

/** With membershipChooser on: what the start page said, under the membership line on the first question. */
function FirstFacts({ tier }: { tier: MembershipTier }) {
  const facts = TIER_FACTS[tier]
  return (
    <p className="mb-5 text-base text-ink">
      {facts.who}. About 2 minutes. Have your US Chess ID ready if you have one.
      {tier === 'family' && ' After you pay, add your children in My LCA and they are covered.'}
    </p>
  )
}

function AboutScreen({ tier, answers, onSave, back }: { tier: MembershipTier; answers: JoinAnswers; onSave: (a: Pick<JoinAnswers, 'firstName' | 'lastName' | 'email'>) => void; back: { to: string } }) {
  const ref = useStepFocus()
  usePageTitle('About you')
  const [firstName, setFirstName] = useState(answers.firstName)
  const [lastName, setLastName] = useState(answers.lastName)
  const [email, setEmail] = useState(answers.email)
  const [errors, setErrors] = useState<FieldErrors>({})
  function submit(event: FormEvent) {
    event.preventDefault()
    const found = checkAbout({ firstName, lastName, email })
    setErrors(found)
    const firstBad = Object.keys(found)[0]
    if (firstBad) {
      document.getElementById(`jp-${firstBad}`)?.focus()
      return
    }
    onSave({ firstName: firstName.trim(), lastName: lastName.trim(), email: email.trim() })
  }
  return (
    <Column>
      <StepTop back={back} step="about" />
      <TierLine tier={tier} change={pathTo('join', 'tier', tier)} />
      {FEATURES.membershipChooser && <FirstFacts tier={tier} />}
      <form onSubmit={submit} noValidate>
        <ErrorSummary errors={errors} labels={{ firstName: 'First name', lastName: 'Last name', email: 'Email' }} />
        <h1 ref={ref} className="text-3xl font-bold text-ink">About you</h1>
        <p className="mt-2 text-base text-ink">{WHOSE_NAME}</p>
        <p className="mt-1 text-base text-ink">{PARENT_FIRST}</p>
        <Field name="firstName" label="First name" value={firstName} onChange={setFirstName} error={errors.firstName} autoComplete="given-name" />
        <Field name="lastName" label="Last name" value={lastName} onChange={setLastName} error={errors.lastName} autoComplete="family-name" />
        <Field name="email" label="Email" type="email" inputMode="email" value={email} onChange={setEmail} error={errors.email} autoComplete="email" hint="We send your receipt here." />
        <ContinueButton />
      </form>
    </Column>
  )
}

interface SearchResult {
  readonly key: string
  readonly state: 'done' | 'down'
  readonly players: readonly UsChessPick[]
}

/** US Chess's name search for the name given on About you, Louisiana players first. */
function useUsChessSearch(firstName: string, lastName: string): SearchResult | null {
  const key = `${firstName.trim()}|${lastName.trim()}`
  const [result, setResult] = useState<SearchResult | null>(null)
  useEffect(() => {
    if (lastName.trim().length < 2) return
    const controller = new AbortController()
    searchUsChess(firstName, lastName, controller.signal)
      .then((found) => setResult({ key, ...found }))
      .catch((err: unknown) => {
        if ((err as { name?: string })?.name === 'AbortError') return
        setResult({ key, state: 'down', players: [] })
      })
    return () => controller.abort()
  }, [key, firstName, lastName])
  if (lastName.trim().length < 2) return { key, state: 'done', players: [] }
  return result?.key === key ? result : null
}

function UsChessScreen({ tier, answers, onSave, back }: { tier: MembershipTier; answers: JoinAnswers; onSave: (a: UsChessAnswer) => void; back: { to: string } }) {
  const ref = useStepFocus()
  usePageTitle('Your US Chess ID')
  const found = useUsChessSearch(answers.firstName, answers.lastName)
  const [answer, setAnswer] = useState<UsChessAnswer | null>(answers.usChess)
  const [errors, setErrors] = useState<FieldErrors>({})
  const hintId = useId()
  const name = joinName(answers.firstName, answers.lastName)
  // A record picked before, kept in the list even if this search no longer finds it.
  const players = useMemo(() => {
    const list = found?.players ?? []
    if (answers.usChess?.kind === 'player' && !list.some((p) => p.uscfId === (answers.usChess as { player: UsChessPick }).player.uscfId)) {
      return [answers.usChess.player, ...list]
    }
    return list
  }, [found, answers.usChess])
  const none = found !== null && players.length === 0

  function submit(event: FormEvent) {
    event.preventDefault()
    const problems = checkUsChess(answer)
    setErrors(problems)
    if (problems.uschess) {
      document.getElementById('jp-uschess')?.focus()
      return
    }
    if (answer) onSave(answer)
  }

  const picked = (p: UsChessPick) => answer?.kind === 'player' && answer.player.uscfId === p.uscfId
  const describedBy = [hintId, errors.uschess ? 'jp-uschess-error' : null].filter(Boolean).join(' ')
  return (
    <Column>
      <StepTop back={back} step="uschess" />
      <TierLine tier={tier} change={pathTo('join', 'tier', tier)} />
      <form onSubmit={submit} noValidate>
        <ErrorSummary errors={errors} labels={{ uschess: 'US Chess ID' }} />
        <fieldset aria-describedby={describedBy}>
          <legend>
            <h1 ref={ref} className="text-3xl font-bold text-ink">Your US Chess ID</h1>
          </legend>
          <div id={hintId} className="mt-2 text-base text-ink">
            {found === null && <p role="status">Looking up {name} at US Chess…</p>}
            {found?.state === 'down' && <p role="status">US Chess isn't answering just now, so we couldn't look you up. You can add your ID later in My LCA.</p>}
            {found?.state === 'done' && players.length > 0 && <p role="status">We looked up {name}. Pick yourself, or skip this. You can add your ID later in My LCA.</p>}
            {found?.state === 'done' && players.length === 0 && <p role="status">We didn't find a US Chess record for {name}. You can add your ID later in My LCA.</p>}
          </div>
          {errors.uschess && <p id="jp-uschess-error" className="mt-2 text-sm font-semibold text-destructive">{errors.uschess}</p>}
          {players.map((p, index) => (
            <RadioRow
              key={p.uscfId}
              id={index === 0 ? 'jp-uschess' : undefined}
              name="uschess"
              value={p.uscfId}
              checked={picked(p)}
              onChange={() => { setAnswer({ kind: 'player', player: p }); setErrors({}) }}
              label={p.fullName}
              hint={[p.state, `ID ending ${idEnding(p.uscfId)}`].filter(Boolean).join(' · ')}
              invalid={!!errors.uschess}
            />
          ))}
          <RadioRow
            id={players.length === 0 ? 'jp-uschess' : undefined}
            name="uschess"
            value="notMe"
            checked={answer?.kind === 'notMe'}
            onChange={() => { setAnswer({ kind: 'notMe' }); setErrors({}) }}
            label={none ? 'I have one, but it isn\'t listed' : 'None of these is me'}
            invalid={!!errors.uschess}
          />
          <RadioRow
            name="uschess"
            value="none"
            checked={answer?.kind === 'none'}
            onChange={() => { setAnswer({ kind: 'none' }); setErrors({}) }}
            label="I don't have one yet"
            invalid={!!errors.uschess}
          />
        </fieldset>
        <ContinueButton />
      </form>
    </Column>
  )
}

function PasswordScreen({ tier, password, onSave, back }: { tier: MembershipTier; password: string; onSave: (password: string) => void; back: { to: string } }) {
  const ref = useStepFocus()
  usePageTitle('Make a password')
  const [value, setValue] = useState(password)
  const [shown, setShown] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  function submit(event: FormEvent) {
    event.preventDefault()
    const problems = checkPassword(value)
    setErrors(problems)
    if (problems.password) {
      document.getElementById('jp-password')?.focus()
      return
    }
    onSave(value)
  }
  return (
    <Column>
      <StepTop back={back} step="password" />
      <TierLine tier={tier} change={pathTo('join', 'tier', tier)} />
      <form onSubmit={submit} noValidate>
        <ErrorSummary errors={errors} labels={{ password: 'Password' }} />
        <h1 ref={ref} className="text-3xl font-bold text-ink">Make a password</h1>
        <p className="mt-2 text-base text-ink">You'll use it to renew and to enter tournaments.</p>
        <Field
          name="password"
          label="Password"
          type={shown ? 'text' : 'password'}
          value={value}
          onChange={setValue}
          error={errors.password}
          autoComplete="new-password"
          hint={`At least ${PASSWORD_MIN} characters.`}
          after={(
            <Button
              type="button"
              variant="outline"
              className={cn(ACTION_SIZE, 'shrink-0')}
              aria-pressed={shown}
              aria-controls="jp-password"
              onClick={() => setShown((s) => !s)}
            >
              {shown ? 'Hide' : 'Show'}<span className="sr-only"> password</span>
            </Button>
          )}
        />
        <ContinueButton />
      </form>
    </Column>
  )
}

/** One row of the check page: what it is, the answer, and a way to change it. */
function CheckRow({ label, value, change, changeName }: { label: string; value: ReactNode; change?: string; changeName: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 border-b py-3 sm:grid-cols-[10rem_minmax(0,1fr)_auto]">
      <dt className="col-span-2 text-sm font-semibold text-ink-muted sm:col-span-1 sm:text-base">{label}</dt>
      <dd className="min-w-0 break-words text-base text-ink">{value}</dd>
      <dd className="text-right">
        {change && (
          <Link to={change} className={TALL_LINK}>
            Change<span className="sr-only"> {changeName}</span>
          </Link>
        )}
      </dd>
    </div>
  )
}

function usChessWords(answer: UsChessAnswer | null): string {
  if (!answer || answer.kind === 'none') return "None yet"
  if (answer.kind === 'notMe') return 'Not found. You can add it later in My LCA.'
  return `${answer.player.fullName}, ID ending ${idEnding(answer.player.uscfId)}`
}

/** The box a Scholastic or Senior member ticks to say the tier fits them, the Membership page's same words. */
function TierBox({ tier, ticked, onChange, error }: { tier: MembershipTier; ticked: boolean; onChange: (ticked: boolean) => void; error?: string }) {
  const confirmation = TIER_FACTS[tier].confirmation
  if (!confirmation) return null
  return <TickBox id="jp-confirm" line={confirmation} words={TICK_SELF} ticked={ticked} onChange={onChange} error={error} />
}

/** One required tick box in a gold frame, with what is wrong with it above. */
function TickBox({ id, line, words, ticked, onChange, error }: { id: string; line?: string; words: string; ticked: boolean; onChange: (ticked: boolean) => void; error?: string }) {
  return (
    <div className="mt-6">
      {error && <p id={`${id}-error`} className="mb-2 text-sm font-semibold text-destructive">{error}</p>}
      <label htmlFor={id} className={cn('flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border-2 bg-card px-5 py-4 text-base font-medium text-ink', error ? 'border-destructive' : 'border-lca-gold')}>
        <input
          id={id}
          type="checkbox"
          checked={ticked}
          onChange={(event) => onChange(event.target.checked)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="size-6 shrink-0 accent-ink"
        />
        <span>
          {line && <><span className="block text-sm font-normal">{line}</span>{' '}</>}
          <span className="block">{words}</span>
        </span>
      </label>
    </div>
  )
}

/** What the payment button says it is about to charge, from the tier's own price. */
function payWords(tier: MembershipTier): string {
  return `You'll pay $${TIER_FACTS[tier].price} on our secure payment page, then come back here. $${TIER_FACTS[tier].price} is the whole price, with no fees on top.`
}

/** Starts the Membership page's own checkout for the tier and sends this tab to the payment page. */
async function startPayment(tier: MembershipTier): Promise<void> {
  // Each caller has checked the box for a price that depends on who is buying, so the tick goes with it.
  const checkout = await (TIER_FACTS[tier].confirmation ? createMembershipCheckout(tier, { confirmed: true }) : createMembershipCheckout(tier))
  sessionStorage.setItem(PENDING_PAYMENT_KEY, checkout.paymentId)
  forgetPlace()
  clearAnswers(store())
  window.location.assign(checkout.paymentUrl)
}

type JoinProblem =
  | { kind: 'error'; message: string }
  | { kind: 'exists'; email: string }

function JoinCheckScreen({ tier, answers, password, onConfirmEmail }: { tier: MembershipTier; answers: JoinAnswers; password: string; onConfirmEmail: () => void }) {
  const ref = useStepFocus()
  usePageTitle('Check your answers')
  const { signUp, syncMember } = useAuth()
  // New sign-ups paused on Admin (sitePauses): the step says so and makes no account.
  const signupsPaused = useSignupsPaused()
  const [ticked, setTicked] = useState(false)
  const [ofAge, setOfAge] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<JoinProblem | null>(null)
  const facts = TIER_FACTS[tier]
  const change = (step: JoinStep) => pathTo('join', step, tier, 'check')

  async function submit(event: FormEvent) {
    event.preventDefault()
    const found: Record<string, string> = {}
    if (facts.confirmation && !ticked) found.confirm = 'Tick the box to say this membership fits you.'
    if (!ofAge) found.age = AGE_PROBLEM
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(`jp-${first}`)?.focus()
      return
    }
    setErrors({})
    if (signupsPaused) {
      setProblem({ kind: 'error', message: signupsPaused })
      return
    }
    setProblem(null)
    setBusy(true)
    const firstName = answers.firstName.trim()
    const lastName = answers.lastName.trim()
    const result = await signUp(answers.email.trim(), password, {
      fullName: joinName(firstName, lastName),
      ...(FEATURES.nameParts ? { firstName, lastName } : {}),
      uscfId: answers.usChess?.kind === 'player' ? answers.usChess.player.uscfId : undefined,
      returnTo: pathTo('join', null, tier),
    })
    if (result.error) {
      setProblem({ kind: 'error', message: result.error })
      setBusy(false)
      return
    }
    // Before needsEmailConfirmation: an address that already has an account also comes back with no session.
    if (result.alreadyRegistered) {
      setProblem({ kind: 'exists', email: answers.email.trim() })
      setBusy(false)
      return
    }
    if (result.needsEmailConfirmation) {
      keepPlace(pathTo('join', null, tier), answers.email)
      setBusy(false)
      onConfirmEmail()
      return
    }
    try {
      await syncMember()
    } catch {
      // The checkout reads the member as the server knows them; a failed sync shows there.
    }
    try {
      await startPayment(tier)
    } catch (err) {
      setProblem({ kind: 'error', message: err instanceof Error ? err.message : 'The payment could not start. Please try again.' })
      setBusy(false)
    }
  }

  const backToHere = pathTo('join', null, tier)
  return (
    <Column>
      <StepTop back={{ to: pathTo('join', 'password', tier) }} step="check" />
      <form onSubmit={submit} noValidate>
        <ErrorSummary errors={errors} labels={{ confirm: facts.short, age: 'Your age' }} />
        <h1 ref={ref} className="text-3xl font-bold text-ink">Check your answers</h1>
        <dl className="mt-4 border-t">
          <CheckRow label="Membership" value={`${facts.short}, $${facts.price} a year`} change={change('tier')} changeName="membership" />
          <CheckRow label="Name" value={joinName(answers.firstName, answers.lastName)} change={change('about')} changeName="name" />
          <CheckRow label="Email" value={answers.email} change={change('about')} changeName="email" />
          <CheckRow label="US Chess ID" value={usChessWords(answers.usChess)} change={change('uschess')} changeName="US Chess ID" />
          <CheckRow label="Password" value="Set" change={change('password')} changeName="password" />
        </dl>
        <TierBox tier={tier} ticked={ticked} onChange={(t) => { setTicked(t); setErrors({}) }} error={errors.confirm} />
        <TickBox id="jp-age" words={AGE_BOX} ticked={ofAge} onChange={(t) => { setOfAge(t); setErrors({}) }} error={errors.age} />
        <p className="mt-2 text-sm text-ink-muted">{AGE_LINE} <Link to="/register" className={TALL_LINK}>Create a parent account</Link></p>
        <p className="mt-6 text-base text-ink">Pressing Continue to payment makes your LCA account. {payWords(tier)}</p>
        <div role="alert">
          {problem?.kind === 'error' && <p className="mt-4 rounded-lg border-2 border-destructive px-4 py-3 text-base text-ink">{problem.message}</p>}
          {problem?.kind === 'exists' && (
            <div className="mt-4 rounded-lg border-2 border-lca-gold px-4 py-3 text-base text-ink">
              <p className="font-semibold">{problem.email} already has an account.</p>
              <p className="mt-1">Sign in to finish. Your {facts.short} membership stays picked. If you never set a password, use Forgot password to set one.</p>
              <p className="mt-2 flex flex-wrap gap-x-6">
                <Link to="/login" state={{ from: backToHere }} className={TALL_LINK}>Sign in</Link>
                <Link to="/forgot-password" className={TALL_LINK}>Forgot password</Link>
              </p>
            </div>
          )}
        </div>
        <ContinueButton busy={busy}>{busy ? 'Starting payment…' : 'Continue to payment'}</ContinueButton>
      </form>
    </Column>
  )
}

function EmailScreen({ tier, email }: { tier: MembershipTier; email: string }) {
  const ref = useStepFocus()
  usePageTitle('Check your email')
  const facts = TIER_FACTS[tier]
  return (
    <Column>
      <h1 ref={ref} className="text-3xl font-bold text-ink">Check your email</h1>
      <p className="mt-3 text-base text-ink">
        Your account is made. We sent a link to {email ? <span className="font-semibold">{email}</span> : 'your email address'}. Open it to confirm your address, then sign in.
      </p>
      <p className="mt-3 text-base text-ink">You're not a member until you pay. After confirming, come back to this page and press Sign in to pay for your {facts.short} membership, ${facts.price} a year.</p>
      <Button asChild variant="gold" className={cn('mt-8 w-full sm:w-auto', ACTION_SIZE, 'text-base')}>
        <Link to="/login" state={{ from: pathTo('join', null, tier) }}>Sign in</Link>
      </Button>
    </Column>
  )
}

function MemberCheckScreen({ tier, mode, member }: { tier: MembershipTier; mode: Mode; member: ApiMember }) {
  const ref = useStepFocus()
  const status = member.membership_status
  const renewing = status === 'active' || status === 'expired'
  const title = renewing ? 'Renew your membership' : 'Join the LCA'
  usePageTitle(title)
  const [ticked, setTicked] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const facts = TIER_FACTS[tier]
  const held = member.membership_type && member.membership_type in TIER_FACTS ? TIER_FACTS[member.membership_type as MembershipTier].short : null
  const expiry = member.membership_expiry ? formatDate(member.membership_expiry, { year: true }) : null

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (facts.confirmation && !ticked) {
      setErrors({ confirm: 'Tick the box to say this membership fits you.' })
      document.getElementById('jp-confirm')?.focus()
      return
    }
    setErrors({})
    setProblem(null)
    setBusy(true)
    try {
      await startPayment(tier)
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'The payment could not start. Please try again.')
      setBusy(false)
    }
  }

  return (
    <Column>
      <StepTop back={{ to: '/membership' }} step="check" />
      <form onSubmit={submit} noValidate>
        <ErrorSummary errors={errors} labels={{ confirm: facts.short }} />
        <h1 ref={ref} className="text-3xl font-bold text-ink">{title}</h1>
        {renewing && expiry && (
          <p className="mt-2 text-base text-ink">
            Your {held ? `${held} ` : ''}membership {status === 'active' ? 'ends' : 'ended'} {expiry}.
            {status === 'active' ? ' Renewing now adds a year on top of the time you have left.' : ''}
          </p>
        )}
        <dl className="mt-4 border-t">
          <CheckRow label="Membership" value={`${facts.short}, $${facts.price} a year`} change={pathTo(mode, 'tier', tier, 'check')} changeName="membership" />
          <CheckRow label="Name" value={member.full_name} changeName="name" />
          <CheckRow label="Email" value={member.email} changeName="email" />
          <CheckRow label="US Chess ID" value={member.uscf_id ? `Ending ${idEnding(member.uscf_id)}` : 'None yet'} changeName="US Chess ID" />
        </dl>
        <p className="mt-2 text-sm text-ink-muted">To change your name, email or US Chess ID, use <Link to="/dashboard?tab=profile" className={TALL_LINK}>My LCA</Link>.</p>
        {tier === 'family' && <p className="mt-4 text-base text-ink">Your family membership covers the children on your account. Add them in My LCA.</p>}
        <TierBox tier={tier} ticked={ticked} onChange={(t) => { setTicked(t); setErrors({}) }} error={errors.confirm} />
        <p className="mt-6 text-base text-ink">{payWords(tier)}</p>
        <div role="alert">
          {problem && <p className="mt-4 rounded-lg border-2 border-destructive px-4 py-3 text-base text-ink">{problem}</p>}
        </div>
        <ContinueButton busy={busy}>{busy ? 'Starting payment…' : 'Continue to payment'}</ContinueButton>
      </form>
      {tier === 'scholastic' && !member.guardian_id && <ForYourChild />}
    </Column>
  )
}

/** Under a parent's own Scholastic check page: the membership for each child on the account instead. */
function ForYourChild() {
  const [children, setChildren] = useState<ApiChild[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let cancelled = false
    getMyChildren()
      .then((list) => { if (!cancelled) setChildren(list) })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true }
  }, [])
  return (
    <section aria-labelledby="jp-child-h" className="mt-10 border-t pt-6">
      <h2 id="jp-child-h" className="text-xl font-bold text-ink">Buying for your child?</h2>
      <p className="mt-2 text-base text-ink">Buy it here for a child on your account. You stay signed in as yourself.</p>
      {failed && <p role="alert" className="mt-3 text-base text-destructive">Your children could not be loaded. Reload the page to try again.</p>}
      {children?.map((c) => (
        <div key={c.id} className="mt-4">
          <p className="font-semibold text-ink">{c.full_name}</p>
          <p className="text-sm text-ink-muted">{membershipWords(c)}</p>
          <ChildScholasticBuy child={c} className="mt-2" />
        </div>
      ))}
      <p className="mt-3"><Link to="/dashboard?tab=profile#family" className={TALL_LINK}>{children && children.length === 0 ? 'Add your child in My LCA' : 'Add another child in My LCA'}</Link></p>
    </section>
  )
}

// ---------------------------------------------------------------------------
// The page

function SignedInPath({ mode, tierParam, step }: { mode: Mode; tierParam: MembershipTier | null; step: JoinStep | null }) {
  const { member } = useAuth()
  const navigate = useNavigate()
  if (!member) return null
  const tier = tierParam ?? renewalTier(member)
  if (step === 'tier') {
    return <TierScreen mode={mode} tier={tier} back={{ to: pathTo(mode, null, tier) }} onPick={(t) => navigate(pathTo(mode, null, t))} />
  }
  return <MemberCheckScreen key={tier} tier={tier} mode={mode} member={member} />
}

function SignedOutJoin({ tier, step, fromCheck }: { tier: MembershipTier | null; step: JoinStep | null; fromCheck: boolean }) {
  const navigate = useNavigate()
  const [answers, setAnswers] = useState<JoinAnswers>(() => readAnswers(store()))
  // Held in memory only, and never written anywhere: a reload asks for it again.
  const [password, setPassword] = useState('')

  useEffect(() => {
    writeAnswers(store(), answers)
  }, [answers])

  // The screen after this one: the check page when the person came from it with Change, else the next question.
  const go = (from: JoinStep, t: MembershipTier) => navigate(pathTo('join', fromCheck ? 'check' : nextStep(from), t))
  // With the chooser on, the first question's Back is the Membership page, where the choice was made, as the start page's was.
  const backTo = (here: JoinStep, t: MembershipTier) => ({
    to: fromCheck
      ? pathTo('join', 'check', t)
      : here === 'about' && FEATURES.membershipChooser ? '/membership' : pathTo('join', previousStep(here), t),
  })

  if (!tier || step === 'tier') {
    return (
      <TierScreen
        mode="join"
        tier={tier}
        back={fromCheck && tier ? { to: pathTo('join', 'check', tier) } : { to: '/membership' }}
        onPick={(t) => navigate(pathTo('join', fromCheck ? 'check' : FEATURES.membershipChooser ? 'about' : 'start', t))}
      />
    )
  }
  const current: JoinStep = step ?? (FEATURES.membershipChooser ? 'about' : 'start')
  if (current === 'start') {
    return FEATURES.membershipChooser ? <Navigate to={pathTo('join', 'about', tier)} replace /> : <StartScreen tier={tier} />
  }
  if (current === 'email') return <EmailScreen tier={tier} email={answers.email} />

  // A question opened before the ones it needs goes back to the first one still to answer.
  const missing = firstUnanswered(answers, password.length > 0)
  const order: JoinStep[] = ['about', 'uschess', 'password', 'check']
  if (missing && order.indexOf(current) > order.indexOf(missing)) {
    return <Navigate to={pathTo('join', missing, tier)} replace />
  }

  switch (current) {
    case 'about':
      return <AboutScreen tier={tier} answers={answers} back={backTo('about', tier)} onSave={(a) => {
        // A new name means a new search, so a record picked for the old name is let go.
        const nameChanged = a.firstName !== answers.firstName || a.lastName !== answers.lastName
        setAnswers({ ...answers, ...a, usChess: nameChanged ? null : answers.usChess })
        navigate(pathTo('join', fromCheck && !nameChanged ? 'check' : 'uschess', tier, fromCheck && nameChanged ? 'check' : undefined))
      }} />
    case 'uschess':
      return <UsChessScreen tier={tier} answers={answers} back={backTo('uschess', tier)} onSave={(u) => { setAnswers({ ...answers, usChess: u }); go('uschess', tier) }} />
    case 'password':
      return <PasswordScreen tier={tier} password={password} back={backTo('password', tier)} onSave={(p) => { setPassword(p); go('password', tier) }} />
    case 'check':
      return <JoinCheckScreen tier={tier} answers={answers} password={password} onConfirmEmail={() => navigate(pathTo('join', 'email', tier))} />
    default:
      return <Navigate to={pathTo('join', 'start', tier)} replace />
  }
}

export function JoinPathPage({ mode }: { mode: Mode }) {
  const location = useLocation()
  const [firstKey] = useState(location.key)
  return (
    <MovedContext.Provider value={location.key !== firstKey}>
      <JoinPathScreens mode={mode} />
    </MovedContext.Provider>
  )
}

function JoinPathScreens({ mode }: { mode: Mode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  const [params] = useSearchParams()
  const tier = tierFrom(params.get('tier'))
  const rawStep = params.get('step')
  const step = isJoinStep(rawStep) ? rawStep : null
  const fromCheck = params.get('from') === 'check'

  if (loading) return <ProtectedRoute><span /></ProtectedRoute>

  if (!user) {
    // Renewing needs the account first: straight to Log in, and straight back here once signed in.
    if (mode === 'renew') return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
    return <SignedOutJoin tier={tier} step={step} fromCheck={fromCheck} />
  }
  return (
    <ProtectedRoute>
      <SignedInPath mode={mode} tierParam={tier} step={step === 'tier' ? 'tier' : null} />
    </ProtectedRoute>
  )
}

/** /join. */
export function JoinPage() {
  return <JoinPathPage mode="join" />
}

/** /renew. */
export function RenewPage() {
  return <JoinPathPage mode="renew" />
}
