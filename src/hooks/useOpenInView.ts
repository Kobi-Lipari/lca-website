import { useCallback, useEffect, useRef, type RefObject } from 'react'

/** The height the sticky header takes: a box whose top is above this is not wholly on the screen. */
const UNDER_HEADER = 56

const behavior = (): ScrollBehavior =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'

/**
 * Brings a message that opened where it cannot be seen into view, with the keyboard on its subject. One already on the
 * screen, as beside its list on a wide screen, is left alone. `opens` counts the taps, so the same message tapped
 * again is shown again.
 */
export function useOpenInView(openId: string | null, opens: number, box: RefObject<HTMLElement | null>, subject: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = box.current
    if (!openId || !el || typeof el.scrollIntoView !== 'function') return
    const top = el.getBoundingClientRect().top
    if (top >= UNDER_HEADER && top < window.innerHeight * 0.6) return
    el.scrollIntoView({ block: 'start', behavior: behavior() })
    subject.current?.focus({ preventScroll: true })
  }, [openId, opens, box, subject])
}

/** Puts a list's row back on the screen, with the keyboard on it. */
export function showRow(row: HTMLElement | null) {
  if (!row) return
  if (typeof row.scrollIntoView === 'function') row.scrollIntoView({ block: 'center', behavior: behavior() })
  row.focus({ preventScroll: true })
}

/** For a list that leaves the page while a message is open: call the returned function, and the row comes back into view once the list is drawn. */
export function useReturnToRow(listShown: boolean, list: RefObject<HTMLElement | null>) {
  const wanted = useRef<string | null>(null)
  useEffect(() => {
    if (!listShown || !wanted.current) return
    showRow(list.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(wanted.current)}"]`) ?? null)
    wanted.current = null
  }, [listShown, list])
  return useCallback((id: string) => { wanted.current = id }, [])
}
