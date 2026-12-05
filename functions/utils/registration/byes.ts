// functions/utils/registration/byes.ts
//
// The byes a player asks for when entering a tournament: whole round numbers,
// each round counted once, at most one less than the number of rounds, and
// only rounds the tournament has. Entering alone (registrations.ts, the
// waitlist included), entering in a family checkout (registrations/batch.ts)
// and changing an entry's byes afterwards (registrations/[id].ts) all check
// here, so they cannot drift apart. Each route answers in its own words.

export type ByeRequest =
  | { ok: true; byeRounds: number[] }
  | { ok: false; problem: 'malformed' }
  | { ok: false; problem: 'too-many'; maxByes: number }
  | { ok: false; problem: 'no-such-round'; round: number }

/**
 * Checks the rounds a request asked to sit out. `input` is whatever the
 * request sent; nothing sent means no byes. A round asked for twice is kept
 * once, and the answer lists the rounds in order.
 */
export function checkByeRequest(input: unknown, rounds: number): ByeRequest {
  const requested = input ?? []
  if (!Array.isArray(requested) || requested.some((r) => typeof r !== 'number' || !Number.isInteger(r))) {
    return { ok: false, problem: 'malformed' }
  }
  const byeRounds = [...new Set(requested as number[])].sort((a, b) => a - b)
  const maxByes = rounds - 1
  if (byeRounds.length > maxByes) return { ok: false, problem: 'too-many', maxByes }
  const round = byeRounds.find((r) => r < 1 || r > rounds)
  if (round !== undefined) return { ok: false, problem: 'no-such-round', round }
  return { ok: true, byeRounds }
}
