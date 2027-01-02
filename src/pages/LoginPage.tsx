// src/pages/LoginPage.tsx
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'

import { PageHero } from '@/components/PageHero'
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
import { listTotpFactors, needsChallenge, verifyTotpCode } from '@/lib/mfa'
import { FEATURES } from '@/lib/features'
import { ACTION_SIZE } from '@/lib/brand'
import { ErrorSummary, FieldError, SendFailure } from '@/components/forms/formErrors'
import { FIELD_CLASS, PRIMARY_BUTTON, focusField, invalidProps, isEmailAddress, type FieldProblem } from '@/components/forms/formErrorRules'
import { cn } from '@/lib/utils'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES } from '@/lib/pageNames'
import { forgetPlace, keptPlace } from '@/components/auth/profileStep'

export function LoginPage() {
  usePageMeta('login')
  const { user, loading, signIn, syncMember, refreshAssurance } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [error, setError] = useState<string | null>(null)
  /** Set while the error shown is the sign-in's own refusal of the address and password, not a refused code. */
  const [passwordRefused, setPasswordRefused] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  // A refusal takes the focus, so it is read and seen wherever the person was.
  const refusal = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (error) refusal.current?.focus()
  }, [error])
  // What is wrong with the fields, in words, shown under each and in a summary; the focus goes to the first.
  const [problems, setProblems] = useState<FieldProblem[]>([])
  /** Set once the password is accepted but a second factor is still owed. */
  const [challengeFactorId, setChallengeFactorId] = useState<string | null>(null)
  const [code, setCode] = useState('')

  // One card with no page header over it (switch centeredForms): its title is the page's h1, and only the button says Log in.
  const centered = FEATURES.centeredForms

  // The page handed on, else the one a new account was on its way to before it confirmed its email.
  const [typedEmail, setTypedEmail] = useState('')
  const keptFor = (email: string) => ((location.state as { from?: string } | null)?.from ? null : keptPlace(email))
  const redirectTo = keptFor(user?.email ?? typedEmail) ?? (location.state as { from?: string } | null)?.from ?? '/dashboard'

  // The event a visitor was registering for, when its page sent them here.
  const eventName = (location.state as { eventName?: string } | null)?.eventName

  // Two things have to be true before it is safe to redirect away.
  //
  // A password-only session already has a `user`, so redirecting on that
  // alone would skip straight past the code prompt. `submitting` closes a
  // race that made the prompt unreachable entirely: signInWithPassword
  // establishes the aal1 session, which fires onAuthStateChange, which sets
  // `user` and re-renders this page — all while handleSubmit is still
  // awaiting the challenge check. Without the `submitting` guard that
  // re-render redirected to the dashboard mid-flight, leaving the member
  // signed in at aal1 with no way to ever answer the challenge.
  if (!loading && user && !challengeFactorId && !submitting) {
    return <Navigate to={redirectTo} replace />
  }

  /** A change to a field clears what was said about it. */
  function clearProblem(field: string) {
    setProblems((now) => (now.some((p) => p.field === field) ? now.filter((p) => p.field !== field) : now))
  }

  /** Says what is wrong with the fields and moves the focus to the first; true when there is nothing wrong. */
  function fieldsAreFine(found: FieldProblem[]): boolean {
    setProblems(found)
    if (found.length === 0) return true
    setError(null)
    setPasswordRefused(false)
    focusField(found[0].field)
    return false
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const email = formData.get('email') as string
    const password = formData.get('password') as string

    // The same two rules the form has always had (both fields filled, the email an address), now said in words.
    const found: FieldProblem[] = []
    if (email === '') found.push({ field: 'email', words: 'Enter your email address.' })
    else if (!isEmailAddress(email)) found.push({ field: 'email', words: 'Enter an email address like name@example.com.' })
    if (password === '') found.push({ field: 'password', words: 'Enter your password.' })
    if (!fieldsAreFine(found)) return

    setError(null)
    setPasswordRefused(false)
    setTypedEmail(email)
    setSubmitting(true)

    const { error: signInError } = await signIn(email, password)

    if (signInError) {
      setError(signInError)
      setPasswordRefused(true)
      setSubmitting(false)
      return
    }

    // With a verified factor the session is only aal1 until a code is
    // accepted, so stop and ask rather than landing them somewhere that
    // will refuse them.
    try {
      if (await needsChallenge()) {
        const verified = (await listTotpFactors()).find(
          (f) => f.status === 'verified',
        )
        if (verified) {
          setChallengeFactorId(verified.id)
          setSubmitting(false)
          return
        }
      }
    } catch {
      // If the check itself fails, carry on: the server still refuses
      // anything that genuinely needs aal2.
    }

    await finishLogin(email)
  }

  async function finishLogin(email: string) {
    try {
      await syncMember()
    } catch {
      // Continue even if D1 sync fails
    }
    const to = keptFor(email) ?? (location.state as { from?: string } | null)?.from ?? '/dashboard'
    // A kept join page stays for the membership it names, until a payment starts.
    if (!to.startsWith('/join')) forgetPlace()
    navigate(to, { replace: true })
  }

  async function handleChallenge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!challengeFactorId) return
    if (!fieldsAreFine(code === '' ? [{ field: 'totp', words: 'Enter the six-digit code.' }] : [])) return
    setError(null)
    setSubmitting(true)
    try {
      await verifyTotpCode(challengeFactorId, code)
      await refreshAssurance()
      await finishLogin(typedEmail)
    } catch {
      setError('That code was not accepted. Codes change every 30 seconds, so try the current one.')
      setSubmitting(false)
    }
  }

  return (
    <div>
      {!centered && (
      <PageHero
        title={PAGES.login.name}
        subtitle="Access your LCA member account to register for tournaments, manage your membership, and view your history."
      />
      )}

      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
        <div className="mx-auto max-w-md">
          <Card>
            <CardHeader>
              {centered ? (
                <h1 className="text-2xl font-bold tracking-tight text-ink">{challengeFactorId ? 'Enter your code' : 'Welcome back'}</h1>
              ) : (
              <CardTitle className="text-xl text-ink">
                {challengeFactorId ? 'Enter your code' : PAGES.login.name}
              </CardTitle>
              )}
              <CardDescription>
                {challengeFactorId
                  ? 'Open your authenticator app and enter the six-digit code for LCA.'
                  : FEATURES.joinPath && /^\/renew(\?|$)/.test(redirectTo)
                    ? "Log in to renew your membership. You'll come straight back to pay."
                    : FEATURES.joinPath && /^\/join(\?|$)/.test(redirectTo)
                      ? "Sign in to finish your membership. You'll come straight back to pay."
                      : eventName
                      ? `Log in to register for ${eventName}. You'll come straight back.`
                      : 'Enter your email and password to sign in to your account.'}
              </CardDescription>
            </CardHeader>

            {challengeFactorId ? (
              <form noValidate onSubmit={handleChallenge}>
                <CardContent className="space-y-4">
                  <ErrorSummary problems={problems} />
                  <div className="space-y-2">
                    <Label htmlFor="totp">Six-digit code</Label>
                    <Input
                      id="totp"
                      className={FIELD_CLASS}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      placeholder="123456"
                      autoFocus
                      disabled={submitting}
                      value={code}
                      onChange={(e) => { clearProblem('totp'); setCode(e.target.value) }}
                      {...invalidProps(problems, 'totp')}
                    />
                    <FieldError field="totp" problems={problems} />
                  </div>
                  {/* Just above the button, so a refused code is in sight wherever the button is, and read out when it comes. */}
                  <SendFailure>{error && <span ref={refusal} tabIndex={-1} className="block">{error}</span>}</SendFailure>
                </CardContent>
                <CardFooter className="flex flex-col gap-4">
                  <Button
                    type="submit"
                    className={cn('w-full', ACTION_SIZE, PRIMARY_BUTTON)}
                    disabled={submitting}
                  >
                    {submitting ? 'Checking…' : 'Verify'}
                  </Button>
                  <p className="text-center text-xs text-muted-foreground">
                    Lost access to your authenticator? Contact the webmaster to
                    have it reset.
                  </p>
                </CardFooter>
              </form>
            ) : (
            <form noValidate onSubmit={handleSubmit}>
              <CardContent className="space-y-4">
                <ErrorSummary problems={problems} />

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
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password">Password</Label>
                    <Link
                      to="/forgot-password"
                      className="inline-flex min-h-11 items-center text-xs text-ink hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <PasswordInput
                    id="password"
                    name="password"
                    className={FIELD_CLASS}
                    autoComplete="current-password"
                    disabled={submitting}
                    onChange={() => clearProblem('password')}
                    {...invalidProps(problems, 'password')}
                  />
                  <FieldError field="password" problems={problems} />
                </div>

                {/* Just above the button, so a refusal is in sight wherever the button is, and read out when it comes. With memberImport on, the refusal and the line on a first password are read out together. */}
                <SendFailure>
                  {error && (
                    <>
                      <span ref={refusal} tabIndex={-1} className="block rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2">{error}</span>
                      {FEATURES.memberImport && passwordRefused && (
                        <span className="mt-2 block font-normal text-muted-foreground">
                          No password yet? Use Forgot password to set one.
                        </span>
                      )}
                    </>
                  )}
                </SendFailure>
              </CardContent>

              <CardFooter className="flex flex-col gap-4">
                <Button
                  type="submit"
                  className={cn('w-full', ACTION_SIZE, PRIMARY_BUTTON)}
                  disabled={submitting}
                >
                  {submitting ? 'Logging in…' : 'Log in'}
                </Button>

                <p className="text-center text-sm text-muted-foreground">Don&apos;t have an account?</p>
                <Button asChild variant="outline" className={cn('-mt-2 w-full', ACTION_SIZE)}>
                  <Link to="/register" state={location.state}>
                    Create one
                  </Link>
                </Button>
              </CardFooter>
            </form>
            )}
          </Card>
        </div>
      </section>
    </div>
  )
}