// domain/contracts/newsletter.ts
// The contracts of the newsletter's own page (WS16 part two, page step 3):
// its four methods, behind requireListMailer, each answering 404
// { error: 'Not found' } while MAIL_PAGE_ON is unset:
// - GET /api/admin/mail/newsletter/issue, the LCA newsletter's open letter,
//   with who wrote to it last and when;
// - PUT /api/admin/mail/newsletter/issue, a save of that letter, cleaned
//   and held to the version the page read, and the 409 that refuses an old
//   version, or a letter sent or set aside meanwhile, with who and when;
// - POST /api/admin/mail/newsletter/issue/start, a new letter from a blank
//   one, one of LCA's starters, a past letter or a newsletter sent from the
//   plain tab, setting the open letter aside when it holds words;
// - GET /api/admin/mail/newsletter/issues, the last letters and sends,
//   without their words;
// - since page step 6, the second form of POST
//   /api/admin/mail/newsletter/test, a test of the stored letter to the
//   signed-in account's own address, taken only while MAIL_PAGE_ON is set;
// - since sending later (ws16-sending-next.md, Part 1), POST and DELETE
//   /api/admin/mail/newsletter/issue/schedule, which give the open letter a
//   Central day and time or take it away ("Do not send it"), and the
//   schedule in GET .../issue's `later`, each only while MAIL_LATER_ON is
//   set.
// The newsletter tab's own contracts are in ./mail.ts, and these are not
// among them, since the page and the tab are switched apart.
//
// Response schemas are strict, like the other contracts. The requests are
// loose, as every request schema is, so a key a page sends beside the ones
// named here passes through and is ignored; a new letter's source that
// names both a past letter and a send is refused rather than read as one.
import { z } from 'zod'
import { EVENT_KINDS } from '../mail/eventFacts'
import { STARTER_IDS, SUBJECT_MAX, TEMPLATE_NAME_MAX, templateNameAsStored } from '../mail/letter'
import { idSchema, storedTimestampSchema } from './common'

/**
 * The most characters a letter's month, subject and inbox preview line keep once trimmed. The subject's is the newsletter
 * tab's, kept in domain/mail/letter.ts since change D so the worker reads it without this file.
 */
export const MONTH_LABEL_MAX = 40
export { SUBJECT_MAX }
export const PREHEADER_MAX = 150

/**
 * The most characters an id a request names may hold. A letter's id is 32 hex characters, and a send's is "campaign-"
 * and the time in base 36, 17 characters, as every send from Group email's tab is made; a send made from the
 * newsletter's own page has "campaign-", the time in base 36, "-" and 8 hex characters, 26 in all. So an id of
 * megabytes never reaches the database.
 */
export const REQUEST_ID_MAX = 64

/**
 * An id a request names, the letter a save read or the past letter or send a start copies from: idSchema held to
 * REQUEST_ID_MAX. Both checks abort, so an empty id and an id over the bound are answered in the field's own words,
 * as a number is.
 */
const requestIdSchema = idSchema.min(1, { abort: true }).max(REQUEST_ID_MAX, { abort: true })

/**
 * Whether a text holds a line break or any other control character: every one below a space, delete, those from
 * U+0080 to U+009F, and the line and paragraph separators; or one of the nine characters that force the direction or
 * the order in which what follows is drawn, U+202A to U+202E and U+2066 to U+2069, which can make a subject read
 * reversed in an inbox. The subject becomes an email's header and the layout writes all three fields, so none of them
 * may hold one. Kept on purpose: the zero width joiner and non-joiner and the variation selector U+FE0F, which emoji of
 * several parts need; the left-to-right, right-to-left and Arabic letter marks, which right-to-left text needs and
 * which force nothing; the zero width space; and the soft hyphen.
 */
function holdsControl(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i)
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f) || code === 0x2028 || code === 0x2029) return true
    if ((code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069)) return true
  }
  return false
}

/**
 * A letter's plain field: words, trimmed, held to its length and to one line; empty while the letter is written. Since
 * change F, a request's subject (./announceRequests.ts) is read through it too.
 */
export const plainField = (name: string, max: number) =>
  z
    .string({ error: `Write the ${name} as words.` })
    .trim()
    .max(max, `Keep the ${name} to ${max} characters.`)
    .refine((text) => !holdsControl(text), `Write the ${name} on one line, with no line break, tab or other hidden character.`)

const monthLabelSchema = plainField('month', MONTH_LABEL_MAX)
const subjectSchema = plainField('subject', SUBJECT_MAX)
const preheaderSchema = plainField('inbox preview line', PREHEADER_MAX)

/** A version as the server counts it: 1 when a letter is made, one more at each write. */
const versionSchema = z.number().int().positive()

/** The words for a save's version that is not a whole number from 0, the 0 a page sends with no letter read. */
const VERSION_WORDS = 'Give the version of the letter you read.'

/** One letter as the server keeps it: its words are the cleaner's own, and its times are the database's. */
export const newsletterLetterSchema = z.strictObject({
  id: idSchema,
  version: versionSchema,
  monthLabel: z.string(),
  subject: z.string(),
  preheader: z.string(),
  bodyHtml: z.string(),
  createdAt: storedTimestampSchema,
  updatedAt: storedTimestampSchema,
  /** "Add the official LCA logo" (migration 0086): present, and false, only on a letter a person turned it off for. */
  logo: z.literal(false).optional(),
})

/**
 * A letter's time, as the server keeps it: send_at in UTC, in the form of the table's other times, which the page reads
 * in Central; who gave it, by name (null once that account is gone); and when.
 */
export const newsletterScheduleSchema = z.strictObject({
  sendAt: storedTimestampSchema,
  scheduledBy: z.string().nullable(),
  scheduledAt: storedTimestampSchema,
})

/**
 * Who a letter given a time goes to, as stored on it (rule 21): past members too or not, and the typed addresses, which
 * only an LCA admin or the President seat's holder is given (rule 22); anyone else gets null and the count alone.
 */
export const newsletterStoredChoiceSchema = z.strictObject({
  alsoEnded: z.boolean(),
  extraEmails: z.array(z.string()).nullable(),
  extraCount: z.number().int().min(0),
})

/**
 * Sending later, in GET .../issue while MAIL_LATER_ON is set and a letter is open: where it stands, read from its row at
 * the request (rule 19): 'scheduled', 'not_sent_yet' from 15 minutes past its time, and 'draft' for a letter with no time
 * or more than 6 hours past it, whether or not the worker has run; its time, or null for a draft; why a letter given a
 * time was not sent, or null; who it goes to, when that is stored, or null; and the facts the Send's question warns with
 * (rule 16): the words are the same as the last newsletter that reached anyone, the words are still the ones the letter
 * was given (its own Start's, a built-in starter untouched, or none), which the worker would hold as unchanged (rules 13
 * to 15), and another newsletter reached people in the last 12 hours; and the time of that last newsletter, as the table keeps its times (the time asked for when
 * the schedule sent it, else when it was made), from which the page offers the next date, or null when none has gone.
 */
export const newsletterLaterSchema = z.strictObject({
  status: z.enum(['draft', 'scheduled', 'not_sent_yet']),
  schedule: newsletterScheduleSchema.nullable(),
  heldReason: z.string().nullable(),
  choice: newsletterStoredChoiceSchema.nullable(),
  sameAsLastSent: z.boolean(),
  sameAsStarted: z.boolean(),
  sentInLast12Hours: z.boolean(),
  lastSentAt: storedTimestampSchema.nullable(),
})

/**
 * A club tournament announcement's club and event (WS16 part 3, change B), in GET .../issue?kind=tournament while a
 * letter is open: the club's id and name, read now (none for one of LCA's own events, or once the club is gone); the
 * event's facts copied at Start (domain/mail/eventFacts.ts), or null for a letter that carries none; whether the live
 * facts now differ from that copy, with the words the page shows then (FACTS_CHANGED_WORDS), else null; and the lasting
 * cause that would hold it now other than changed facts (ANNOUNCEMENT_HELD_WORDS' keys), or null.
 */
export const newsletterAnnouncementSchema = z.strictObject({
  clubId: z.string().nullable(),
  clubName: z.string().nullable(),
  event: z.record(z.string(), z.unknown()).nullable(),
  factsChanged: z.boolean(),
  factsChangedWords: z.string().nullable(),
  eventFault: z.string().nullable(),
})

/**
 * GET /api/admin/mail/newsletter/issue, and POST .../issue/start's 201: the open letter, or null when there is none;
 * its state in a word, 'draft' for an open letter and 'none' without one; and the name of the person who wrote to it
 * last and when, the name read from their account at each read, null once that account is gone. While MAIL_LATER_ON is
 * set and a letter is open, GET adds `later`.
 */
export const newsletterIssueResponseSchema = z.strictObject({
  issue: newsletterLetterSchema.nullable(),
  state: z.enum(['none', 'draft']),
  lastSavedBy: z.string().nullable(),
  lastSavedAt: storedTimestampSchema.nullable(),
  later: newsletterLaterSchema.optional(),
  announcement: newsletterAnnouncementSchema.optional(),
})

/**
 * PUT /api/admin/mail/newsletter/issue's body: the letter the page read, by its id and version, or id null for the
 * first save when the page read no letter; the three plain fields; and the letter as the page holds it, which the
 * server cleans before it stores anything.
 */
export const newsletterIssueSaveRequestSchema = z.looseObject({
  id: z.union([requestIdSchema, z.null()], { error: 'Name the letter you read, or none for a new one.' }),
  version: z.number({ error: VERSION_WORDS }).int(VERSION_WORDS).min(0, VERSION_WORDS),
  monthLabel: monthLabelSchema,
  subject: subjectSchema,
  preheader: preheaderSchema,
  bodyHtml: z.string({ error: 'Add the letter as HTML.' }),
  /** A club tournament announcement only (change B): true copies its event's live facts again, as a Start would. */
  takeEventFacts: z.boolean({ error: 'Say whether to take the event\'s new details.' }).optional(),
  /** The newsletter's "Add the official LCA logo" (migration 0086): left out, a save leaves the choice as it is. */
  logo: z.boolean({ error: 'Say whether to add the official LCA logo.' }).optional(),
})

/**
 * POST /api/admin/mail/newsletter/picture's 200: a picture's address on the site's own storage, and its width and height
 * in pixels as read from the file (domain/mail/letterPictures.ts).
 */
export const newsletterPictureResponseSchema = z.strictObject({
  src: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
})

/**
 * PUT /api/admin/mail/newsletter/issue's 200: the letter's id and its new version, when it was saved, and the stored
 * letter when the cleaner changed what the page sent, so the page can show what is kept; null when it is what was sent.
 */
export const newsletterIssueSavedResponseSchema = z.strictObject({
  id: idSchema,
  version: versionSchema,
  savedAt: storedTimestampSchema,
  bodyHtml: z.string().nullable(),
})

/**
 * PUT /api/admin/mail/newsletter/issue's 409, a save that wrote nothing, and POST .../issue/start's, a start that wrote
 * nothing: why, 'changed' when someone wrote to the letter after the page read it (two first saves at once among them),
 * 'sent' or 'set_aside' when it was sent or a new letter took its place meanwhile; who did it, by name, null once their
 * account is gone; and when. The words the page sent stay on the page; nothing of them is in the answer. Since sending
 * later: 'scheduled' (a start while the letter holds a time: who gave it, and when), 'sending' (a start or a time while a
 * newsletter is sending: who sent it, and when) and 'closed' (a save once a scheduled letter has closed for changes: who
 * scheduled it, and when).
 */
export const newsletterIssueRefusedSchema = z.strictObject({
  error: z.string(),
  reason: z.enum(['changed', 'sent', 'set_aside', 'scheduled', 'sending', 'closed']),
  changedBy: z.string().nullable(),
  changedAt: storedTimestampSchema,
})

const CHOOSE_WORDS = 'Choose a blank letter, a starter, a past letter or a past newsletter.'

/** How many of a start's or a save's sources an object names: a past letter, a send, a saved template. One alone is read. */
const sourcesNamed = (from: object) => ['issueId', 'campaignId', 'templateId', 'requestId'].filter((key) => key in from).length

/**
 * Where a new letter's words come from: a blank letter or one of LCA's starters by its id, a past letter of the list, a
 * send on the list, or a saved template of the list. Since WS16 part 3, change F, also a representative's request at the
 * version read ({ requestId, version }), on LCA tournament email alone.
 */
const startFromSchema = z
  .union(
    [
      z.enum(STARTER_IDS), z.looseObject({ issueId: requestIdSchema }), z.looseObject({ campaignId: requestIdSchema }), z.looseObject({ templateId: requestIdSchema }),
      // The version is checked by the handler, after the switch, so a Start from a request while requests are off is 404.
      z.looseObject({ requestId: requestIdSchema, version: versionSchema.optional() }),
    ],
    { error: CHOOSE_WORDS },
  )
  .refine((from) => typeof from === 'string' || sourcesNamed(from) === 1, CHOOSE_WORDS)

const EVENT_WORDS = 'Name the event by its kind, tournament or listing, and its id.'
const CLUB_WORDS = 'Name the club by its id.'
/** The longest event id a Start takes: a partner listing's id is made from its whole name and its start date. */
const EVENT_ID_MAX = 300

/**
 * POST /api/admin/mail/newsletter/issue/start's body: where the words come from, and the month the new letter is for;
 * since WS16 part 3, change B, for a club tournament announcement (?kind=tournament) alone, the event it is about and,
 * for a partner listing, the club it is for. The newsletter refuses both in words.
 */
export const newsletterIssueStartRequestSchema = z.looseObject({
  from: startFromSchema,
  monthLabel: monthLabelSchema,
  event: z.strictObject({ kind: z.enum(EVENT_KINDS, { error: EVENT_WORDS }), id: z.string({ error: EVENT_WORDS }).min(1, EVENT_WORDS).max(EVENT_ID_MAX, EVENT_WORDS) }, { error: EVENT_WORDS }).optional(),
  clubId: z.string({ error: CLUB_WORDS }).min(1, CLUB_WORDS).max(REQUEST_ID_MAX, CLUB_WORDS).optional(),
})

/** A day as the events read writes it, "YYYY-MM-DD". */
const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

/**
 * GET /api/admin/mail/newsletter/issue/start?kind=tournament's answer (WS16 part 3, change D): the events one may start
 * a club tournament announcement for, soonest first, at most 100, each with its public columns alone and how many
 * announcements it had; one at two is not available, with a note in words.
 */
export const newsletterEventsResponseSchema = z.strictObject({
  events: z
    .array(
      z.strictObject({
        kind: z.enum(EVENT_KINDS),
        id: z.string().min(1),
        name: z.string().min(1),
        startDate: daySchema,
        endDate: daySchema,
        city: z.string().nullable(),
        clubId: z.string().nullable(),
        clubName: z.string().nullable(),
        announcements: z.number().int().nonnegative(),
        available: z.boolean(),
        note: z.string().nullable(),
      }),
    )
    .max(100),
})

/**
 * One of the last newsletters, without its words: a letter sent or set aside, by its id and its send's, or a send on
 * the list that has no letter, by its send's alone. Its month ('' for a send with no letter), its subject, its state in
 * a word (a send's own status, or 'set_aside'), when (the send, or the setting aside), who by, as the open letter
 * names a person, and how many it went to, as the newsletter tab counts a send; null for a letter never sent.
 */
export const lastNewsletterSchema = z.strictObject({
  issueId: idSchema.nullable(),
  campaignId: idSchema.nullable(),
  monthLabel: z.string(),
  subject: z.string(),
  state: z.enum(['sending', 'completed', 'failed', 'set_aside']),
  at: storedTimestampSchema,
  by: z.string().nullable(),
  totalRecipients: z.number().int().nonnegative().nullable(),
})

/** GET /api/admin/mail/newsletter/issues: the last 20 at most, newest first. */
export const newsletterIssuesResponseSchema = z.strictObject({
  issues: z.array(lastNewsletterSchema).max(20),
})

const LAST_REMOVE_WORDS = 'Name one newsletter to remove: its letter, or its send.'

/**
 * DELETE /api/admin/mail/newsletter/issues's body: one of the last newsletters, by its letter's id, or by its send's id
 * for a send with no letter, never both. A letter never sent is deleted; a sent one only leaves the list, for everyone.
 */
export const newsletterIssueRemoveRequestSchema = z
  .looseObject({
    issueId: requestIdSchema.optional(),
    campaignId: requestIdSchema.optional(),
  })
  .refine((body) => (body.issueId === undefined) !== (body.campaignId === undefined), LAST_REMOVE_WORDS)

/** The 200 of that remove: 'deleted' for a letter never sent, 'hidden' for a sent one taken out of the list. */
export const newsletterIssueRemovedResponseSchema = z.strictObject({
  removed: z.enum(['deleted', 'hidden']),
})

/** The longest name a saved template may have, once cleaned (domain/mail/letter.ts), and the most a list shows at once: functions/utils/mail/issues.ts holds the same. */
export { TEMPLATE_NAME_MAX }
export const TEMPLATES_MAX = 40

const TEMPLATE_NAME_WORDS = 'Write a name for the template.'
const TEMPLATE_VERSION_WORDS = 'Give the version of the template you read.'
const TEMPLATE_FROM_WORDS = 'Save the letter on the page, or one past newsletter, as a template.'

/**
 * A saved template's name: words, needed, held to TEMPLATE_NAME_MAX and to one line, cleaned first as
 * templateNameAsStored cleans it (accents joined, the marks nobody sees taken out, trimmed), so two names a person reads
 * alike are stored and compared alike. The page counts a name's characters through the same function.
 */
const templateNameSchema = z
  .string({ error: TEMPLATE_NAME_WORDS })
  .transform(templateNameAsStored)
  .pipe(
    z
      .string()
      .min(1, TEMPLATE_NAME_WORDS)
      .max(TEMPLATE_NAME_MAX, `Keep the template's name to ${TEMPLATE_NAME_MAX} characters.`)
      .refine((text) => !holdsControl(text), 'Write the template\'s name on one line, with no line break, tab or other hidden character.')
      // An empty name is refused once, by min above; one of joiners, braille blanks or spaces alone, here, in the same words.
      .refine((text) => text === '' || text.replace(/\u200D|\uFE0F|\u2800/g, '').trim() !== '', TEMPLATE_NAME_WORDS),
  )

const templateVersionSchema = z.number({ error: TEMPLATE_VERSION_WORDS }).int(TEMPLATE_VERSION_WORDS).min(1, TEMPLATE_VERSION_WORDS)
/** A saved template's id as a rename or a remove names it, held to REQUEST_ID_MAX, answered in words as a test's letter is. */
const templateIdSchema = z.string({ error: 'Name the template.' }).min(1, 'Name the template.').max(REQUEST_ID_MAX, 'Name the template.')

/**
 * POST /api/admin/mail/newsletter/templates's body: the name, and either the letter as the page holds it now
 * (bodyHtml), which the server cleans as a save's, or one past newsletter by the id its row carries (from), never both.
 */
export const newsletterTemplateSaveRequestSchema = z
  .looseObject({
    name: templateNameSchema,
    bodyHtml: z.string({ error: 'Add the letter as HTML.' }).optional(),
    from: z.union([z.looseObject({ issueId: requestIdSchema }), z.looseObject({ campaignId: requestIdSchema })], { error: TEMPLATE_FROM_WORDS }).optional(),
  })
  .refine((body) => (body.bodyHtml === undefined) !== (body.from === undefined) && (body.from === undefined || sourcesNamed(body.from) === 1), TEMPLATE_FROM_WORDS)

/** PUT /api/admin/mail/newsletter/templates's body: the template by its id and the version read, and its new name. */
export const newsletterTemplateRenameRequestSchema = z.looseObject({
  id: templateIdSchema,
  version: templateVersionSchema,
  name: templateNameSchema,
})

/** DELETE /api/admin/mail/newsletter/templates's body: the template by its id and the version read. It is taken out of the list, never deleted. */
export const newsletterTemplateRemoveRequestSchema = z.looseObject({
  id: templateIdSchema,
  version: templateVersionSchema,
})

/** One saved template, without its words: its name, when it was saved, by whom by first name (null once that account is gone), and its version. */
export const newsletterTemplateSchema = z.strictObject({
  id: idSchema,
  name: z.string(),
  savedAt: storedTimestampSchema,
  by: z.string().nullable(),
  version: versionSchema,
})

/** GET /api/admin/mail/newsletter/templates: the shown ones, newest first, TEMPLATES_MAX at most. */
export const newsletterTemplatesResponseSchema = z.strictObject({
  templates: z.array(newsletterTemplateSchema).max(TEMPLATES_MAX),
})

/** The 201 of a save and the 200 of a rename: the template as it now stands. */
export const newsletterTemplateSavedResponseSchema = z.strictObject({
  template: newsletterTemplateSchema,
})

/** The 200 of a remove. */
export const newsletterTemplateRemovedResponseSchema = z.strictObject({
  removed: z.literal(true),
})

/** The 409 of a rename or a remove that changed nothing: someone wrote to the template after it was read, by name, and when. */
export const newsletterTemplateChangedSchema = z.strictObject({
  error: z.string(),
  changedBy: z.string().nullable(),
  changedAt: storedTimestampSchema,
})

/** The words for a test's letter that is not one the server can name. */
const TEST_LETTER_WORDS = 'Name the letter to test.'

/**
 * POST /api/admin/mail/newsletter/test's second form, from the newsletter's own page (WS16 part two, page step 6),
 * taken only while MAIL_PAGE_ON is set: the stored letter by its id and the version the page holds, and nothing else.
 * The words sent are the stored letter's and the address is the signed-in account's, so neither is read from the
 * body; a key beside the two passes through and is ignored, a `to` among them. Its refusals: the save's 409
 * (newsletterIssueRefusedSchema) for a letter changed, sent or set aside since that version; 404 for a letter that is
 * not the newsletter's; and the shared error bodies for the rest, each in words.
 */
export const newsletterTestLetterRequestSchema = z.looseObject({
  issueId: z.string({ error: TEST_LETTER_WORDS }).min(1, TEST_LETTER_WORDS).max(REQUEST_ID_MAX, TEST_LETTER_WORDS),
  version: z.number({ error: VERSION_WORDS }).int(VERSION_WORDS).min(1, VERSION_WORDS),
})

/** That form's 200: the test went to the mail service, and to which address, the signed-in account's own. */
export const newsletterTestLetterResponseSchema = z.strictObject({
  sent: z.literal(true),
  to: z.string(),
})

/** The words for a letter to send that is not one the server can name. */
const SEND_LETTER_WORDS = 'Name the letter to send.'

/** The words for each of the widened send's fields when it is of the wrong kind. */
const SEND_ENDED_WORDS = 'Say yes or no to members whose membership has ended.'
const SEND_EXTRAS_WORDS = 'Give the extra addresses as a list.'
const SEND_COUNT_WORDS = 'Say yes or no to counting only.'
const SEND_KEEP_WORDS = 'Say yes or no to keeping the extra addresses.'

/**
 * POST /api/admin/mail/newsletter/issue/send, the real Send from the newsletter's own page, taken only while
 * MAIL_PAGE_SEND_ON is set: the stored letter by its id and the version the page holds, and nothing typed. The words
 * sent are the stored letter's at that version; a `subject`, `bodyHtml` or `to` beside the two passes through and is
 * never read. Its 201 is the newsletter send's own (newsletterResponseSchema in ./mail); its 409 for a letter changed,
 * sent or set aside since that version is the save's (newsletterIssueRefusedSchema); the rest are the shared error
 * bodies, each in words.
 *
 * Since decision 85 one send may be widened: `alsoEnded` adds the past members (decision 85 took a membership that
 * has ended; since decision 86 also an account that never had a membership here; the field's name is kept), and
 * `extraEmails` adds addresses typed or pasted in, checked as Group email checks its own (each an address), at most
 * 1,000 (NEWSLETTER_MAX_EXTRA_EMAILS in domain/mail/typedAddresses.ts; Group email keeps 200). With `countOnly` the handler writes nothing and answers newsletterSendCountResponseSchema: how many the
 * send would reach for that choice, counted by the code the send uses. Left out, false or empty, the send is the list's
 * alone, as before.
 *
 * Sending later (decision 91): `keepStoredExtras`, on a draft, sends to the typed addresses kept with the letter's
 * choice, which the server reads from the letter and never from the body, so the media manager, who sees how many and
 * not which, may send to them. Sent together with `extraEmails` it is refused (400).
 */
export const newsletterSendRequestSchema = z.looseObject({
  issueId: z.string({ error: SEND_LETTER_WORDS }).min(1, SEND_LETTER_WORDS).max(REQUEST_ID_MAX, SEND_LETTER_WORDS),
  version: z.number({ error: VERSION_WORDS }).int(VERSION_WORDS).min(1, VERSION_WORDS),
  alsoEnded: z.boolean({ error: SEND_ENDED_WORDS }).optional(),
  extraEmails: z.array(z.string({ error: SEND_EXTRAS_WORDS }), { error: SEND_EXTRAS_WORDS }).optional(),
  countOnly: z.boolean({ error: SEND_COUNT_WORDS }).optional(),
  keepStoredExtras: z.boolean({ error: SEND_KEEP_WORDS }).optional(),
})

/** The words for a schedule's day and time when they are not text. */
const SCHEDULE_DAY_WORDS = 'Pick a day.'
const SCHEDULE_TIME_WORDS = 'Pick a time.'

/**
 * POST /api/admin/mail/newsletter/issue/schedule, taken only while MAIL_LATER_ON is set: the open letter by its id and
 * the version the page read, a Central day "YYYY-MM-DD" and time "HH:MM" on the 24-hour clock (refused in words by the
 * server when they are not in that form, name no such day or hour, or have passed), and who it goes to: `alsoEnded` and
 * `extraEmails` as the Send takes them. Left out, each keeps what the letter has stored; `extraEmails` only from an LCA
 * admin or the President seat's holder.
 */
export const newsletterScheduleRequestSchema = z.looseObject({
  issueId: z.string({ error: SEND_LETTER_WORDS }).min(1, SEND_LETTER_WORDS).max(REQUEST_ID_MAX, SEND_LETTER_WORDS),
  version: z.number({ error: VERSION_WORDS }).int(VERSION_WORDS).min(1, VERSION_WORDS),
  day: z.string({ error: SCHEDULE_DAY_WORDS }).max(20, SCHEDULE_DAY_WORDS),
  time: z.string({ error: SCHEDULE_TIME_WORDS }).max(20, SCHEDULE_TIME_WORDS),
  alsoEnded: z.boolean({ error: SEND_ENDED_WORDS }).optional(),
  extraEmails: z.array(z.string({ error: SEND_EXTRAS_WORDS }), { error: SEND_EXTRAS_WORDS }).optional(),
})

/** DELETE /api/admin/mail/newsletter/issue/schedule, "Do not send it": the letter by its id and the version the page read. */
export const newsletterUnscheduleRequestSchema = z.looseObject({
  issueId: z.string({ error: SEND_LETTER_WORDS }).min(1, SEND_LETTER_WORDS).max(REQUEST_ID_MAX, SEND_LETTER_WORDS),
  version: z.number({ error: VERSION_WORDS }).int(VERSION_WORDS).min(1, VERSION_WORDS),
})

/** The 200 of a time given or taken away: the letter's new version and its time, null once "Do not send it" took it. */
export const newsletterScheduleResponseSchema = z.strictObject({
  version: versionSchema,
  schedule: newsletterScheduleSchema.nullable(),
})

/** The count-only answer of the Send: how many would get the newsletter for the choice asked about. */
export const newsletterSendCountResponseSchema = z.strictObject({
  willGet: z.number().int().min(0),
})

export type NewsletterLetter = z.infer<typeof newsletterLetterSchema>
export type NewsletterIssueResponse = z.infer<typeof newsletterIssueResponseSchema>
export type NewsletterIssueSaveRequest = z.infer<typeof newsletterIssueSaveRequestSchema>
export type NewsletterIssueSavedResponse = z.infer<typeof newsletterIssueSavedResponseSchema>
export type NewsletterPictureResponse = z.infer<typeof newsletterPictureResponseSchema>
export type NewsletterIssueRefused = z.infer<typeof newsletterIssueRefusedSchema>
export type NewsletterIssueStartRequest = z.infer<typeof newsletterIssueStartRequestSchema>
export type NewsletterEventsResponse = z.infer<typeof newsletterEventsResponseSchema>
export type LastNewsletter = z.infer<typeof lastNewsletterSchema>
export type NewsletterIssuesResponse = z.infer<typeof newsletterIssuesResponseSchema>
export type NewsletterIssueRemoveRequest = z.infer<typeof newsletterIssueRemoveRequestSchema>
export type NewsletterIssueRemovedResponse = z.infer<typeof newsletterIssueRemovedResponseSchema>
export type NewsletterTestLetterRequest = z.infer<typeof newsletterTestLetterRequestSchema>
export type NewsletterTemplateSaveRequest = z.infer<typeof newsletterTemplateSaveRequestSchema>
export type NewsletterTemplateRenameRequest = z.infer<typeof newsletterTemplateRenameRequestSchema>
export type NewsletterTemplateRemoveRequest = z.infer<typeof newsletterTemplateRemoveRequestSchema>
export type NewsletterTemplate = z.infer<typeof newsletterTemplateSchema>
export type NewsletterTemplatesResponse = z.infer<typeof newsletterTemplatesResponseSchema>
export type NewsletterTemplateSavedResponse = z.infer<typeof newsletterTemplateSavedResponseSchema>
export type NewsletterTemplateRemovedResponse = z.infer<typeof newsletterTemplateRemovedResponseSchema>
export type NewsletterTemplateChanged = z.infer<typeof newsletterTemplateChangedSchema>
export type NewsletterTestLetterResponse = z.infer<typeof newsletterTestLetterResponseSchema>
export type NewsletterSendRequest = z.infer<typeof newsletterSendRequestSchema>
export type NewsletterSendCountResponse = z.infer<typeof newsletterSendCountResponseSchema>
export type NewsletterSchedule = z.infer<typeof newsletterScheduleSchema>
export type NewsletterStoredChoice = z.infer<typeof newsletterStoredChoiceSchema>
export type NewsletterLater = z.infer<typeof newsletterLaterSchema>
export type NewsletterAnnouncement = z.infer<typeof newsletterAnnouncementSchema>
export type NewsletterScheduleRequest = z.infer<typeof newsletterScheduleRequestSchema>
export type NewsletterUnscheduleRequest = z.infer<typeof newsletterUnscheduleRequestSchema>
export type NewsletterScheduleResponse = z.infer<typeof newsletterScheduleResponseSchema>
