// The most the public message forms take, and the one reading of the address they are counted and answered by.
const LIMITS = { name: 200, email: 254, subject: 200, body: 10_000 } as const

export interface MessageFields { name: string; email: string; subject: string; body: string }

/** The four fields trimmed, or null when one is not text, is blank or is longer than it may be. */
export function messageFields(input: unknown): MessageFields | null {
  const given = (input ?? {}) as Record<string, unknown>
  const out = {} as MessageFields
  for (const key of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    const value = given[key]
    if (typeof value !== 'string') return null
    const trimmed = value.trim()
    if (!trimmed || trimmed.length > LIMITS[key]) return null
    out[key] = trimmed
  }
  return out
}

export const MESSAGE_FIELDS_WORDS = 'All fields are required, and each must be a reasonable length'
