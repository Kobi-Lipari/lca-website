// functions/utils/busy.ts
//
// The hourly cap for a public door that costs something when called again and
// again (an outside lookup, a payment page, a message). It counts with the
// shared limiter and refuses only when the hour's count is used up: a limiter
// that cannot count never closes these doors.
import type { Env } from '../types'
import { limit } from './rateLimit'
import { errorResponse } from './response'

export const BUSY_WORDS = 'Too many tries from here. Try again in an hour.'

export async function tooBusy(env: Env, request: Request, route: string, perHour: number, key?: string): Promise<Response | null> {
  const counted = await limit(env, request, route, { perHour, key })
  return !counted.ok && counted.status === 429 ? errorResponse(BUSY_WORDS, 429) : null
}
