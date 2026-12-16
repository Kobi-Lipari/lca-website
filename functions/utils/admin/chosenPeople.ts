// functions/utils/admin/chosenPeople.ts
//
// A letter to chosen people from the Media manager seat (decision 110, ws16-mail-page-plan-v2.md section 8, S2). The
// campaign endpoints admit the newsletter's senders (requireListMailer): the LCA admins and the President seat's
// holder as before, and, while MAIL_LISTS_ON is set, the Media manager seat's holder. The seat's holder is held to
// three rules:
// - members picked by name only: typed addresses stay with the LCA admins and the President seat;
// - a test goes to their own account's address alone, as the newsletter's test does;
// - of the sends, only the newsletter's and the announcements' (each has a list) and their own letters to chosen
//   people, never another person's (decision 109).
import { MAIL_LISTS_ON } from '../mail/switches'
import { listMailerStanding } from '../mail/listMailers'

/** The words when the Media manager seat's holder sends typed addresses. */
export const SEAT_TYPED_REFUSED = 'Typed addresses are for LCA admins and the President seat. Pick members by name.'

/** The words when the Media manager seat's holder asks for a test to another address. */
export const SEAT_TEST_OWN_ONLY = 'A test goes to your own email address.'

/**
 * True when the person sends as the Media manager seat's holder alone: not an LCA admin and not the President seat's
 * holder. Read at each request, after the guard has admitted them.
 */
export async function sendsAsSeatOnly(db: D1Database, member: { id: string; role: string }): Promise<boolean> {
  return (await listMailerStanding(db, member, MAIL_LISTS_ON)) === 'media_manager'
}

/** The condition on email_campaigns that keeps the seat's holder to list sends and their own letters; binds their id. */
export const SEAT_SEES = '(list_id IS NOT NULL OR created_by = ?)'
