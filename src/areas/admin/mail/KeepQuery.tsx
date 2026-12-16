// src/areas/admin/mail/KeepQuery.tsx
//
// Sends an old address on to its new one, keeping the query (?kind=tournament and the like): the newsletter page's
// old address, /admin/newsletter, while the one Email page (mailOnePage) is on.
import { Navigate, useLocation } from 'react-router-dom'

export function KeepQuery({ to }: { to: string }) {
  const { search } = useLocation()
  return <Navigate to={`${to}${search}`} replace />
}
