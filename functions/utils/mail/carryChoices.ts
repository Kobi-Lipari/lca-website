// functions/utils/mail/carryChoices.ts
//
// A member who changes the address on their account keeps what they chose
// about optional email. The mail tables keep one row per address
// (mail_contacts), so without this the new address would start with no
// choices and the member would be back on every list they had left.
//
// What moves with the member, from the old address to the new one:
// - "Stop all optional email from LCA" (optional_off_at), with its time.
// - Every 'out' on a list, with where it came from and when it was made.
//
// What does not move:
// - An 'in'. It adds nobody to a list, and the new address may be shared.
// - A spam report's mark (complained_at). It is a record of what one
//   mailbox reported, not the person's own choice. The 'out' the report
//   wrote on the list it was pressed on moves, as every 'out' does.
// - The do-not-send list (mail_do_not_send). It names dead addresses.
//
// A choice already made at the new address stays when it is the newer one:
// an 'in' made there after the old address's 'out' is the person's later
// word. An older 'in' gives way to the 'out'.
//
// The old address keeps its rows: another account in the family may still
// use it, and a link in mail already sent to it must keep working.

import { normalizeAddress } from '../../../domain/mail/address'
import type { Choice } from '../../../domain/mail/lists'

/** The choice that moves, typed by domain/mail/lists.ts, since no CHECK holds it in the table. */
const OUT: Choice = 'out'

/** Whether two addresses are different mailboxes as the mail tables keep them, both being written. */
export function addressChanged(before: string | null | undefined, after: string | null | undefined): boolean {
  const from = normalizeAddress(before ?? '')
  const to = normalizeAddress(after ?? '')
  return from !== '' && to !== '' && from !== to
}

/**
 * The statements that carry a member's choices from one address to another, to run in one batch with the write of
 * the new address. With nothing to carry they write nothing, not even a contact for the new address. An empty list
 * when the two are the same mailbox or either is empty.
 */
export function carryChoicesStatements(db: D1Database, before: string | null | undefined, after: string | null | undefined): D1PreparedStatement[] {
  if (!addressChanged(before, after)) return []
  const from = normalizeAddress(before as string)
  const to = normalizeAddress(after as string)
  const somethingToCarry = `EXISTS (
      SELECT 1 FROM mail_contacts o
       WHERE o.address = ?1
         AND (o.optional_off_at IS NOT NULL
              OR EXISTS (SELECT 1 FROM mail_list_choices c WHERE c.contact_id = o.id AND c.choice = '${OUT}')))`
  return [
    // The contact for the new address, made the one way every contact is, and only when there is something to carry.
    db.prepare(`INSERT OR IGNORE INTO mail_contacts (id, address) SELECT lower(hex(randomblob(16))), ?2 WHERE ${somethingToCarry}`).bind(from, to),
    // The stop-all. One already set at the new address keeps its own time.
    db
      .prepare(
        `UPDATE mail_contacts
            SET optional_off_at = (SELECT o.optional_off_at FROM mail_contacts o WHERE o.address = ?1)
          WHERE address = ?2 AND optional_off_at IS NULL
            AND EXISTS (SELECT 1 FROM mail_contacts o WHERE o.address = ?1 AND o.optional_off_at IS NOT NULL)`,
      )
      .bind(from, to),
    // Each 'out'. A newer choice at the new address stays as it is.
    db
      .prepare(
        `INSERT INTO mail_list_choices (contact_id, list_id, choice, source, updated_at)
         SELECT n.id, c.list_id, c.choice, c.source, c.updated_at
           FROM mail_contacts o
           JOIN mail_list_choices c ON c.contact_id = o.id AND c.choice = '${OUT}'
           JOIN mail_contacts n ON n.address = ?2
          WHERE o.address = ?1
             ON CONFLICT (contact_id, list_id) DO UPDATE
            SET choice = excluded.choice, source = excluded.source, updated_at = excluded.updated_at
          WHERE mail_list_choices.choice <> excluded.choice
            AND julianday(mail_list_choices.updated_at) <= julianday(excluded.updated_at)`,
      )
      .bind(from, to),
  ]
}
