// src/components/dashboard/emailChange.ts
//
// What My LCA needs when a member changes their sign-in email: whether two
// addresses differ, and what a confirmation link said on the way back. The
// sign-in service writes that into the address's "#" part.

/** Whether two addresses differ, letter case and outer spaces aside, as the sign-in service compares them. */
export function emailDiffers(a: string, b: string): boolean {
  return a.trim().toLowerCase() !== b.trim().toLowerCase()
}

/** The words for a confirmation link's answer, or null when the address holds none. */
export function confirmationFromHash(hash: string): string | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  if (params.get('error_code') === 'otp_expired') {
    return 'That link has expired or was already used. To change your email, choose Change email and save again.'
  }
  if (params.get('error')) return 'That link did not work. To change your email, choose Change email and save again.'
  if (params.get('message')?.startsWith('Confirmation link accepted')) {
    return 'One link is confirmed. Now open the link sent to your other email address to finish the change.'
  }
  return null
}
