// functions/utils/mail/sentWords.ts
//
// The words of a Group email, and of a newsletter sent without the page's saved letter, as they may leave: through the
// letter cleaner (./letterClean), as a saved letter's always are. These requests carry the sender's HTML in the body,
// and the page's own preview cleans it in the browser only, so a request made by hand once reached members' inboxes
// as it was typed: a picture fetched from another site, a form, or an unclosed comment that swallowed the footer and
// its unsubscribe link. What is stored and sent is the cleaner's own output; words it cannot make clean are refused.

import type { SiteEnv } from '../site'
import { errorResponse } from '../response'
import { cleanLetterHtml } from './letterClean'
import { pictureOriginFor } from './pictures'

export const WORDS_NOT_CLEAN = 'This email holds something an email cannot keep. Take out what was pasted from another page, then try again.'
export const WORDS_EMPTY = 'This email has no words yet. Write it, then try again.'

/** The cleaned words, or the 400 that refuses them. */
export async function sentWords(env: SiteEnv, bodyHtml: string): Promise<{ cleaned: string } | Response> {
  const pictureOrigin = pictureOriginFor(env)
  const cleaned = await cleanLetterHtml(bodyHtml, pictureOrigin ? { pictureOrigin } : {})
  if (cleaned === null) return errorResponse(WORDS_NOT_CLEAN, 400)
  if (!cleaned.trim()) return errorResponse(WORDS_EMPTY, 400)
  return { cleaned }
}
