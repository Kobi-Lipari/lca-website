// The one place that puts the protective headers on every /api answer.
//
// public/_headers covers the files Pages serves itself and does not reach an
// answer a Function writes, so these are added here instead of in each handler.
// A header a handler has already set is left as the handler wrote it.
//
// An answer to a signed-in request that says nothing about keeping is marked
// private, so no cache on the way holds one person's data.
import type { Env } from '../types'

const ALWAYS: [string, string][] = [
  ['X-Content-Type-Options', 'nosniff'],
  ['X-Frame-Options', 'SAMEORIGIN'],
  ['Referrer-Policy', 'strict-origin-when-cross-origin'],
  ['Strict-Transport-Security', 'max-age=31536000'],
]

export const onRequest: PagesFunction<Env> = async (context) => {
  const answer = await context.next()
  // A copy, because an answer that came from a cache has headers that cannot be changed.
  const out = new Response(answer.body, answer)
  for (const [name, value] of ALWAYS) {
    if (!out.headers.has(name)) out.headers.set(name, value)
  }
  if (context.request.headers.has('Authorization') && !out.headers.has('Cache-Control')) {
    out.headers.set('Cache-Control', 'private, no-store')
  }
  return out
}
