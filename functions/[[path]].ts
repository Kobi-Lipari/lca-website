// functions/[[path]].ts
//
// Every address no other function answers: the site's own pages (/contact, /tournaments/abc/pairings ...), a typo, and
// anything else.
//
// Cloudflare Pages serves a single page app by answering an address it holds no file for with the app's shell
// (index.html) and status 200. A page the app has no route for then draws "Page not found" over a 200, so a search
// engine takes it for a real page. This answers such an address with status 404 and the same shell, so the app still
// draws its Page not found page for a visitor, and a crawler is told the truth.
//
// An address is left exactly as the built files answer it when:
// - the built files hold a real file for it (anything that is not the shell: a script, a picture, a PDF);
// - it is one the app has a page for (domain/routes/knownPaths.ts, held to src/App.tsx by test/unit/known-paths.test.ts);
// and a request that is not GET or HEAD is never handed to it.
// Everything under /assets and /api that a function owns keeps its own function (a more specific file wins over this
// one); /assets/<missing> is answered by functions/assets/[[path]].ts as before. Nothing is read but the built files:
// no database, no sign-in.
import type { Env } from './types'
import { isKnownAppPath } from '../domain/routes/knownPaths'

/** True when the answer is the app's shell: a successful HTML page, which is what Pages gives an address with no file. */
export function isShell(res: Response): boolean {
  return res.status === 200 && (res.headers.get('Content-Type') ?? '').toLowerCase().includes('text/html')
}

/** The shell answered with status 404, its headers and body kept, so the app draws its Page not found page. */
export function notFoundShell(shell: Response): Response {
  const headers = new Headers(shell.headers)
  headers.set('X-Robots-Tag', 'noindex')
  return new Response(shell.body, { status: 404, statusText: 'Not Found', headers })
}

// GET and HEAD only: a request with any other method has no handler here and goes on to the built files as before.
const answer: PagesFunction<Env> = async (context) => {
  const res = await context.next()
  if (!isShell(res)) return res
  return isKnownAppPath(new URL(context.request.url).pathname) ? res : notFoundShell(res)
}

export const onRequestGet = answer
export const onRequestHead = answer
