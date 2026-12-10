// The unit tests' stand-in sign-in clients hand out sessions that are never
// written to the page's storage, as the real library writes them. The site
// treats a page with no stored session as signed out before the library
// loads (mayHaveSession in src/lib/authClient.ts), so in every test that
// question is answered "maybe", which keeps the library's own first read the
// one that decides, as it did before. The tests of the signed-out first
// render ask the real one (test/unit/auth-lazy-first-render.test.tsx).
import { vi } from 'vitest'

vi.mock('@/lib/authClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/authClient')>()),
  mayHaveSession: () => true,
}))
