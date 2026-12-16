// domain/mail/typedAddresses.ts
//
// How many addresses one email may add by typing or pasting them in, and the
// words of the refusal for more. Read by the newsletter's Send and schedule
// (functions/api/admin/mail/newsletter/issue/send.ts and schedule.ts, through
// typedAddresses in functions/utils/admin/campaigns.ts) and by the page's
// "Add people" box (src/areas/admin/newsletter/SendQuestion.tsx), so both
// hold the same number. Group email keeps its own limit of 200,
// MAX_EXTRA_EMAILS in functions/utils/admin/campaigns.ts. Nothing is
// imported here, so the site and the server can both read this file.

/** The most addresses one newsletter send may add by typing or pasting them ("Add people", decisions 85 and 86). */
export const NEWSLETTER_MAX_EXTRA_EMAILS = 1000

/** The refusal for more typed-in addresses than `max`, the number written with a comma: "At most 1,000 typed-in addresses per email". */
export function tooManyTypedWords(max: number): string {
  return `At most ${max.toLocaleString('en-US')} typed-in addresses per email`
}
