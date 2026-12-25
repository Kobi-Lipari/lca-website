import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'

import { useAuth } from '@/contexts/auth-context'
import { FINISH_PROFILE_PATH, profileStep } from '@/components/auth/profileStep'
import { PagePlaceholder } from '@/components/layout/PagePlaceholder'
import { FEATURES } from '@/lib/features'

function StillLoading() {
  if (FEATURES.loadingShapes) return <PagePlaceholder />
  return (
    <div className="mx-auto flex max-w-6xl items-center justify-center px-6 py-24">
      <p className="text-muted-foreground">Loading...</p>
    </div>
  )
}

export function ProtectedRoute({ children, finishingProfile = false }: {
  children: ReactNode
  /**
   * Set on "Finish your profile" itself: the sign-in check alone, never the step's own redirect, so the page can be
   * drawn (memberImport, decision 103).
   */
  finishingProfile?: boolean
}) {
  const { user, loading, member, memberLoading, impersonating } = useAuth()
  const location = useLocation()

  if (loading) {
    return <StillLoading />
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}${location.hash}` }} />
  }

  if (!finishingProfile) {
    const step = profileStep({ member, memberLoading, impersonating })
    if (step === 'wait') return <StillLoading />
    if (step === 'finish') {
      return <Navigate to={FINISH_PROFILE_PATH} replace state={{ from: `${location.pathname}${location.search}` }} />
    }
  }

  return children
}
