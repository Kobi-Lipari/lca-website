// functions/utils/pageShell.ts
//
// The app's shell (index.html) as a page function asks for it and sends it on
// with words of its own written in: the club page (functions/clubs/[id].ts)
// and the fixed pages (functions/utils/fixedPage.ts).
import type { Env } from '../types'

/** The headers by which a reader asks whether its copy is still good, and those by which the shell answers it. */
const ASKED_VALIDATORS = ['If-None-Match', 'If-Modified-Since']
const SHELL_VALIDATORS = ['ETag', 'Last-Modified']

/**
 * The shell, asked without the reader's validators. The shell's ETag stands
 * for index.html, not for the words a page function writes into it, so a reader
 * holding it must not be told by the asset server that a page whose words have
 * since changed is unchanged.
 */
export function shellForPage(context: Parameters<PagesFunction<Env>>[0]): Promise<Response> {
  const headers = new Headers(context.request.headers)
  for (const name of ASKED_VALIDATORS) headers.delete(name)
  return context.next(new Request(context.request, { headers }))
}

/** The written page with the shell's validators taken off, since they would name the shell and not the page. */
export function withoutShellValidators(page: Response): Response {
  const out = new Response(page.body, page)
  for (const name of SHELL_VALIDATORS) out.headers.delete(name)
  return out
}
