// src/areas/admin/newsletter/focusCarry.ts
//
// The focus carry the bar at the foot asks for (FootBar's FocusCarry), shared by the pages that draw the bar: the
// Newsletter page and the Email page's letter to chosen people. Moved here from src/pages/AdminNewsletterPage.tsx
// unchanged, so both pages carry the focus the same way as the window crosses 768 pixels.

import { useEffect, useState } from 'react'
import type { FocusCarry, FocusHold } from './FootBar'

/** Where the focus was in a control React took off the page, kept for the control of the same name drawn in its place. */
interface Carried {
  name: string
  start: number | null
  end: number | null
  direction: 'forward' | 'backward' | 'none' | null
}

/** The focus carry with its last step, which the page takes each time it has been drawn. */
interface Carrier extends FocusCarry {
  /**
   * Ends a carry no control of its name took as the page was drawn, so it never moves the focus later; when the focus
   * went with the control and nothing has taken it since, it goes to a control of the same name still on the page.
   */
  settle: () => void
}

/**
 * Gives a control the focus with the browser's own scroll, which brings it into view by the room the page keeps round
 * its controls, clear of the site's header and the bar, and a field's caret and chosen words where they were: set before
 * the focus, so the field shows its words where the caret stands as it takes the focus, since a browser does not scroll
 * to a caret set after it, and set once more after it only where the focus has moved them. A range of chosen words is
 * kept, but is not brought into the field's view.
 */
function takeFocus(element: HTMLElement, was: Carried) {
  const { start, end } = was
  const field = element instanceof HTMLInputElement && start !== null && end !== null
  if (field) element.setSelectionRange(start, end, was.direction ?? 'none')
  element.focus()
  if (field && (element.selectionStart !== start || element.selectionEnd !== end)) element.setSelectionRange(start, end, was.direction ?? 'none')
}

/**
 * Carries the keyboard's focus from a control React takes off the page to the one of the same name drawn in its place,
 * as the window crosses 768 pixels (FootBar's FocusCarry): a field's caret and chosen words go with it. The focus is read
 * as the control is taken off the page, before the page is drawn again, as the Subject's field reads its own. Unlike the
 * Subject's field, which stays where it was, the control drawn in its place may stand elsewhere, in the head or at the
 * page's end where the old one was in the bar, so it takes the focus with the browser's own scroll, which brings it into
 * view. A control drawn in the bar is out of view only where the page is at or near its end above a footer taller than
 * the window, as at a phone's page end, where the bar's top stood at minus 198 pixels at 390 by 844 as measured, and on
 * a short window; there the plain focus brings it into view, and elsewhere it moves the page only where the control
 * stands nearer the header than the room the bar keeps above its controls (FootBar). Each name's ref is the same
 * function each time.
 *
 * A carry lasts only as long as the drawing that took its control off the page, since what the page draws decides
 * every such control: once each control and each effect of that drawing has run, the letter's own among them, a carry
 * no control took is ended. So More options' field, which a press outside it takes off the page before the press moves
 * the focus, leaves nothing behind for the next time it opens. If the focus went with the control and nothing has taken
 * it since, it goes to the control of the same name still on the page, wherever it stands: with the letter made bigger
 * on a phone, the bar's "See the email" gives it to the letter's own "Show the email" as the window grows
 * past 768 pixels, so it stays inside the letter. Where two controls of a name are on the page, the one drawn last is
 * the one found.
 */
export function useFocusCarry(): FocusCarry {
  const [carry] = useState<Carrier>(() => {
    let carried: Carried | null = null
    /** The controls of each name on the page, in the order they were drawn. */
    const drawn = new Map<string, HTMLElement[]>()
    const holds = new Map<string, FocusHold>()
    const find = (name: string): HTMLElement | null => {
      const all = drawn.get(name) ?? []
      for (let at = all.length - 1; at >= 0; at--) if (all[at].isConnected) return all[at]
      return null
    }
    return {
      hold(name) {
        const known = holds.get(name)
        if (known) return known
        const hold: FocusHold = (element) => {
          if (!element) return
          drawn.set(name, [...(drawn.get(name) ?? []).filter((other) => other !== element), element])
          if (carried?.name === name) {
            const was = carried
            carried = null
            takeFocus(element, was)
          }
          return () => {
            drawn.set(name, (drawn.get(name) ?? []).filter((other) => other !== element))
            if (element.ownerDocument.activeElement !== element) return
            const field = element instanceof HTMLInputElement ? element : null
            carried = { name, start: field?.selectionStart ?? null, end: field?.selectionEnd ?? null, direction: field?.selectionDirection ?? null }
          }
        }
        holds.set(name, hold)
        return hold
      },
      find,
      settle() {
        const was = carried
        if (!was) return
        carried = null
        const now = document.activeElement
        if (now && now !== document.body) return
        const other = find(was.name)
        if (other) takeFocus(other, was)
      },
    }
  })
  // The carry's last step, each time the page has been drawn: after every effect of the parts inside it, so the letter's
  // own giving of the focus to Bigger box as it is made smaller is left where it is.
  useEffect(() => carry.settle())
  return carry
}
