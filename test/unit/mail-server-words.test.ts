// test/unit/mail-server-words.test.ts
//
// serverWords in src/lib/serverWords.ts, and the letter pages' refusalWords built on it: a page shows the server's own words
// for a refusal, and its own sentence for anything the server did not say. The browser's words for a dropped
// connection ("Failed to fetch", "Load failed") and a proxy's answer ("Request failed (502)") are never shown.
import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/http'
import { serverWords } from '@/lib/serverWords'
import { refusalWords } from '@/areas/admin/mail/peopleLetter'

const FALLBACK = 'No test was sent. Try again.'

describe('the words a page shows for a failed call', () => {
  it('are the server\'s own for a refusal in this API\'s shape', () => {
    const refusal = new ApiError('Add a subject before sending.', 400)
    expect(serverWords(refusal, FALLBACK)).toBe('Add a subject before sending.')
    expect(refusalWords(refusal, FALLBACK)).toBe('Add a subject before sending.')
  })

  it('are the page\'s own for a dropped connection', () => {
    expect(serverWords(new TypeError('Failed to fetch'), FALLBACK)).toBe(FALLBACK)
    expect(refusalWords(new TypeError('Load failed'), FALLBACK)).toBe(FALLBACK)
  })

  it('are the page\'s own for an answer that was not the server\'s, such as a proxy\'s page', () => {
    expect(serverWords(new ApiError('Request failed (502)', 502, { fromApi: false }), FALLBACK)).toBe(FALLBACK)
    expect(refusalWords(new ApiError('The server returned an unreadable response.', 200, { fromApi: false }), FALLBACK)).toBe(FALLBACK)
  })

  it('are the page\'s own for anything that is no error at all', () => {
    expect(serverWords(undefined, FALLBACK)).toBe(FALLBACK)
    expect(serverWords('words', FALLBACK)).toBe(FALLBACK)
  })
})
