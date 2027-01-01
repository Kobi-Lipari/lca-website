// src/pages/RegisterPage.tsx
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'

import { PageHero } from '@/components/PageHero'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES } from '@/lib/pageNames'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input, PasswordInput } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/contexts/auth-context'
import UscfSearchInput, { type UscfPlayerResult } from '@/areas/membership/components/UscfSearchInput'
import { FEATURES } from '@/lib/features'
import { useSignupsPaused } from '@/lib/siteSettings'
import { USCHESS_JOIN_URL } from '@/areas/membership/usChess'
import { AGE_BOX, AGE_LINE, AGE_PROBLEM } from '@/areas/membership/joinPath'
import { joinName } from '@domain/members/nameParts'
import { ACTION_SIZE, TEXT_LINK } from '@/lib/brand'
import { ErrorSummary, FieldError, SendFailure } from '@/components/forms/formErrors'
import { FIELD_CLASS, errorId, PRIMARY_BUTTON, focusField, invalidProps, isEmailAddress, type FieldProblem } from '@/components/forms/formErrorRules'
import { cn } from '@/lib/utils'
import { keepPlace, returnPath } from '@/components/auth/profileStep'

export function RegisterPage() {
  usePageMeta('register')
  const { user, loading, signUp, syncMember } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  // The page the person was on their way to (an event's Register, a page that needs a sign-in), handed on by Log in.
  const goTo = returnPath((location.state as { from?: unknown } | null)?.from)
  // The event a visitor was registering for, when its page sent them by way of Log in.
  const eventName = (location.state as { eventName?: string } | null)?.eventName
  const [error, setError] = useState<string | null>(null)
  // New sign-ups paused on Admin (sitePauses): the page says so and makes no account.
  const signupsPaused = useSignupsPaused()
  // Set once the account is made and waits on its email: the address the link went to.
  const [confirmSentTo, setConfirmSentTo] = useState<string | null>(null)
  const sentHeading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!confirmSentTo) return
    sentHeading.current?.focus()
    sentHeading.current?.scrollIntoView?.({ block: 'center' })
  }, [confirmSentTo])
  const [existingEmail, setExistingEmail] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  // What is wrong with the fields, in words, shown under each and in a summary; the focus goes to the first.
  const [problems, setProblems] = useState<FieldProblem[]>([])
  const [uscfIdTyped, setUscfIdTyped] = useState(false)
  const [uscfPlayer, setUscfPlayer] = useState<UscfPlayerResult | null>(null)
  // The name as typed above, for the US Chess search's name boxes.
  const [typedName, setTypedName] = useState({ first: '', last: '' })

  if (!loading && user) {
    return <Navigate to={goTo} replace />
  }

  /** A change to a field clears what was said about it. */
  function clearProblem(field: string) {
    setProblems((now) => (now.some((p) => p.field === field) ? now.filter((p) => p.field !== field) : now))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setExistingEmail(null)

    const formData = new FormData(event.currentTarget)
    // With nameParts on, the name is asked for in two parts, and the one line is made from them.
    const firstName = FEATURES.nameParts ? String(formData.get('firstName') ?? '').trim() : ''
    const lastName = FEATURES.nameParts ? String(formData.get('lastName') ?? '').trim() : ''
    const name = FEATURES.nameParts ? joinName(firstName, lastName) : (formData.get('name') as string)
    const email = formData.get('email') as string
    const password = formData.get('password') as string
    const confirmPassword = formData.get('confirmPassword') as string

    // The same rules the form has always had, now said in words under each field: the name, email and both passwords
    // filled (six characters at least), the passwords alike, and a US Chess ID that is typed found in the search.
    const found: FieldProblem[] = []
    if (FEATURES.nameParts) {
      if (String(formData.get('firstName') ?? '') === '') found.push({ field: 'firstName', words: 'Enter your first name.' })
      if (String(formData.get('lastName') ?? '') === '') found.push({ field: 'lastName', words: 'Enter your last name.' })
    } else if (name === '') found.push({ field: 'name', words: 'Enter your full name.' })
    if (email === '') found.push({ field: 'email', words: 'Enter your email address.' })
    else if (!isEmailAddress(email)) found.push({ field: 'email', words: 'Enter an email address like name@example.com.' })
    if (password === '') found.push({ field: 'password', words: 'Enter a password.' })
    else if (password.length < 8) found.push({ field: 'password', words: 'Use at least 8 characters.' })
    if (confirmPassword === '') found.push({ field: 'confirmPassword', words: 'Enter the password again.' })
    else if (confirmPassword.length < 8) found.push({ field: 'confirmPassword', words: 'Use at least 8 characters.' })
    else if (password !== confirmPassword) found.push({ field: 'confirmPassword', words: 'Passwords do not match.' })
    if (uscfIdTyped && !uscfPlayer) {
      found.push({ field: 'uscf-record', words: 'Please select a valid US Chess record from the search results, or clear the US Chess ID field.' })
    }
    if (formData.get('ofAge') === null) found.push({ field: 'ofAge', words: AGE_PROBLEM })
    setProblems(found)
    if (found.length > 0) {
      focusField(found[0].field)
      return
    }
    if (signupsPaused) {
      setError(signupsPaused)
      return
    }
    setSubmitting(true)

    const { error: signUpError, needsEmailConfirmation, alreadyRegistered } =
      await signUp(email, password, {
        fullName: name,
        ...(FEATURES.nameParts ? { firstName, lastName } : {}),
        uscfId: uscfPlayer?.uscfId,
        ...(goTo === '/dashboard' ? {} : { returnTo: goTo }),
      })

    if (signUpError) {
      setError(signUpError)
      setSubmitting(false)
      return
    }

    // Checked before needsEmailConfirmation: the already-registered decoy also
    // comes back without a session, so testing that first would send them off
    // to wait for a confirmation email that was never sent.
    if (alreadyRegistered) {
      setExistingEmail(email)
      setSubmitting(false)
      return
    }

    if (needsEmailConfirmation) {
      if (goTo !== '/dashboard') keepPlace(goTo, email)
      setConfirmSentTo(email)
      setSubmitting(false)
      return
    }

    try {
      await syncMember()
    } catch {
      // Continue even if D1 sync fails
    }

    navigate(goTo, { replace: true })
  }

  return (
    <div>
      <PageHero
        title={PAGES.register.name}
        subtitle="Create a free account to register for tournaments, manage your membership, and connect with clubs statewide."
      />

      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
        <div className="mx-auto max-w-md">
          {confirmSentTo ? (
          <Card>
            <CardContent className="space-y-3 py-6">
              <h2 ref={sentHeading} tabIndex={-1} className="text-2xl font-bold text-ink outline-none">Check your email</h2>
              <p className="text-base text-ink">Your account is made. We sent a link to <span className="break-all font-semibold">{confirmSentTo}</span>.</p>
              <p className="text-base text-ink">Open it to confirm your address, then log in.</p>
              <Button asChild className={cn('w-full', ACTION_SIZE, PRIMARY_BUTTON)}>
                <Link to="/login" state={location.state}>Log in</Link>
              </Button>
            </CardContent>
          </Card>
          ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-xl text-ink">
                Member registration
              </CardTitle>
              <CardDescription>
                {eventName
                  ? `Create your LCA account to register for ${eventName}.`
                  : 'Create your LCA account. You can add or purchase membership after signing up.'}
                {' '}An account is free and is not an LCA membership.{' '}
                <Link to={FEATURES.joinPath ? '/join' : '/membership'} className={TEXT_LINK}>Join LCA</Link>
              </CardDescription>
            </CardHeader>

            <form noValidate onSubmit={handleSubmit}>
              <CardContent className="space-y-4">
                {signupsPaused && <p role="status" className="rounded-md bg-warn-100 px-3 py-2 text-sm text-warn-800">{signupsPaused}</p>}
                <ErrorSummary problems={problems} />
                {/* With memberImport on, a live region that is on the page before the words come, so they are read out. */}
                {FEATURES.memberImport && (
                  <div role="status">
                    {existingEmail && (
                    <div className="rounded-lg border border-lca-gold/50 bg-lca-gold/10 px-3 py-3 text-sm">
                      <p className="font-medium text-ink">
                        This address already has an account.
                      </p>
                      <p className="mt-1 text-muted-foreground">
                        To set your password, use Forgot password. A link is
                        sent to this address.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button asChild className={cn(ACTION_SIZE, PRIMARY_BUTTON)}>
                          <Link to="/forgot-password">Forgot password</Link>
                        </Button>
                        <Button asChild variant="outline" className={ACTION_SIZE}>
                          <Link to="/login" state={location.state}>Log in</Link>
                        </Button>
                      </div>
                    </div>
                    )}
                  </div>
                )}
                {existingEmail && !FEATURES.memberImport && (
                  <div className="rounded-lg border border-lca-gold/50 bg-lca-gold/10 px-3 py-3 text-sm">
                    <p className="font-medium text-ink">
                      You already have an account
                    </p>
                    <p className="mt-1 text-muted-foreground">
                      <strong>{existingEmail}</strong> is already registered, so no
                      confirmation email was sent. Log in with your existing
                      password, or reset it if you don't remember it.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button asChild className={cn(ACTION_SIZE, PRIMARY_BUTTON)}>
                        <Link to="/login" state={location.state}>Log in</Link>
                      </Button>
                      <Button asChild variant="outline" className={ACTION_SIZE}>
                        <Link to="/forgot-password">Reset password</Link>
                      </Button>
                    </div>
                  </div>
                )}

                {FEATURES.nameParts ? (
                  <fieldset className="grid gap-4 sm:grid-cols-2">
                    <legend className="mb-2 text-sm font-medium sm:col-span-2">Your name</legend>
                    <div className="space-y-2">
                      <Label htmlFor="firstName">First name</Label>
                      <Input id="firstName" name="firstName" type="text" className={FIELD_CLASS} autoComplete="given-name" maxLength={100} disabled={submitting} onChange={(e) => { clearProblem('firstName'); const first = e.target.value; setTypedName((n) => ({ ...n, first })) }} {...invalidProps(problems, 'firstName')} />
                      <FieldError field="firstName" problems={problems} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="lastName">Last name</Label>
                      <Input id="lastName" name="lastName" type="text" className={FIELD_CLASS} autoComplete="family-name" maxLength={100} disabled={submitting} onChange={(e) => { clearProblem('lastName'); const last = e.target.value; setTypedName((n) => ({ ...n, last })) }} {...invalidProps(problems, 'lastName')} />
                      <FieldError field="lastName" problems={problems} />
                    </div>
                  </fieldset>
                ) : (
                  <div className="space-y-2">
                    <Label htmlFor="name">Full name</Label>
                    <Input
                      id="name"
                      name="name"
                      type="text"
                      className={FIELD_CLASS}
                      placeholder="Jane Doe"
                      autoComplete="name"
                      disabled={submitting}
                      onChange={(e) => {
                        clearProblem('name')
                        const words = e.target.value.trim().split(/\s+/)
                        setTypedName(words.length > 1 ? { first: words[0], last: words[words.length - 1] } : { first: '', last: words[0] })
                      }}
                      {...invalidProps(problems, 'name')}
                    />
                    <FieldError field="name" problems={problems} />
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    className={FIELD_CLASS}
                    placeholder="you@example.com"
                    autoComplete="email"
                    disabled={submitting}
                    onChange={() => clearProblem('email')}
                    {...invalidProps(problems, 'email')}
                  />
                  <FieldError field="email" problems={problems} />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <PasswordInput
                    id="password"
                    name="password"
                    what="password"
                    className={FIELD_CLASS}
                    autoComplete="new-password"
                    disabled={submitting}
                    onChange={() => clearProblem('password')}
                    {...invalidProps(problems, 'password')}
                    aria-describedby={problems.some((p) => p.field === 'password') ? `password-rule ${errorId('password')}` : 'password-rule'}
                  />
                  <p id="password-rule" className="text-sm text-muted-foreground">At least 8 characters.</p>
                  <FieldError field="password" problems={problems} />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">Confirm password</Label>
                  <PasswordInput
                    id="confirmPassword"
                    name="confirmPassword"
                    what="confirm password"
                    className={FIELD_CLASS}
                    autoComplete="new-password"
                    disabled={submitting}
                    onChange={() => clearProblem('confirmPassword')}
                    {...invalidProps(problems, 'confirmPassword')}
                  />
                  <FieldError field="confirmPassword" problems={problems} />
                </div>

                <div id="uscf-record" tabIndex={-1} className="rounded-md outline-none focus-visible:ring-3 focus-visible:ring-focus" aria-describedby={problems.some((p) => p.field === 'uscf-record') ? errorId('uscf-record') : undefined}>
                  <UscfSearchInput
                    onSelect={(player) => { clearProblem('uscf-record'); setUscfPlayer(player) }}
                    onIdInput={(hasInput) => { clearProblem('uscf-record'); setUscfIdTyped(hasInput) }}
                    initialUscfId=""
                    suggestedFirstName={typedName.first}
                    suggestedLastName={typedName.last}
                  />
                  <FieldError field="uscf-record" problems={problems} />
                  <p className="mt-2 text-sm text-muted-foreground">
                    A <a href="/glossary#us-chess-id" target="_blank" rel="noopener" className={TEXT_LINK}>US Chess ID</a> is the number
                    US Chess gives each member. To get one,{' '}
                    <a href={USCHESS_JOIN_URL} target="_blank" rel="noopener noreferrer" className={TEXT_LINK}>join US Chess</a>. Both links open in a new tab.
                  </p>
                </div>


                {uscfPlayer && (
                  <p className="text-xs text-muted-foreground">
                    Rating {uscfPlayer.rating ?? 'unrated'} will be saved to
                    your profile automatically.
                  </p>
                )}

                <div className="space-y-1">
                  <label htmlFor="ofAge" className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium text-ink">
                    <input id="ofAge" name="ofAge" type="checkbox" className="size-6 shrink-0 accent-ink" disabled={submitting} onChange={() => clearProblem('ofAge')} {...invalidProps(problems, 'ofAge')} />
                    {AGE_BOX}
                  </label>
                  <FieldError field="ofAge" problems={problems} />
                  <p className="text-sm text-muted-foreground">{AGE_LINE}</p>
                </div>
              </CardContent>

              <CardFooter className="flex flex-col gap-4">
                {/* Above the button, so a refusal is in sight wherever the button is, and read out when it comes. */}
                <SendFailure className="w-full">{error}</SendFailure>
                <Button
                  type="submit"
                  className={cn('w-full', ACTION_SIZE, PRIMARY_BUTTON)}
                  disabled={submitting}
                >
                  {submitting ? 'Creating account…' : 'Create account'}
                </Button>

                <p className="text-center text-sm text-muted-foreground">
                  Already have an account?{' '}
                  <Link
                    to="/login"
                    state={location.state}
                    className={TEXT_LINK}
                  >
                    Log in
                  </Link>
                </p>
              </CardFooter>
            </form>
          </Card>
          )}
        </div>
      </section>
    </div>
  )
}