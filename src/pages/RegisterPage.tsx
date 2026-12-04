// src/pages/RegisterPage.tsx
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { UserPlus } from 'lucide-react'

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
import { useAuth } from '@/contexts/auth-context'
import UscfSearchInput, { type UscfPlayerResult } from '@/areas/membership/components/UscfSearchInput'
import { FEATURES } from '@/lib/features'
import { joinName } from '@domain/members/nameParts'
import { cn } from '@/lib/utils'

const goldButtonClass =
  'bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90'

export function RegisterPage() {
  const { user, loading, signUp, syncMember } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [existingEmail, setExistingEmail] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [uscfIdTyped, setUscfIdTyped] = useState(false)
  const [uscfPlayer, setUscfPlayer] = useState<UscfPlayerResult | null>(null)

  if (!loading && user) {
    return <Navigate to="/dashboard" replace />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSuccess(null)
    setExistingEmail(null)
    setSubmitting(true)

    const formData = new FormData(event.currentTarget)
    // With nameParts on, the name is asked for in two parts, and the one line is made from them.
    const firstName = FEATURES.nameParts ? String(formData.get('firstName') ?? '').trim() : ''
    const lastName = FEATURES.nameParts ? String(formData.get('lastName') ?? '').trim() : ''
    const name = FEATURES.nameParts ? joinName(firstName, lastName) : (formData.get('name') as string)
    const email = formData.get('email') as string
    const password = formData.get('password') as string
    const confirmPassword = formData.get('confirmPassword') as string

    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      setSubmitting(false)
      return
    }

    if (uscfIdTyped && !uscfPlayer) {
      setError('Please select a valid US Chess record from the search results, or clear the USCF ID field.')
      setSubmitting(false)
      return
    }

    const { error: signUpError, needsEmailConfirmation, alreadyRegistered } =
      await signUp(email, password, {
        fullName: name,
        ...(FEATURES.nameParts ? { firstName, lastName } : {}),
        uscfId: uscfPlayer?.uscfId,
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
      setSuccess(
        'Account created! Check your email to confirm your address, then log in.',
      )
      setSubmitting(false)
      return
    }

    try {
      await syncMember()
    } catch {
      // Continue even if D1 sync fails
    }

    navigate('/dashboard', { replace: true })
  }

  return (
    <div>
      <section className="border-b-4 border-lca-gold bg-brand-navy text-white">
        <div className="mx-auto max-w-6xl px-6 py-12">
          <div className="flex items-center gap-3">
            <UserPlus className="size-8 text-lca-gold sm:size-10" />
            <div>
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Create Account
              </h1>
              <p className="mt-2 max-w-2xl text-white/80">
                Join the Louisiana Chess Association to register for tournaments,
                manage your membership, and connect with clubs statewide.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-12">
        <div className="mx-auto max-w-md">
          <Card>
            <CardHeader>
              <CardTitle className="text-xl text-ink">
                Member Registration
              </CardTitle>
              <CardDescription>
                Create your LCA account. You can add or purchase membership
                after signing up.
              </CardDescription>
            </CardHeader>

            <form onSubmit={handleSubmit}>
              <CardContent className="space-y-4">
                {error && (
                  <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {error}
                  </p>
                )}
                {success && (
                  <p className="rounded-lg border border-ok-200 bg-ok-50 px-3 py-2 text-sm text-ok">
                    {success}
                  </p>
                )}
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
                        <Button asChild size="sm" className={cn('min-h-11', goldButtonClass)}>
                          <Link to="/forgot-password">Forgot password</Link>
                        </Button>
                        <Button asChild size="sm" variant="outline" className="min-h-11">
                          <Link to="/login">Log in</Link>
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
                      <Button asChild size="sm" className={cn('min-h-11', goldButtonClass)}>
                        <Link to="/login">Log in</Link>
                      </Button>
                      <Button asChild size="sm" variant="outline" className="min-h-11">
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
                      <Input id="firstName" name="firstName" type="text" autoComplete="given-name" maxLength={100} required disabled={submitting} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="lastName">Last name</Label>
                      <Input id="lastName" name="lastName" type="text" autoComplete="family-name" maxLength={100} required disabled={submitting} />
                    </div>
                  </fieldset>
                ) : (
                  <div className="space-y-2">
                    <Label htmlFor="name">Full Name</Label>
                    <Input
                      id="name"
                      name="name"
                      type="text"
                      placeholder="Jane Doe"
                      autoComplete="name"
                      required
                      disabled={submitting}
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    placeholder="you@example.com"
                    autoComplete="email"
                    required
                    disabled={submitting}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    name="password"
                    type="password"
                    placeholder="••••••••"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    disabled={submitting}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">Confirm Password</Label>
                  <Input
                    id="confirmPassword"
                    name="confirmPassword"
                    type="password"
                    placeholder="••••••••"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    disabled={submitting}
                  />
                </div>

                <UscfSearchInput
                  onSelect={(player) => setUscfPlayer(player)}
                  onIdInput={(hasInput) => setUscfIdTyped(hasInput)}
                  initialUscfId=""
                />

                {uscfPlayer && (
                  <p className="text-xs text-muted-foreground">
                    Rating {uscfPlayer.rating ?? 'unrated'} will be saved to
                    your profile automatically.
                  </p>
                )}
              </CardContent>

              <CardFooter className="flex flex-col gap-4">
                <Button
                  type="submit"
                  className={cn('w-full', goldButtonClass)}
                  disabled={submitting}
                >
                  {submitting ? 'Creating account...' : 'Create Account'}
                </Button>

                <p className="text-center text-sm text-muted-foreground">
                  Already have an account?{' '}
                  <Link
                    to="/login"
                    className="font-medium text-ink hover:underline"
                  >
                    Log in
                  </Link>
                </p>
              </CardFooter>
            </form>
          </Card>
        </div>
      </section>
    </div>
  )
}