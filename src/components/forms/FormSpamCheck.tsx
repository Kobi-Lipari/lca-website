// src/components/forms/FormSpamCheck.tsx
//
// The spam check on the public Contact and Website help forms, and the two small
// forms that write to the same endpoints (the honor roll's Missing years card and
// the Scholastic page's Ask a person). It does nothing until the site is built
// with a site key (VITE_TURNSTILE_SITE_KEY): with no key `enabled` is false, the
// form draws no widget, asks for no token and sends none, exactly as before.
// With a key the form draws `widget`, holds back its send until the check has
// handed over a token, sends the token with its body, and draws the check afresh
// after a send fails, since a token is good once.
//
// The widget is the clubs' own (src/areas/clubs/components/SpamCheck.tsx), asked
// to hold its place from the first draw and to follow the page's colors.
import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { SpamCheck } from '@/areas/clubs/components/SpamCheck'

/** The words when the form is sent before the check has finished. */
export const SPAM_CHECK_WAIT = 'Wait a moment for the spam check to finish, then send again.'
/** The words when the check could not be drawn. */
export const SPAM_CHECK_PRESS_TRY_AGAIN = 'The spam check did not load. Press Try again above the send button, then send again.'

export interface FormSpamCheck {
  /** True only when the build has a site key. */
  enabled: boolean
  /** The widget to draw above the send button, or null when the check is off. */
  widget: ReactNode
  /** The token to send with the body, or undefined when the check is off. */
  token: string | undefined
  /** Words to show when a send is pressed with no token yet, or null when the form may go on. */
  hold: string | null
  /** Called when a send fails: the token is spent, so the check is drawn afresh. */
  renew: () => void
}

export function useFormSpamCheck(): FormSpamCheck {
  const enabled = Boolean(import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim())
  const [token, setToken] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const renew = useCallback(() => { setToken(null); setRefresh((n) => n + 1) }, [])
  const widget = useMemo(
    () => (enabled ? <SpamCheck reserveSpace onToken={setToken} onFailed={setFailed} refresh={refresh} /> : null),
    [enabled, refresh],
  )
  return {
    enabled,
    widget,
    token: enabled ? token ?? undefined : undefined,
    hold: !enabled || token ? null : failed ? SPAM_CHECK_PRESS_TRY_AGAIN : SPAM_CHECK_WAIT,
    renew,
  }
}
