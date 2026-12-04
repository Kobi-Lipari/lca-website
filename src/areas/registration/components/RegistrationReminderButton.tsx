// src/areas/registration/components/RegistrationReminderButton.tsx
//
// Same feature as the inline Bell/BellOff toggle already on
// TournamentDetailPage (handleToggleReminder) — extracted here so
// TournamentsPage's list/calendar detail pane can offer it too, without
// duplicating that logic inline. Uses the existing api.ts functions;
// no new backend needed.

import { useEffect, useState } from 'react'
import { Bell, BellOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/auth-context'
import { isFinishProfileRefusal, type FinishProfileGate } from '@/components/auth/useFinishProfileFirst'
import {
  getTournamentReminderStatus,
  optInTournamentReminder,
  optOutTournamentReminder,
} from '@/lib/api'

interface RegistrationReminderButtonProps {
  tournamentId: string
  /**
   * The checks of "Finish your profile" (useFinishProfileFirst, decision 103): run as a notice is asked for, and on
   * its failure. The page hands them down, so this button needs no router of its own.
   */
  finishProfile?: FinishProfileGate
}

export function RegistrationReminderButton({ tournamentId, finishProfile }: RegistrationReminderButtonProps) {
  const { user } = useAuth()
  // Signed out is always opted out, so it is derived rather than written
  // into state by an effect. fetched holds only what the server said.
  const [fetched, setFetched] = useState<boolean | null>(null)
  const optedIn = user ? fetched : false
  const [busy, setBusy] = useState(false)
  /** The server's refusal of a notice to an account with no name yet, shown while an admin is logged in as it. */
  const [refusal, setRefusal] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    let cancelled = false
    getTournamentReminderStatus(tournamentId)
      .then((s) => {
        if (!cancelled) setFetched(s.opted_in)
      })
      .catch(() => {
        if (!cancelled) setFetched(false)
      })
    return () => {
      cancelled = true
    }
  }, [tournamentId, user])

  async function toggle() {
    if (!user) return
    // Asking for a notice needs a name (an account made ahead finishes its profile first); taking one off never does.
    if (!optedIn && finishProfile?.first()) return
    setRefusal(null)
    setBusy(true)
    try {
      if (optedIn) {
        await optOutTournamentReminder(tournamentId)
        setFetched(false)
      } else {
        await optInTournamentReminder(tournamentId)
        setFetched(true)
      }
    } catch (err) {
      // The refusal of an account with no name yet sends the person to "Finish your profile", or, while an admin is
      // logged in as them, says so; any other failure stays silent, as TournamentDetailPage's does.
      if (!finishProfile?.refused(err) && isFinishProfileRefusal(err)) setRefusal((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (!user) {
    return (
      <p className="text-xs text-muted-foreground">
        <a href="/login" className="text-ink hover:underline">
          Log in
        </a>{' '}
        to get notified when registration opens.
      </p>
    )
  }

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        disabled={optedIn === null || busy}
        onClick={toggle}
        className="min-h-11 gap-1.5 text-xs"
      >
        {optedIn ? <BellOff className="size-3.5" /> : <Bell className="size-3.5 text-gold-ink" />}
        {optedIn ? 'Remove notification' : 'Notify me when it opens'}
      </Button>
      {refusal && <p role="alert" className="w-full text-xs text-destructive">{refusal}</p>}
    </>
  )
}