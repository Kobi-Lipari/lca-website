// src/pages/ResetPasswordPage.tsx
import { useState, useEffect, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { KeyRound } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { PasswordInput } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { supabase } from '@/lib/supabase'
import { usePageTitle } from '@/hooks/usePageTitle'
import { ACTION_SIZE } from '@/lib/brand'
import { FIELD_CLASS } from '@/components/forms/formErrorRules'
import { cn } from '@/lib/utils'
import { arrivedByRecovery, forgetRecovery, noteRecovery } from '@/lib/recovery'

/** How long a signed-in visitor waits for the reset link's event before being told there was none. */
const SIGNED_IN_WAIT_MS = 1500

export function ResetPasswordPage() {
  usePageTitle('Reset password')
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [phase, setPhase] = useState<'checking' | 'ready' | 'invalid'>('checking')
  const [linkProblem, setLinkProblem] = useState<string | null>(null)

  /**
   * Establish the recovery session.
   *
   * This used to wait solely for a PASSWORD_RECOVERY event, which loses a
   * race it cannot win: the Supabase client is created when `lib/supabase`
   * is imported, and with detectSessionInUrl it consumes the recovery token
   * out of the URL right then — before React has mounted this page and
   * subscribed. When that happened the event had already fired, nothing set
   * the flag, and the member sat on "Verifying your reset link…" forever
   * with a perfectly valid link.
   *
   * So: check for a session that already exists first, keep the listener for
   * the case where the event genuinely arrives later, and fail with a real
   * message rather than hanging.
   *
   * A session alone is not enough: the form is offered only to one that came
   * from a reset link (src/lib/recovery.ts, noted as the event is raised).
   */
  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined

    // An expired or already-used link comes back as an error in the hash or
    // query rather than a session. Previously that also hung forever.
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const query = new URLSearchParams(window.location.search)
    const linkError =
      hash.get('error_description') ?? hash.get('error') ??
      query.get('error_description') ?? query.get('error')

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (cancelled) return
        if (event === 'PASSWORD_RECOVERY' && session) noteRecovery(session.user.id)
        if (session && arrivedByRecovery(session.user.id)) {
          if (timer) clearTimeout(timer)
          setPhase('ready')
        }
      },
    )

    async function establish() {
      if (linkError) {
        setLinkProblem(
          /expired/i.test(linkError)
            ? 'That reset link has expired. Request a new one below.'
            : 'That reset link is no longer valid. Request a new one below.',
        )
        setPhase('invalid')
        return
      }

      const { data: { session } } = await supabase.auth.getSession()
      if (cancelled) return
      if (session && arrivedByRecovery(session.user.id)) {
        setPhase('ready')
        return
      }

      // No reset link seen yet and no error: give the event a moment to arrive,
      // then stop pretending something is still loading.
      timer = setTimeout(() => {
        if (cancelled) return
        setLinkProblem(
          session
            ? 'This page opens from a password reset link. You can change your password on My LCA, or ask for a reset link below.'
            : "We couldn't verify that reset link. It may have expired or already been used.",
        )
        // A reset event that came in the meantime has already opened the form.
        setPhase((now) => (now === 'ready' ? now : 'invalid'))
      }, session ? SIGNED_IN_WAIT_MS : 6000)
    }

    establish()

    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
      subscription.unsubscribe()
    }
  }, [])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }

    setSubmitting(true)

    const { error: updateError } = await supabase.auth.updateUser({ password })

    if (updateError) {
      setError(updateError.message)
      setSubmitting(false)
      return
    }

    forgetRecovery()
    navigate('/dashboard', { replace: true })
  }

  return (
    <div>
      <section className="border-b-4 border-lca-gold bg-brand-navy text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
          <div className="flex items-center gap-3">
            <KeyRound className="size-8 text-lca-gold sm:size-10" />
            <div>
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Reset password
              </h1>
              <p className="mt-2 max-w-2xl text-white/80">
                Choose a new password for your LCA account.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
        <div className="mx-auto max-w-md">
          <Card>
            <CardHeader>
              <CardTitle className="text-xl text-ink">
                Choose a new password
              </CardTitle>
              <CardDescription>
                Your new password must be at least 8 characters.
              </CardDescription>
            </CardHeader>

            {phase === 'checking' ? (
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  Verifying your reset link…
                </p>
              </CardContent>
            ) : phase === 'invalid' ? (
              <CardContent>
                <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {linkProblem}
                </p>
                <p className="mt-3 text-sm text-muted-foreground">
                  Reset links are single-use and expire after a short time.{' '}
                  <Link
                    to="/forgot-password"
                    className="font-medium text-ink hover:underline"
                  >
                    Request a new link
                  </Link>
                  .
                </p>
              </CardContent>
            ) : (
              <form onSubmit={handleSubmit}>
                <CardContent className="space-y-4">
                  {error && (
                    <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                      {error}
                    </p>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="password">New password</Label>
                    <PasswordInput
                      id="password"
                      what="new password"
                      autoComplete="new-password"
                      className={FIELD_CLASS}
                      required
                      minLength={8}
                      disabled={submitting}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirmPassword">Confirm password</Label>
                    <PasswordInput
                      id="confirmPassword"
                      what="confirm password"
                      autoComplete="new-password"
                      className={FIELD_CLASS}
                      required
                      minLength={8}
                      disabled={submitting}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                  </div>
                </CardContent>

                <CardFooter className="flex flex-col gap-4">
                  <Button
                    type="submit"
                    variant="do"
                    className={cn('w-full', ACTION_SIZE)}
                    disabled={submitting}
                  >
                    {submitting ? 'Updating…' : 'Update password'}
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