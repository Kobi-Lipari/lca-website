// functions/utils/admin/observerRoles.ts
//
// The roles that see Admin to read only, written once. ../auth.ts reads it
// (isObserver, which the guards ask), and so does the rule of who may send
// the newsletter (../mail/listMailers.ts), which the scheduled-jobs worker
// will import; so this file imports nothing but a type, and the worker takes
// in no other code through it.
import type { MemberRole } from './permissions'

/** Roles with the admin panel in view-only mode. */
export const OBSERVER_ROLES: MemberRole[] = ['lca_observer', 'lca_officer']
