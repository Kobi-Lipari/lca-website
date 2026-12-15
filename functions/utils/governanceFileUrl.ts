// functions/utils/governanceFileUrl.ts
//
// The address of a governance document's file, for the "PDF address" an editor may give (governanceTidy): an https web
// address, at most 500 characters, with no spaces, markup, quotes or sign-in details. Blank means no file.
export const FILE_URL_REFUSAL = 'PDF address must be a plain web address starting with https:// (no spaces, no sign-in details), up to 500 characters.'

/** Whether a value is a file address this site will keep: https only, plain, within its limit. */
export function validFileUrl(value: string): boolean {
  if (value.length > 500) return false
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f-\u009f\s<>"'`\\]/.test(value)) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && /^https:\/\//i.test(value) && !url.username && !url.password
  } catch {
    return false
  }
}
