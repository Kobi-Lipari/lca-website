// test/a11y/sweep.ts
//
// What the sweep specs share (axe, the 44 pixel check, names, and the keyboard walk), kept in one place so that the
// specs that use them say only what is true of their own page. Nothing here is a spec; Playwright does not collect it.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'

export const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
export const MIN = 44

/** axe's findings in the page's main, WCAG 2.0, 2.1 and 2.2 A and AA, one line each. Frames named in `leave` are left out, and the rules named in `skip` are not run. */
export async function axeFindings(page: Page, leave: string[] = [], skip: string[] = []): Promise<string[]> {
  await page.evaluate(() => window.scrollTo(0, 0))
  let builder = new AxeBuilder({ page }).include('main').withTags(AXE_TAGS)
  for (const selector of leave) builder = builder.exclude(selector)
  if (skip.length > 0) builder = builder.disableRules(skip)
  const results = await builder.analyze()
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact ?? 'no impact given'}) at ${n.target.map(String).join(' ')}`))
}

/**
 * Every control drawn in main under 44 pixels either way, but a link inside running text, a tick box whose label is
 * 44 pixels, and the Help mark (24 pixels drawn, a 44 pixel pressable area: src/areas/clubs/components/HelpMark.tsx).
 */
export function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate((min) => {
    const small: string[] = []
    for (const el of Array.from(document.querySelectorAll('main a[href], main button, main select, main input:not([type="hidden"]), main textarea, main [role="button"], main [role="tab"], main summary'))) {
      const box = el.getBoundingClientRect()
      if (box.width === 0 && box.height === 0) continue
      if (el.tagName === 'BUTTON' && (el.getAttribute('aria-label') ?? '').startsWith('Help: ')) continue
      const around = el.closest('label')
      if (around && el.tagName === 'INPUT') {
        const label = around.getBoundingClientRect()
        if (label.width >= min && label.height >= min) continue
      }
      if (el.tagName === 'A' && getComputedStyle(el).display === 'inline') {
        const block = el.closest('p, li, td, blockquote, label')
        if (block && (block.textContent ?? '').trim().length > (el.textContent ?? '').trim().length) continue
      }
      if (box.width < min || box.height < min) small.push(`${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? (el.textContent || el.closest('label, td, div')?.textContent) ?? '').trim().slice(0, 50)}" ${Math.round(box.width)}x${Math.round(box.height)}`)
    }
    return small
  }, MIN)
}

/** Every button, link, field and select in main that has no accessible name of its own. */
export function unnamedControls(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = []
    for (const el of Array.from(document.querySelectorAll('main a[href], main button, main select, main input:not([type="hidden"]), main textarea, main [role="tab"]'))) {
      const box = el.getBoundingClientRect()
      if (box.width === 0 && box.height === 0) continue
      const labelled = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('title')
        || (el as HTMLInputElement).labels?.length || (el.textContent ?? '').trim() || el.querySelector('img[alt]:not([alt=""])')
      if (!labelled) out.push(`${el.tagName.toLowerCase()} type=${el.getAttribute('type') ?? ''} id=${el.id} placeholder=${el.getAttribute('placeholder') ?? ''} value=${(el as HTMLInputElement).value ?? ''}`)
    }
    return out
  })
}

/** One stop of a walk with the Tab key. */
export interface Stop {
  /** The control's tag and its name, as a reader would hear it. */
  name: string
  /** Whether the control is drawn inside main. */
  inMain: boolean
  /** Whether a ring or an outline shows on it while it has the focus. */
  ringed: boolean
  /** The styles the ring was read from, for a failure's message. */
  detail: string
  /** Where it stands: top and left of its box, in page pixels. */
  top: number
  left: number
  /** Whether it stands before the control the walk was on a press ago, in the page's own order. */
  backwards: boolean
}

/**
 * Presses Tab `steps` times from the start of the page (the focus first put on the body) and says where each press
 * went. Stops after the last control of the page if the focus leaves it for the address bar (activeElement is the body).
 */
export async function tabWalk(page: Page, steps: number): Promise<Stop[]> {
  await page.evaluate(() => {
    ;(window as unknown as { __prevStop?: HTMLElement }).__prevStop = undefined
    ;(document.activeElement as HTMLElement | null)?.blur()
    window.scrollTo(0, 0)
  })
  const stops: Stop[] = []
  for (let i = 0; i < steps; i++) {
    await page.keyboard.press('Tab')
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const sample = () => page.evaluate((): Stop | null => {
      const el = document.activeElement as HTMLElement | null
      if (!el || el === document.body) return null
      const w = window as unknown as { __prevStop?: HTMLElement }
      const prev = w.__prevStop
      const box = el.getBoundingClientRect()
      const style = getComputedStyle(el)
      // A ring on the control, or on a box around it (up to four up) that draws it while the control has the focus.
      const ringOn = (node: Element): boolean => {
        const st = getComputedStyle(node)
        const outline = st.outlineStyle !== 'none' && parseFloat(st.outlineWidth) > 0 && !/rgba\(\d+, \d+, \d+, 0\)/.test(st.outlineColor)
        const layers = Array.from(st.boxShadow.matchAll(/((?:rgba?|oklab|oklch|color)\([^)]*\))\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px/g))
        return outline || layers.some((m) => !/^rgba\(\d+, \d+, \d+, 0\)$/.test(m[1]) && parseFloat(m[5]) > 0)
      }
      let ring = ringOn(el)
      for (let up: Element | null = el.parentElement, n = 0; !ring && up && n < 4; up = up.parentElement, n++) ring = ringOn(up)
      const name = el.getAttribute('aria-label') || (el.textContent ?? '').trim() || (el as HTMLInputElement).placeholder || el.getAttribute('name') || ''
      return {
        name: `${el.tagName.toLowerCase()} "${name.slice(0, 50)}"`,
        inMain: !!el.closest('main'),
        ringed: ring,
        detail: `outline ${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}; shadow ${style.boxShadow.slice(-120)}; fv ${el.matches(':focus-visible')}; parent ${el.parentElement?.tagName.toLowerCase()} within ${el.parentElement?.matches(':focus-within')} shadow ${el.parentElement ? getComputedStyle(el.parentElement).boxShadow.slice(-100) : ''}`,
        top: Math.round(box.top + window.scrollY),
        left: Math.round(box.left + window.scrollX),
        backwards: !!(prev && prev !== el && prev.isConnected && el.compareDocumentPosition(prev) & Node.DOCUMENT_POSITION_FOLLOWING),
      }
    })
    let stop = await sample()
    // A frame's ring is drawn by the box around it once the frame holds the focus; a slow page can be a beat behind the key.
    for (let wait = 0; stop && !stop.ringed && wait < 4; wait++) {
      await page.waitForTimeout(150)
      stop = await sample()
    }
    await page.evaluate(() => {
      const w = window as unknown as { __prevStop?: HTMLElement }
      w.__prevStop = document.activeElement as HTMLElement
    })
    if (stop === null) break
    stops.push(stop)
  }
  return stops
}

/**
 * The stops that go backwards in the page's own order (a tabindex above 0, or a move the markup does not give). A stop
 * on the same control as the one before is not one: a date or time box takes a press for each of its parts.
 */
export function outOfOrder(stops: Stop[]): string[] {
  return stops.flatMap((stop, i) => (stop.backwards && i > 0 ? [`${stops[i - 1].name} then ${stop.name}`] : []))
}
