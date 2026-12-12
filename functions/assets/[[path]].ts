// functions/assets/[[path]].ts
//
// GET /assets/*: the built scripts, stylesheet, fonts and pictures.
//
// Cloudflare Pages answers an address it holds no file for with the app's
// shell (status 200, text/html), and public/_headers gives everything under
// /assets a year and `immutable`. A page from before a deploy that asks for a
// hashed file the deploy removed would therefore be handed the shell as if it
// were the script, and a browser or the edge would keep that for a year.
//
// This handler asks the built files for the address and passes a real file
// through untouched (its year-long header comes from public/_headers). When
// the answer is no file, or is the shell, it answers 404 with no body and
// Cache-Control: no-store, so a missing file is never kept anywhere and a
// later deploy that has it is seen at once. Nothing is read but the built
// files; no database, no sign-in.
import type { Env } from '../types'

/** What a missing file is answered with: no body, and nothing to keep. */
export function missingAsset(): Response {
  return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })
}

/** True when the built files' answer is a real file: found, and not the app's shell. */
export function isRealFile(res: Response): boolean {
  return res.status !== 404 && !(res.headers.get('Content-Type') ?? '').toLowerCase().includes('text/html')
}

const answer: PagesFunction<Env> = async (context) => {
  const res = context.env.ASSETS ? await context.env.ASSETS.fetch(context.request) : await context.next()
  return isRealFile(res) ? res : missingAsset()
}

export const onRequestGet = answer
export const onRequestHead = answer
