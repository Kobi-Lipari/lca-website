// src/areas/admin/components/SecondStepNeeded.tsx
//
// What an Admin page says when the server refused it for want of the second sign-in step: what is needed, for what,
// and the way to set it up. Reloading the page does not help, so the page never says to.
import { Link } from 'react-router-dom'

export function SecondStepNeeded({ what }: { /** What the step is needed for, after "to": "manage the sponsors". */ what: string }) {
  return (
    <p role="alert" className="rounded-md border-2 border-destructive p-4 text-sm">
      <span className="font-semibold text-destructive">Two-factor sign-in is needed to {what}.</span>{' '}
      <Link to="/account/security" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">Set it up in your account security settings</Link>, then come back.
    </p>
  )
}
