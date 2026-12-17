// functions/utils/mail/switches.ts
//
// The server half of the mail switches: constants, their type and their
// comments, and nothing else. MAIL_LISTS_ON is the server half of
// mailLists in src/lib/features.ts, which the functions and the workers
// cannot read, MAIL_PAGE_ON that of mailPage, the newsletter's own page,
// MAIL_PAGE_SEND_ON that of mailPageSend, the real Send on that page, and
// MAIL_LATER_ON that of mailLater, sending a letter later;
// MAIL_TOURNAMENTS_ON, LCA tournament email on the same endpoints, has no
// page half until the page's own switch comes with the page;
// MAIL_SENDER names the one service that sends every email.
//
// Two settings follow no switch: WORKERS_PLAN, the hosting plan the mail
// engine's budgets are sized for, and COMPLAINT_STOPS_OTHER_SENDERS, what a
// spam report stops besides the list it was pressed on.
//
// Each caller imports a constant from this file and reads it inside the
// function, at each call, never copied into a variable of its own module,
// so a test can turn it on through a getter on the mocked module, as
// test/integration/public-answer-trim.test.ts does for the trim's
// constants. Nothing here reads a setting of the environment.

/** The services that can send the site's mail: Resend, and from WS16 step 7 Amazon SES, each with its transport. */
export type MailSender = 'resend' | 'ses'

/** The Cloudflare Workers plans the account can be on. */
export type WorkersPlan = 'free' | 'paid'

/**
 * Set: the LCA newsletter list in Group email for the LCA admins, the president and the media manager, the unsubscribe
 * link, the email preferences page, the footer and the one-click headers on every optional email, and the mail engine's
 * rules (the do-not-send list on every send path, no second try of a message that may have gone, the batch sizes of
 * WORKERS_PLAN). Turned on with mailLists in src/lib/features.ts, in the same change;
 * test/unit/mail-switches.test.ts holds the two equal.
 */
export const MAIL_LISTS_ON = true

/**
 * Set: the newsletter's own page on the server, the four methods that read, save and start a letter and list the last
 * ones (functions/api/admin/mail/newsletter/issue.ts, issue/start.ts and issues.ts), which answer 404 while it is unset,
 * before reading anything, and the test of the stored letter, the second form of the newsletter's test
 * (functions/api/admin/mail/newsletter/test.ts), which is refused while it is unset as any body today's form does not
 * take. Turned on with mailPage in src/lib/features.ts, in the same change, and only while MAIL_LISTS_ON is set;
 * test/unit/mail-switches.test.ts holds the two equal and holds it to MAIL_LISTS_ON. Set since the page's own
 * switch-on change; turned off again with mailPage, in one change, and the letters stay in their table.
 */
export const MAIL_PAGE_ON = true

/**
 * Set: the real Send on the newsletter's own page on the server, POST
 * /api/admin/mail/newsletter/issue/send, which answers 404 while it is unset, before
 * reading anything. Turned on with mailPageSend in src/lib/features.ts, in the same
 * change, and only while MAIL_PAGE_ON is set; test/unit/mail-switches.test.ts holds
 * the two equal and holds it to MAIL_PAGE_ON. Whatever it says, the send is refused
 * while MAIL_SENDER is 'resend'. Set since the Send's own switch-on change; turned off
 * again with mailPageSend, in one change, and a send already started finishes.
 * While a send is on its way, turn it off with this pair, never by reverting the change
 * that set it: a revert would leave that send to finish in Group email's plain look.
 */
export const MAIL_PAGE_SEND_ON = true

/**
 * Set: sending the newsletter later on the server (ws16-sending-next.md, Part 1): POST and DELETE
 * /api/admin/mail/newsletter/issue/schedule, which answer 404 while it is unset, before reading anything; the
 * schedule in GET /api/admin/mail/newsletter/issue; a save refused 10 minutes before a scheduled letter's time; a
 * start refused while a letter is scheduled or a newsletter is sending; and Group email's plain newsletter refused
 * while a letter is scheduled. Turned on with mailLater in src/lib/features.ts, in the same change, and only while
 * MAIL_PAGE_SEND_ON is set; test/unit/mail-switches.test.ts holds the two equal and holds it to MAIL_PAGE_SEND_ON. Set
 * since it was added (decision 56, answer 7). Turned off with mailLater, in one change: a letter given a time then
 * stays scheduled and is not sent by itself, and a person sends it by hand.
 */
export const MAIL_LATER_ON = true

/** Set: LCA tournament email on the server, ?kind=tournament on the Newsletter page's endpoints, the email choices page and the worker's later phase; on since the page (WS16 part 3, change E) and its pictures, turned on with mailTournaments in the same change; test/unit/mail-switches.test.ts. */
export const MAIL_TOURNAMENTS_ON = true

/**
 * Set: asking LCA to announce an event (WS16 part 3, change F, decision 96 (5)): every method of
 * functions/api/admin/mail/announce-requests.ts and a Start from a request, which answer 404 while it is unset, before
 * reading anything; on since change G and its pictures. Turned on with mailAsk in src/lib/features.ts, in the same
 * change, and only while MAIL_TOURNAMENTS_ON is set; test/unit/mail-switches.test.ts holds the two equal and holds it
 * to MAIL_TOURNAMENTS_ON.
 */
export const MAIL_ASK_ON = true

/**
 * Set: the mail tools of checkpoint N (decision 107) on the server: the five News post and site banner handler files
 * (functions/api/admin/posts.ts, posts/[id].ts, posts/[id]/image.ts, announcement.ts and announcement/[id].ts) let in
 * the holder of the Media manager seat beside an LCA admin, through requirePostWriter and requirePostReader in
 * functions/utils/auth.ts, and write an Admin activity row for each creation, publishing and deletion of a post or
 * banner, whoever made it. While it is unset those files answer exactly as before and write no such row. Set, turned
 * on in a change of its own with mailTools in src/lib/features.ts, and turned off the same way, the two together;
 * test/unit/mail-switches.test.ts holds the two equal.
 */
export const MAIL_TOOLS_ON = true

/**
 * Set: pictures in a newsletter letter on the server. POST /api/admin/mail/newsletter/picture takes a picture to store
 * on the site's own storage, and the letter cleaner (functions/utils/mail/letterClean.ts) lets in a picture served from
 * the site's own address, when a letter is saved, started from a past letter or a template, or saved as a template.
 * While it is unset the upload answers 404 before anything is read, and the cleaner removes every picture, as before.
 * The pictures already stored are served whatever it says (functions/api/letter-images/[name].ts), so an email already
 * sent keeps its pictures. On since its own switch-on change. Turned on with letterPictures in src/lib/features.ts, in
 * the same change, and off the same way; test/unit/mail-switches.test.ts holds the two equal. Turned off, the cleaner
 * removes the pictures of a letter saved after, and the pictures already sent are still served.
 */
export const MAIL_PICTURES_ON = true

/**
 * Set: the mail archive's page and routes on the server, GET /api/admin/mail-archive, GET /api/admin/mail-archive/[id] and
 * GET /api/admin/mail-archive/[id]/download (functions/api/admin/mail-archive*), which answer 404 while it is unset, before
 * reading anything. Turned on with mailArchive in src/lib/features.ts, in the same change; test/unit/mail-switches.test.ts
 * holds the two equal. The archive Worker (workers/mail-archive) follows no switch: it is deployed and pointed at by hand, and
 * the messages it keeps wait in the database and the bucket until the page is turned on. Ships unset.
 */
export const MAIL_ARCHIVE_ON = false

/**
 * Which service sends every email: 'ses' (Amazon SES) since the cutover, or 'resend' after a move back. It changes
 * only in a pull request of its own (the way back is the same line back to 'resend'), never by a setting, so one
 * deploy and one service send each message. 'ses' only with WORKERS_PLAN 'paid', which
 * test/unit/mail-switches.test.ts holds.
 */
export const MAIL_SENDER: MailSender = 'ses'

/**
 * The plan the account is on, which sizes the mail engine's budgets in ./plan: 'free' until it is confirmed that the account
 * is on Workers Paid, then 'paid' in the change that follows the word. The cutover to Amazon SES waits for 'paid'
 * (WS16 step 7). test/unit/mail-switches.test.ts holds it written once, with either value.
 */
export const WORKERS_PLAN: WorkersPlan = 'paid'

/**
 * Decision 18 of the WS16 plan (D35): a spam report always stops the list it was pressed on, and while this holds it
 * also stops the person's mail from every list that is not one of LCA's main mailers, until they turn that list back
 * on. A setting, as asked; test/unit/mail-switches.test.ts holds it written once, with either value.
 */
export const COMPLAINT_STOPS_OTHER_SENDERS = true
