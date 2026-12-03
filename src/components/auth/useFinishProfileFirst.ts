// src/components/auth/useFinishProfileFirst.ts
//
// For the buttons on public pages that would put a person's name on a list:
// Register and Notify me on an event (decision 103). A person whose account
// was made ahead and still carries the placeholder name is sent to "Finish
// your profile" first, with this page as the one to come back to, by the
// same rule as the route guards (profileStep). The server refuses them too
// (functions/utils/finishProfile.ts); this only spares them the refusal.
import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import { useAuth } from '@/contexts/auth-context'
import { FINISH_PROFILE_PATH, profileStep } from '@/components/auth/profileStep'

/** A check to run as such a button is pressed: true when the person was sent to the step and the press should stop. */
export function useFinishProfileFirst(): () => boolean {
  const { member, memberLoading, impersonating } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  return useCallback(() => {
    if (profileStep({ member, memberLoading, impersonating }) !== 'finish') return false
    navigate(FINISH_PROFILE_PATH, { state: { from: `${location.pathname}${location.search}` } })
    return true
  }, [member, memberLoading, impersonating, location.pathname, location.search, navigate])
}
