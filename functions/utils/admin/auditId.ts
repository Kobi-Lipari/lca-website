// functions/utils/admin/auditId.ts
//
// A new admin_audit_log row's id, the one recordAdminAction in ./audit.ts
// makes, for a row written inside another statement's batch: the scheduled
// send's row and the scheduled-jobs worker's held row
// (functions/utils/mail/lists.ts and functions/utils/mail/later.ts). It
// imports nothing, so the worker takes in no more than this to write one,
// and none of ./audit.ts, which the worker is kept from.

/** A new row's id, as recordAdminAction makes one, for a row written inside another statement's batch. */
export function auditId(): string {
  return `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}
