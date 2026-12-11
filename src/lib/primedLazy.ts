import { createElement, lazy, type ComponentType } from 'react'

/**
 * A page loaded on demand that can also be fetched ahead of the first draw.
 * Once fetched, it is drawn at once; before that it is React's lazy() as it
 * always was. A page fetched before the first draw never shows the loading
 * fallback, which React holds on screen for 300 ms before it reveals what
 * the fallback stood in for. The pages it serves take no props.
 */
const routes: Array<{ pattern: RegExp; prime: () => Promise<void> }> = []

/** Fetches the page whose address pattern matches, if one is registered; resolves at once for any other. */
export function primeFirstPage(pathname: string): Promise<void> {
  return routes.find((r) => r.pattern.test(pathname))?.prime() ?? Promise.resolve()
}

function primedLazy(load: () => Promise<{ default: ComponentType }>) {
  let loaded: ComponentType | null = null
  const Lazy = lazy(() => load().then((m) => { loaded = m.default; return m }))
  const Page = () => createElement(loaded ?? Lazy)
  Page.prime = () => load().then((m) => { loaded = m.default }, () => {})
  return Page
}

/** Written as primed.lazy(() => import(...)), the shape of lazy(() => import(...)) that src/App.tsx's pages keep. */
export const primed = {
  lazy: primedLazy,
  /** Names the address a page is drawn at, so main.tsx can fetch it ahead of the first draw. */
  route(page: { prime: () => Promise<void> }, pattern: RegExp) {
    routes.push({ pattern, prime: page.prime })
  },
}
