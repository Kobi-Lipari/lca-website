// src/lib/routeFocus.ts
//
// The pieces src/components/RouteFocus.tsx uses to move the focus to a new
// page's heading when the path changes; the rules are written there.

/** How long a page may take to draw its heading before the focus goes to its main. */
export const HEADING_WAIT_MS = 10_000

/** The attribute a heading carries while it holds the focus from here. */
export const ROUTE_FOCUS_ATTR = 'data-route-focus'

export function pageMain(): HTMLElement | null {
  return document.querySelector('main')
}

/** The page's heading: the first h1 in its main, or in the page when it has no main. */
export function pageHeading(): HTMLElement | null {
  const main = pageMain()
  return (main ?? document).querySelector('h1')
}

/** Whether a link asked to keep the focus where it is. */
export function keepsFocus(state: unknown): boolean {
  return typeof state === 'object' && state !== null && (state as { keepFocus?: unknown }).keepFocus === true
}

/**
 * Gives an element the focus from script, without a ring and without a
 * place in the Tab order: tabindex -1, data-route-focus and an outline of
 * none on the element itself are set for as long as it holds the focus, and
 * taken off again when it lets it go (a tabindex or an outline the element
 * had of its own is kept). The outline is the element's own and not a rule
 * in src/index.css, so it holds in either look, the browser's ring included,
 * and no other element's ring is touched.
 */
export function focusFromScript(element: HTMLElement): void {
  const own = element.getAttribute('tabindex')
  const ownOutline = element.style.getPropertyValue('outline')
  const ownPriority = element.style.getPropertyPriority('outline')
  if (own === null) element.setAttribute('tabindex', '-1')
  element.setAttribute(ROUTE_FOCUS_ATTR, '')
  element.style.setProperty('outline', 'none', 'important')
  element.addEventListener('blur', () => {
    element.removeAttribute(ROUTE_FOCUS_ATTR)
    if (own === null) element.removeAttribute('tabindex')
    if (ownOutline) element.style.setProperty('outline', ownOutline, ownPriority)
    else element.style.removeProperty('outline')
    if (element.getAttribute('style') === '') element.removeAttribute('style')
  }, { once: true })
  element.focus({ preventScroll: true })
}

/** Whether the page is still showing its loading line in place of the page. */
export function loading(): boolean {
  return document.querySelector('[data-loading-line]') !== null
}
