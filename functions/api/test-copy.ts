// functions/api/test-copy.ts
//
// TEST COPY, NOT FOR MERGE. Says what this copy can do: payments are 'test'
// only when the preview holds a Stripe test key, and 'off' otherwise.
import type { Env } from '../types'

export const onRequestGet: PagesFunction<Env> = async (context) =>
  Response.json({
    payments: context.env.STRIPE_SECRET_KEY?.startsWith('sk_test_') ? 'test' : 'off',
    mail: 'off',
  }, { headers: { 'Cache-Control': 'no-store' } })
