// functions/_middleware.ts
//
// Runs around every request the functions see. Cloudflare Pages answers an
// address it holds no file for with the app's shell (200, text/html), which
// tells a search engine that a made-up address is a page. So an address that
// is neither one of the app's routes (./utils/appRoutes.ts) nor a file
// answers 404, still with the shell, whose app draws "Page not found". An old
// address is sent on with a redirect before any page is drawn.
// A file of the build passes through as it is, and so does anything under
// /api/.
import { MOVED_ADDRESSES_FILE, movedTo, type MovedAddresses } from '../domain/site/movedAddresses'
import type { Env } from './types'
import { isAppRoute } from './utils/appRoutes'
import { shellForPage, withoutShellValidators } from './utils/pageShell'

/** The addresses that can have moved, so the build's list is read for these alone. */
const MAY_HAVE_MOVED = /^\/(donate|signup|state-champions|governance|about\/(?:champions|minutes))(\/|$)/i

/** The list the build wrote; empty when it wrote none or it cannot be read. */
async function movedList(context: Parameters<PagesFunction<Env>>[0]): Promise<MovedAddresses> {
  try {
    const res = await context.env.ASSETS?.fetch(new Request(new URL(`/${MOVED_ADDRESSES_FILE}`, context.request.url)))
    if (!res?.ok || !(res.headers.get('Content-Type') ?? '').includes('json')) return {}
    return await res.json<MovedAddresses>()
  } catch (err) {
    console.error('moved addresses could not be read', err)
    return {}
  }
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const { method } = context.request
  if (method !== 'GET' && method !== 'HEAD') return context.next()
  const url = new URL(context.request.url)
  if (url.pathname.startsWith('/api/')) return context.next()

  const to = MAY_HAVE_MOVED.test(url.pathname) ? movedTo(url, await movedList(context)) : null
  // A browser keeps the move a day, no longer, so a switch turned back is not held to it for good.
  if (to) return new Response(null, { status: 301, headers: { Location: to, 'Cache-Control': 'max-age=86400' } })
  if (isAppRoute(url.pathname)) return context.next()

  // Asked without the reader's validators, so a copy of the shell held from before is never answered "unchanged".
  const res = await shellForPage(context)
  if (res.status !== 200 || !(res.headers.get('Content-Type') ?? '').includes('text/html')) return res
  const missing = withoutShellValidators(new Response(res.body, { status: 404, headers: res.headers }))
  missing.headers.set('Cache-Control', 'no-store')
  missing.headers.set('X-Robots-Tag', 'noindex')
  return missing
}
