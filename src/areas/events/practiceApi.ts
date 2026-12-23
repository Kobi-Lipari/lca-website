// src/areas/events/practiceApi.ts
// TEST COPY, NOT FOR MERGE. The calls the practice page makes.
import { authHeaders } from '@/lib/http'

export async function practiceCall<T>(key: string, body?: object): Promise<T> {
  const answer = await fetch('/api/practice', {
    method: body ? 'POST' : 'GET',
    headers: { ...(await authHeaders()), 'X-Practice-Key': key },
    body: body ? JSON.stringify(body) : undefined,
  })
  const read = (await answer.json().catch(() => ({ error: 'The copy did not answer. Try again.' }))) as T & { error?: string }
  if (!answer.ok) throw new Error(read.error ?? 'That did not work. Try again.')
  return read
}

export async function testCopyPayments(): Promise<string> {
  return ((await (await fetch('/api/test-copy')).json()) as { payments: string }).payments
}
