// domain/mail/announceRequests.ts
//
// The statuses of a representative's request that LCA announce an event
// (decision 96 (5)), as announce_requests.status holds them (migration
// 0076). The column has no CHECK, since a later migration could not rebuild
// the table to change one, so this constant is the one list, checked in
// code. No handler reads or writes the table before change F.
// test/unit/mail-event-facts.test.ts holds it.

/** Asked, being written, sent, withdrawn by the representative, or declined by LCA. */
export const ANNOUNCE_REQUEST_STATUSES = ['asked', 'being_written', 'sent', 'withdrawn', 'declined'] as const
export type AnnounceRequestStatus = (typeof ANNOUNCE_REQUEST_STATUSES)[number]
