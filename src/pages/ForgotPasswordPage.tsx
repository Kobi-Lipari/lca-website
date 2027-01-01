// src/pages/ForgotPasswordPage.tsx
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { FEATURES } from '@/lib/features'
import { supabase } from '@/lib/supabase'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES } from '@/lib/pageNames'
import { ACTION_SIZE, TEXT_LINK } from '@/lib/brand'
import { FIELD_CLASS } from '@/components/forms/formErrorRules'
import { cn } from '@/lib/utils'

/**
 * What the page says when the sign-in service refuses because too many reset emails were asked for lately. The same
 * refusal comes for the hourly cap and for the short wait between two emails to one address, so it names no time.
 */
const RATE_LIMITED = 'Too many requests just now. Try again later.'

/** True for the sign-in service's refusal of one more email for now: a 429, or a code that names a rate limit. */
function isRateLimited(error: { status?: number; code?: string }): boolean {
  return error.status === 429 || /rate_limit/.test(error.code ?? '')
}

export function ForgotPasswordPage() {
  usePageMeta('forgotPassword')
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setError(null)

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(
      email.trim(),
      { redirectTo: `${window.location.origin}/reset-password` },
    )

    if (resetError) {
      // With memberImport on, people with an account made ahead set their first password here, and the sign-in
      // service's hourly cap on these emails is low: its refusal is said in words, never its own message.
      setError(FEATURES.memberImport && isRateLimited(resetError) ? RATE_LIMITED : resetError.message)
      setSubmitting(false)
      return
    }

    setSent(true)
    setSubmitting(false)
  }

  return (
    <div>
      <section className="border-b-4 border-lca-gold bg-brand-navy text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
          <div className="flex items-center gap-3">
            <KeyRound className="size-8 text-lca-gold sm:size-10" />
            <div>
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                {PAGES.forgotPassword.name}
              </h1>
              <p className="mt-2 max-w-2xl text-white/80">
                {FEATURES.memberImport
                  ? 'Enter your email. A link to set or reset your password is sent to it.'
                  : "Enter your email and we'll send you a link to reset your password."}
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
                Reset your password
              </CardTitle>
              <CardDescription>
                {FEATURES.memberImport
                  ? 'A reset link is sent to your email address.'
                  : "We'll send a reset link to your email address."}
              </CardDescription>
            </CardHeader>

            {sent ? (
              <CardContent className="space-y-4">
                <div className="rounded-lg border border-ok-200 bg-ok-50 px-4 py-4">
                  <p className="text-sm font-medium text-ok">
                    Check your email
                  </p>
                  <p className="mt-1 text-sm text-ok-700">
                    If an account exists for <strong>{email}</strong>, you'll
                    receive a password reset link shortly.
                  </p>
                </div>
                <p className="text-center text-sm text-muted-foreground">
                  Wrong address?{' '}
                  <button type="button" className={cn(TEXT_LINK, 'inline-flex min-h-11 items-center')} onClick={() => setSent(false)}>
                    Use a different email
                  </button>
                </p>
                <p className="text-center text-sm text-muted-foreground">
                  <Link
                    to="/login"
                    className={TEXT_LINK}
                  >
                    Back to log in
                  </Link>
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
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="you@example.com"
                      autoComplete="email"
                      className={FIELD_CLASS}
                      required
                      disabled={submitting}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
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
                    {submitting ? 'Sending…' : 'Send reset link'}
                  </Button>
                  <p className="text-center text-sm text-muted-foreground">
                    Remember your password?{' '}
                    <Link
                      to="/login"
                      className={TEXT_LINK}
                    >
                      Log in
                    </Link>
                  </p>
                </CardFooter>
              </form>
            )}
          </Card>
        </div>
      </section>
    </div>
  )
}