// src/components/auth/useFinishProfileFirst.ts
//
// For the buttons on public pages that would put a person's name on a list:
// Register, the family checkout and Notify me on an event (decision 103). A
// person whose account was made ahead and still carries the placeholder name
// is sent to "Finish your profile" first, with this page as the one to come
// back to, by the same rule as the route guards (profileStep). The server
// refuses them too (functions/utils/finishProfile.ts); the two differ only
// while the member is still being read and while an admin is logged in as
// such a member. When the server's refusal comes back, the person is sent to
// the step, or, while an admin is logged in as them, the page shows its words.
import { useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import { useAuth } from '@/contexts/auth-context'
import { FINISH_PROFILE_PATH, profileStep } from '@/components/auth/profileStep'
import { ApiError } from '@/lib/http'
import { FINISH_PROFILE_FIRST } from '@domain/members/pastMember'

/** The two checks a button runs; a page hands them down to a part drawn outside its own router hooks. */
export interface FinishProfileGate {
  /** Run as the button is pressed: true when the person was sent to the step and the press stops. */
  first: () => boolean
  /**
   * Run on a request's failure: true when it is the server's refusal of an account with no name yet and the person
   * was sent to the step. False for anything else, and while an admin is logged in as the person, so the page shows
   * the refusal's words as it shows any failure's.
   */
  refused: (error: unknown) => boolean
}

/** True for the server's refusal of an entry or a notice to an account with no name yet: a 403 in its own words. */
export function isFinishProfileRefusal(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403 && error.message === FINISH_PROFILE_FIRST
}

export function useFinishProfileFirst(): FinishProfileGate {
  const { member, memberLoading, impersonating } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  return useMemo(() => {
    const send = () => navigate(FINISH_PROFILE_PATH, { state: { from: `${location.pathname}${location.search}` } })
    return {
      first: () => {
        if (profileStep({ member, memberLoading, impersonating }) !== 'finish') return false
        send()
        return true
      },
      refused: (error: unknown) => {
        if (!isFinishProfileRefusal(error) || impersonating) return false
        send()
        return true
      },
    }
  }, [member, memberLoading, impersonating, location.pathname, location.search, navigate])
}
