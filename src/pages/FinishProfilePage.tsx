// src/pages/FinishProfilePage.tsx
//
// "Finish your profile" (decision 103): the first sign-in of an account Admin's
// "Add past members" made ahead, which still carries the placeholder name. The
// route guards send such a person here from any protected page, with that
// page in state.from; this page asks for their name and, if they like, their
// US Chess ID, saves through PATCH /api/me, reads the member again and goes
// back to that page or the dashboard. Anyone who does not need the step is
// sent on at once. Drawn only with memberImport on.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { UserCheck } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/contexts/auth-context'
import UscfSearchInput, { type UscfPlayerResult } from '@/areas/membership/components/UscfSearchInput'
import { profileStep, returnPath } from '@/components/auth/profileStep'
import { updateMe } from '@/lib/api'
import { PAST_MEMBER_NAME } from '@domain/members/pastMember'
import { joinName } from '@domain/members/nameParts'
import { FEATURES } from '@/lib/features'
import { usePageTitle } from '@/hooks/usePageTitle'
import { cn } from '@/lib/utils'

const goldButtonClass = 'bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90'

/** The longest name the server takes, as validateFullName reads it. */
const MAX_NAME = 100

export function FinishProfilePage() {
  usePageTitle('Finish your profile')
  const { member, memberLoading, impersonating, refreshMember, signOut } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const heading = useRef<HTMLHeadingElement>(null)
  const [name, setName] = useState('')
  // With nameParts on, the name is asked for in two parts.
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [uscfIdTyped, setUscfIdTyped] = useState(false)
  const [uscfPlayer, setUscfPlayer] = useState<UscfPlayerResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  /** Set once the name is saved and the member read again, so the page sends the person on whatever the record says. */
  const [saved, setSaved] = useState(false)

  /** Whether the error shown is about the name, so the name box is marked and described by it. */
  const nameError = !!error && !error.startsWith('Select a US Chess record')
  const back = returnPath((location.state as { from?: unknown } | null)?.from)
  const step = profileStep({ member, memberLoading, impersonating })

  // The focus goes to the heading once the form is drawn, which on a page loaded directly is after the member arrives.
  useEffect(() => {
    if (step === 'finish') heading.current?.focus()
  }, [step])

  if (saved) return <Navigate to={back} replace />
  if (step === 'wait') {
    return (
      <div className="mx-auto flex max-w-6xl items-center justify-center px-4 sm:px-6 py-24">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    )
  }
  // Anyone who does not need the step goes on to where they were going.
  if (step === 'go-on') return <Navigate to={back} replace />

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const fullName = FEATURES.nameParts ? joinName(firstName, lastName) : name.trim()
    if (FEATURES.nameParts && !firstName.trim()) {
      setError('Enter your first name.')
      return
    }
    if (FEATURES.nameParts && !lastName.trim()) {
      setError('Enter your last name.')
      return
    }
    if (!fullName) {
      setError('Enter your name.')
      return
    }
    if (fullName.length > MAX_NAME) {
      setError(`Your name can be at most ${MAX_NAME} characters.`)
      return
    }
    if (fullName === PAST_MEMBER_NAME) {
      setError('Enter your name.')
      return
    }
    if (uscfIdTyped && !uscfPlayer) {
      setError('Select a US Chess record from the search results, or clear the US Chess ID box.')
      return
    }
    setSaving(true)
    try {
      const named = FEATURES.nameParts ? { firstName: firstName.trim(), lastName: lastName.trim() } : { fullName }
      await updateMe({ ...named, ...(uscfPlayer ? { uscfId: uscfPlayer.uscfId } : {}) })
      await refreshMember()
      setSaved(true)
      navigate(back, { replace: true })
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Your name could not be saved. Try again.')
      setSaving(false)
    }
  }

  return (
    <div>
      <section className="border-b-4 border-lca-gold bg-brand-navy text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
          <div className="flex items-center gap-3">
            <UserCheck className="size-8 text-white sm:size-10" aria-hidden="true" />
            <div>
              <h1 ref={heading} tabIndex={-1} className="text-3xl font-bold tracking-tight outline-none sm:text-4xl">
                Finish your profile
              </h1>
              <p className="mt-2 max-w-2xl text-white/80">Add your name so LCA can find your account.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
        <div className="mx-auto max-w-md">
          <Card>
            <form onSubmit={handleSubmit} noValidate>
              <CardContent className="space-y-4">
                <div role="alert" aria-live="assertive">
                  {error && (
                    <p id="finish-error" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                      {error}
                    </p>
                  )}
                </div>

                {FEATURES.nameParts ? (
                  <fieldset className="grid gap-4 sm:grid-cols-2">
                    <legend className="mb-2 text-sm font-medium sm:col-span-2">Your name</legend>
                    <div className="space-y-2">
                      <Label htmlFor="finish-first-name">First name</Label>
                      <Input
                        id="finish-first-name"
                        name="firstName"
                        type="text"
                        autoComplete="given-name"
                        required
                        aria-required="true"
                        aria-invalid={nameError ? true : undefined}
                        aria-describedby={nameError ? 'finish-error' : undefined}
                        maxLength={MAX_NAME}
                        value={firstName}
                        onChange={(e) => {
                          setFirstName(e.target.value)
                          if (nameError) setError(null)
                        }}
                        disabled={saving}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="finish-last-name">Last name</Label>
                      <Input
                        id="finish-last-name"
                        name="lastName"
                        type="text"
                        autoComplete="family-name"
                        required
                        aria-required="true"
                        aria-invalid={nameError ? true : undefined}
                        aria-describedby={nameError ? 'finish-error' : undefined}
                        maxLength={MAX_NAME}
                        value={lastName}
                        onChange={(e) => {
                          setLastName(e.target.value)
                          if (nameError) setError(null)
                        }}
                        disabled={saving}
                      />
                    </div>
                  </fieldset>
                ) : (
                <div className="space-y-2">
                  <Label htmlFor="finish-name">Full Name</Label>
                  <Input
                    id="finish-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    required
                    aria-required="true"
                    aria-invalid={nameError ? true : undefined}
                    aria-describedby={nameError ? 'finish-error' : undefined}
                    maxLength={MAX_NAME}
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value)
                      if (nameError) setError(null)
                    }}
                    disabled={saving}
                  />
                </div>
                )}

                <UscfSearchInput
                  onSelect={(player) => setUscfPlayer(player)}
                  onIdInput={(hasInput) => setUscfIdTyped(hasInput)}
                  initialUscfId=""
                />

                {uscfPlayer && (
                  <p className="text-xs text-muted-foreground">
                    Rating {uscfPlayer.rating ?? 'unrated'} will be saved to your profile.
                  </p>
                )}
              </CardContent>

              <CardFooter className="flex flex-col gap-4">
                <Button type="submit" className={cn('min-h-11 w-full', goldButtonClass)} disabled={saving}>
                  {saving ? 'Saving...' : 'Save and continue'}
                </Button>
                <p className="text-center text-sm text-muted-foreground">
                  Not your account?{' '}
                  <button
                    type="button"
                    onClick={() => { void signOut().then(() => navigate('/login', { replace: true })) }}
                    className="inline-flex min-h-11 items-center font-medium text-ink underline-offset-4 hover:underline"
                  >
                    Sign out
                  </button>
                </p>
              </CardFooter>
            </form>
          </Card>
        </div>
      </section>
    </div>
  )
}
