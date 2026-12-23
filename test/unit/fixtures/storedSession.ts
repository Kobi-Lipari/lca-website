// What a signed-in browser holds: the sign-in library's stored session, under a name that starts with "sb-". With
// lazyAuth on, a page asks the library who is signed in at the start only when that is there (src/lib/authClient.ts), so
// a test whose stand-in library answers with a session needs it too, as every signed-in visitor has it. Importing this
// file puts it in place before each test; a test file that clears the storage itself calls keepStoredSession after.
import { beforeEach } from 'vitest'

export function keepStoredSession(): void {
  window.localStorage.setItem('sb-stand-in-auth-token', '{}')
}

beforeEach(keepStoredSession)
