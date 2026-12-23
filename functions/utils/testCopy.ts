// functions/utils/testCopy.ts
//
// TEST COPY, NOT FOR MERGE. This branch shows made-up events on a preview
// address, on the test database. Three things a copy must never do are
// stopped here in code, whatever keys the preview environment holds: send
// mail, take a real payment, or change a sign-in account, which the previews
// share with the live site.

export const TEST_COPY = true
export const TEST_COPY_NO_MAIL = 'Test copy: mail is off.'

/** Stripe is reached only with a test key; with any other key no request is made. */
export const testCopyStripeFetch = async (url: string, init: RequestInit): Promise<Response> => {
  const auth = new Headers(init.headers).get('Authorization') ?? ''
  if (!auth.startsWith('Bearer sk_test_')) {
    return new Response(JSON.stringify({ error: { message: 'Test copy: payments are off.' } }), { status: 503 })
  }
  return fetch(url, init)
}

/** The sign-in service may be read, never written: only GET goes out with the service key. */
export const testCopySignInFetch = (send: typeof fetch): typeof fetch => async (input, init) => {
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  if (method !== 'GET') {
    return new Response(JSON.stringify({ code: 'test_copy', msg: 'Test copy: sign-in accounts are not changed.' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    })
  }
  return send(input, init)
}
