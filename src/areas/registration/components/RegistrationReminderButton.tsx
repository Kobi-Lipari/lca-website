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
import {
  getTournamentReminderStatus,
  optInTournamentReminder,
  optOutTournamentReminder,
} from '@/lib/api'

interface RegistrationReminderButtonProps {
  tournamentId: string
  /**
   * Run as a notice is asked for: true when the person was sent to "Finish your profile" first and the press stops
   * (useFinishProfileFirst, decision 103). The page hands it down, so this button needs no router of its own.
   */
  finishProfileFirst?: () => boolean
}

export function RegistrationReminderButton({ tournamentId, finishProfileFirst }: RegistrationReminderButtonProps) {
  const { user } = useAuth()
  // Signed out is always opted out, so it is derived rather than written
  // into state by an effect. fetched holds only what the server said.
  const [fetched, setFetched] = useState<boolean | null>(null)
  const optedIn = user ? fetched : false
  const [busy, setBusy] = useState(false)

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
    if (!optedIn && finishProfileFirst?.()) return
    setBusy(true)
    try {
      if (optedIn) {
        await optOutTournamentReminder(tournamentId)
        setFetched(false)
      } else {
        await optInTournamentReminder(tournamentId)
        setFetched(true)
      }
    } catch {
      // matches TournamentDetailPage's existing silent-fail behavior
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
    <Button
      size="sm"
      variant="outline"
      disabled={optedIn === null || busy}
      onClick={toggle}
      className="h-7 gap-1.5 text-xs"
    >
      {optedIn ? <BellOff className="size-3.5" /> : <Bell className="size-3.5 text-gold-ink" />}
      {optedIn ? 'Remove notification' : 'Notify me when it opens'}
    </Button>
  )
}