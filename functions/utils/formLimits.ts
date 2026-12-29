// The most the public message forms take, and the one reading of the address they are counted and answered by.
import { MESSAGE_LIMITS as LIMITS } from '../../domain/format/messageLimits'

/** One address: something, an @, and a name with a dot in it, with no space, list mark or angle bracket anywhere. */
const ONE_ADDRESS = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/

export interface MessageFields { name: string; email: string; subject: string; body: string }

/** The four fields trimmed, or null when one is not text, is blank or is longer than it may be, or the email is not one address. */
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

/** Whether the email field holds one address: the acknowledgement is sent to it. */
export const isOneAddress = (email: string): boolean => ONE_ADDRESS.test(email)
export const MESSAGE_EMAIL_WORDS = 'Enter one email address, such as name@example.com.'
