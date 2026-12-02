// functions/api/admin/mail/newsletter/issues.ts
//
// GET /api/admin/mail/newsletter/issues: the LCA newsletter's last letters
// and sends, at most 20, newest first, without their words, for the chooser
// on the newsletter's own page (WS16 part two, page step 3), for the people
// requireListMailer admits. Its contract is in domain/contracts/newsletter.ts.
// While MAIL_PAGE_ON is unset it answers 404 { error: 'Not found' } first,
// before it reads the request, the session or the database, as the page's
// other methods do; then the guard.
//
// Each is named as a list needs it (lastIssues in
// functions/utils/mail/issues.ts): the month, the subject, its state in a
// word, when, who by, by name as the open letter names a person, and for a
// send how many it went to, the count the newsletter tab already gives. No
// reader's address and no other count. A saved template is never among them,
// shown or removed (the templates endpoint beside this one lists those).
//
// Since WS16 part 3, change A (decision 96), every method takes ?kind=: no
// kind, or 'newsletter', is the LCA newsletter as before, and 'tournament'
// a club tournament announcement on LCA tournament email, the same way on
// that list (letterListOf in functions/utils/mail/newsletterAnswers.ts),
// asked right after the page's 404 and before the guard, reading the
// address alone: 400 in words for a kind not known, and 404 for
// 'tournament' while MAIL_TOURNAMENTS_ON is unset.
import type { Env } from '../../../../types'
import type { NewsletterIssuesResponse } from '../../../../../domain/contracts/newsletter'
import { isResponse, requireListMailer } from '../../../../utils/auth'
import { lastIssues } from '../../../../utils/mail/issues'
import { letterListOf, pageNotFound } from '../../../../utils/mail/newsletterAnswers'
import { MAIL_PAGE_ON } from '../../../../utils/mail/switches'
import { handleOptions, jsonResponse } from '../../../../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!MAIL_PAGE_ON) return pageNotFound()
  const listId = letterListOf(context.request)
  if (listId instanceof Response) return listId
  const authed = await requireListMailer(context.request, context.env)
  if (isResponse(authed)) return authed

  const body: NewsletterIssuesResponse = { issues: await lastIssues(context.env.DB, listId) }
  return jsonResponse(body)
}
