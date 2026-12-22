// src/components/layout/adminFrame.ts
//
// Whether the page drawn now takes the admin frame (adminFrame): every /admin address, for a signed-in person, and
// while the sign-in is still being read. A club's or a tournament's page under /admin is also where club
// representatives and directors work, so there only the roles of the admin panel get the frame. It decides the look
// alone: who may open a page is still the route's and the server's to say.
import { useLocation } from 'react-router-dom'

import { canAccessAdmin } from '@/areas/admin/roles'
import { useAuth } from '@/contexts/auth-context'
import { FEATURES } from '@/lib/features'

const ADMIN_PAGE = /^\/admin(\/|$)/i
const SHARED_PAGE = /^\/admin\/(clubs|tournaments)\//i

export function useAdminFrame(): boolean {
  const { pathname } = useLocation()
  const { user, loading, role } = useAuth()
  if (!FEATURES.adminFrame || !ADMIN_PAGE.test(pathname)) return false
  if (SHARED_PAGE.test(pathname)) return !!user && canAccessAdmin(role)
  return loading || !!user
}
