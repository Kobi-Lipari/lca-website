// domain/members/changeEmail.ts
//
// The words of an LCA admin's change to a member's sign-in email, read by the
// server (functions/api/admin/members/[id]/email.ts) and by the window that
// asks for it.

/** What POST /api/admin/members/:id/email answers when the change was made. */
export interface ChangeEmailResult {
  email: string
  /** Whether the notice to each address went. */
  notified: { old: boolean; new: boolean }
  /** False when the change was made but its activity log line could not be written. */
  recorded: boolean
}

export const CHANGE_EMAIL_WORDS = {
  invalid: 'Enter a whole email address, like name@example.org.',
  ownAccount: 'Change your own email on My LCA.',
  admin: "An LCA admin's email can't be changed here. They change it themselves on My LCA.",
  child: "A child's profile can't be changed here. It uses the parent's email.",
  noSignIn: 'This member has no sign-in account, so there is no sign-in email to change.',
  changed: 'Their email changed after this list was loaded. Reload the page and try again.',
  same: 'That is already their email.',
  taken: 'Another account already uses that email.',
  unreachable: 'The sign-in service could not be reached. Nothing was changed. Try again in a moment.',
  failed: 'The email could not be changed. Nothing was changed. Try again in a moment.',
  unsure: 'The change failed and we could not confirm which email they sign in with now. Try the same change again.',
  half: (to: string, from: string) =>
    `Only part of the change was made. They now sign in with ${to}, but the member list still shows ${from}. Try the same change again to finish it.`,
}
