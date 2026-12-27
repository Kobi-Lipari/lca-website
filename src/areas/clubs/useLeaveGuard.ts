// src/areas/clubs/useLeaveGuard.ts
//
// Asks before a page with changes not saved is left: a press on a link (the
// bottom bar's and the Menu's among them), Back and Forward, Log out, search,
// and closing or reloading the tab. The site's router offers no blocker, so
// the press and the move are caught on their way to it, as the newsletter's
// page does (src/areas/admin/newsletter/useIssue.ts).
import { useEffect, useRef } from 'react'

import { holdLeaveQuestion } from '@/lib/leaveGuard'

const QUESTION = 'Leave this page? Your changes are not saved, and leaving loses them.'

/** The index the router writes on each history entry. */
function historyIndex(): number | null {
  const idx: unknown = (window.history.state as { idx?: unknown } | null)?.idx
  return typeof idx === 'number' ? idx : null
}

export function useLeaveGuard(dirty: boolean) {
  const unsaved = useRef(dirty)
  useEffect(() => { unsaved.current = dirty }, [dirty])

  useEffect(() => {
    const stay = () => unsaved.current && !window.confirm(QUESTION)
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!unsaved.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    // A link that stays on this page (a tab, a spot on it) takes nothing away.
    const onLinkPress = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (!(link instanceof HTMLAnchorElement) || link.hasAttribute('download')) return
      if ((link.target !== '' && link.target !== '_self') || link.origin !== window.location.origin) return
      if (link.pathname === window.location.pathname) return
      if (stay()) event.preventDefault()
    }
    const place = window.location.pathname
    let here = historyIndex()
    let goingBackTo: number | null = null
    const onMove = (event: PopStateEvent) => {
      const now = historyIndex()
      if (goingBackTo !== null) {
        const back = now === goingBackTo
        goingBackTo = null
        if (back) {
          event.stopImmediatePropagation()
          return
        }
      }
      if (window.location.pathname === place) {
        if (now !== null) here = now
        return
      }
      if (here === null || now === null || now === here || !stay()) return
      event.stopImmediatePropagation()
      goingBackTo = here
      window.history.go(here - now)
    }
    const letGo = holdLeaveQuestion(() => !stay())
    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('click', onLinkPress, true)
    window.addEventListener('popstate', onMove, true)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      document.removeEventListener('click', onLinkPress, true)
      window.removeEventListener('popstate', onMove, true)
      letGo()
    }
  }, [])
}
