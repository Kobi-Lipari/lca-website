// src/areas/admin/seatWords.ts
//
// What Admin asks before a board seat's holder is removed, on Board seats and in the Members table. Ending a term takes
// away what the seat opens for its holder at once (the seat's inbox, and for some seats the mail archive, the sponsors,
// the site's photos or group email), so one press of a small button no longer does it without a question.

/** Asked before one holder is removed from a seat. */
import { ROLE_LABELS, type MemberRole } from '@/areas/admin/roles'

export function removeHolderQuestion(memberName: string, seatRole: string): string {
  return `Remove ${memberName} from ${seatRole}? Their term ends now, and they lose what the seat opens for them. Their account stays, and you can give them the seat again.`
}

/** Asked before every holder of a shared seat is removed at once. */
export function vacateSeatQuestion(seatRole: string, holders: number): string {
  return `Remove all ${holders} holders of ${seatRole}? Each term ends now, and they lose what the seat opens for them. Their accounts stay.`
}

/** What each site role opens, for the question asked before a role is changed and saved. */
const ROLE_OPENS: Record<MemberRole, string> = {
  member: 'It opens their own My LCA page, with nothing in Admin or Workspace.',
  lca_auditor: 'It opens the member lookup, to check whether someone is a current member.',
  lca_officer: 'It opens the Admin panel to look at, with help requests, bylaws and minutes to work on, and the member lookup.',
  lca_observer: 'It opens the Admin panel to look at, with help requests, bylaws, minutes and email to entrants to work on, and the member lookup.',
  club_rep: 'It opens their club\u2019s page and events, and the member lookup.',
  tournament_director: 'It opens running tournaments, and the member lookup.',
  lca_admin: 'It opens the whole Admin panel: every member, money, events, email and site settings, and other people\u2019s roles.',
}

export function roleChangeQuestion(name: string, from: MemberRole, to: MemberRole, self: boolean): { message: string; confirmLabel: string } {
  if (self && from === 'lca_admin' && to !== 'lca_admin') {
    return {
      message: `You are about to remove your own admin access by changing your role to ${ROLE_LABELS[to]}. You lose the Admin panel at once and cannot give it back yourself. Another LCA admin would have to restore it.`,
      confirmLabel: 'Remove my admin access',
    }
  }
  return { message: `Change ${name} to ${ROLE_LABELS[to]}? ${ROLE_OPENS[to]}`, confirmLabel: 'Change role' }
}

export function roleSavedWords(name: string, role: MemberRole): string {
  return `${name} is now ${ROLE_LABELS[role]}. Saved.`
}
