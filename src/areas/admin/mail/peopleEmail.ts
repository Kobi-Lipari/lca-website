// src/areas/admin/mail/peopleEmail.ts
//
// The email a letter to chosen people is sent as, for the letter page's preview (SidePreview's `render`): the site's one
// email layout, renderEmail in domain/mail/emailLayout.ts, which the server's wrapBrandedEmail sends it through, with
// the subject as its heading and no list footer, since a letter to chosen people is not on a list. So the page draws the
// very email the server sends rather than a copy of its look.

import { renderEmail, writtenBody } from '@domain/mail/emailLayout'
import type { PreviewLetter } from '@/areas/admin/newsletter/SidePreview'

/** The letter as the server sends it, for this site's own address. */
export function peopleEmail(letter: PreviewLetter, siteUrl: string): string {
  return renderEmail({ siteUrl, heading: letter.subject.trim(), body: writtenBody(letter.bodyHtml) })
}
