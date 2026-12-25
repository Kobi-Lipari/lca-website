// functions/api/admin/campaigns/test.ts
import type { Env } from '../../../types'
import { isResponse, requireListMailer } from '../../../utils/auth'
import { SEAT_TEST_OWN_ONLY, sendsAsSeatOnly } from '../../../utils/admin/chosenPeople'
import { sendTestEmail } from '../../../utils/admin/campaigns'
import { sentWords } from '../../../utils/mail/sentWords'
import { errorResponse, handleOptions, jsonResponse, parseJsonBody } from '../../../utils/response'
import { EMAIL_ADDRESS } from '../../../../domain/format/emailAddress'

interface TestSendBody {
  email?: string
  subject?: string
  bodyHtml?: string
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const authResult = await requireListMailer(context.request, context.env)
  if (isResponse(authResult)) return authResult

  const body = await parseJsonBody<TestSendBody>(context.request)
  if (!body?.email?.trim() || !EMAIL_ADDRESS.test(body.email.trim())) {
    return errorResponse('A valid email address is required', 400)
  }
  if (!body.subject?.trim() || !body.bodyHtml?.trim()) {
    return errorResponse('subject and bodyHtml are required', 400)
  }
  // The Media manager seat's holder tests to their own account's address alone, as the newsletter's test does.
  if (await sendsAsSeatOnly(context.env.DB, authResult.member)) {
    const own = (authResult.member.email ?? '').trim().toLowerCase()
    if (!own || body.email.trim().toLowerCase() !== own) return errorResponse(SEAT_TEST_OWN_ONLY, 403)
  }

  // The test shows what a send would send: the letter cleaner's output.
  const words = await sentWords(context.env, body.bodyHtml)
  if (words instanceof Response) return words

  // Prefixed so it's unmistakable in the recipient's inbox that this isn't
  // a real send to the full list.
  const result = await sendTestEmail(
    context.env,
    body.email.trim(),
    `[TEST] ${body.subject.trim()}`,
    words.cleaned,
  )

  // 424, not 502: on the live domain the host puts its own page in place of a 502, and the words are lost (decision 84).
  if (!result.ok) {
    if (result.fromSes) console.warn(`group email test: not sent, ${result.error}`)
    return errorResponse(`Failed to send test email: ${result.error}`, 424)
  }

  return jsonResponse({ sent: true })
}