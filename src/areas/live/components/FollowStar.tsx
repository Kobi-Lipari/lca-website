// src/areas/live/components/FollowStar.tsx
//
// The follow star (WS07, followerAlerts): a 44px toggle beside a player, a club or an event that follows it for the
// signed-in person. A follow is private to the follower, a player can be followed only from the viewer's own household, and the star is for signed-in people only, so it draws
// nothing for a visitor who is signed out and nothing at all while followerAlerts is off.
//
// It is a toggle button: its name stays "Follow <name>" and `aria-pressed` says whether it is on, so a screen reader
// hears the state once rather than a changed name. The star is filled and the word "Following" shows beside it when
// on, so the state does not rest on colour or the shape alone. A refusal is said in words, politely, beside it.
import { Star } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAuth } from '@/contexts/auth-context'
import { cn } from '@/lib/utils'
import { FEATURES } from '@/lib/features'
import type { FollowsResponse } from '@domain/contracts'
import { loadFollows, setFollowed, useFollowList } from '../followsStore'

type FollowTargetKind = FollowsResponse['follows'][number]['kind']

export interface FollowStarProps {
  kind: FollowTargetKind
  /** A player's US Chess ID, or a club's or an event's id. */
  targetKey: string
  /** Who or what is followed, in words, for the control's name: "Maya Sample", "Baton Rouge Chess Club". */
  name: string
  /** Show the word "Following" or "Follow" beside the star. Off, the control is the star alone. */
  showWord?: boolean
  /**
   * For a player: the US Chess IDs of the viewer's own household (their own and their children's). A player can be
   * followed only by that person or a parent, so the star draws nothing for any other player, whatever page it sits on.
   * Clubs and events need none.
   */
  householdKeys?: readonly string[]
  /** On a navy band: white words and a white hover, in place of the page's ink. */
  onDark?: boolean
  className?: string
}

/** Draws nothing, and reads no sign-in, while followerAlerts is off: the switch is fixed for a build, so no hook order changes. */
export function FollowStar(props: FollowStarProps) {
  if (!FEATURES.followerAlerts) return null
  // The server refuses a player outside the household (403), so the star is never offered for one.
  if (props.kind === 'player' && !props.householdKeys?.includes(props.targetKey)) return null
  return <SignedInStar {...props} />
}

function SignedInStar({ kind, targetKey, name, showWord = false, onDark = false, className }: FollowStarProps) {
  const { member } = useAuth()
  const memberId = member?.id ?? null
  const list = useFollowList(memberId)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    if (FEATURES.followerAlerts && memberId) void loadFollows(memberId)
  }, [memberId])

  if (!FEATURES.followerAlerts || !memberId || list === null) return null

  const on = list.some((f) => f.kind === kind && f.key === targetKey)

  async function toggle() {
    if (busy || !memberId) return
    setBusy(true)
    setProblem(null)
    try {
      await setFollowed(memberId, kind, targetKey, !on)
    } catch (err) {
      setProblem(err instanceof Error && err.message ? err.message : "We can't save this right now.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <span data-follow-star className={cn('inline-flex items-center gap-2', className)}>
      <button
        type="button"
        aria-pressed={on}
        aria-label={`Follow ${name}`}
        aria-disabled={busy || undefined}
        onClick={toggle}
        className={cn(
          'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md px-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-disabled:opacity-60',
          onDark ? 'text-white hover:underline' : 'text-foreground hover:bg-muted',
        )}
      >
        <Star aria-hidden="true" className={cn('size-5', on ? 'fill-current' : '')} />
        {showWord && <span aria-hidden="true">{on ? 'Following' : 'Follow'}</span>}
      </button>
      <span role="status" className={problem ? cn('text-sm', onDark ? 'text-white' : 'text-destructive') : 'sr-only'}>
        {problem ?? (on ? `Following ${name}` : '')}
      </span>
    </span>
  )
}
