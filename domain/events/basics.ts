// domain/events/basics.ts
//
// The plain checks on an event's dates and numbers, shared by the create and
// edit endpoints and by the forms that send to them, so the form says the
// problem under its field and the server refuses what a form let through.
// No React and no calls.

/** The fewest and the most rounds the forms offer. */
export const ROUNDS_MIN = 1
export const ROUNDS_MAX = 20

export const END_BEFORE_START_MESSAGE = 'The end date is before the start date. Pick an end date on or after the start date, or leave it blank for a one-day event.'
export const ROUNDS_MESSAGE = `Rounds must be a whole number from ${ROUNDS_MIN} to ${ROUNDS_MAX}.`
export const MAX_PLAYERS_MESSAGE = 'Max players must be a whole number of 1 or more, or left blank for no limit.'

/** Whether an end date (YYYY-MM-DD) falls before the start date. A blank end date is a one-day event, never a problem. */
export function endBeforeStart(date: string | null | undefined, endDate: string | null | undefined): boolean {
  if (!date || !endDate) return false
  return endDate < date
}

/** Whether a round count is one the forms offer: a whole number from ROUNDS_MIN to ROUNDS_MAX. */
export function roundsOk(rounds: number): boolean {
  return Number.isInteger(rounds) && rounds >= ROUNDS_MIN && rounds <= ROUNDS_MAX
}

/** Whether a max players box holds nothing (no limit) or a whole number of 1 or more. */
export function maxPlayersOk(text: string): boolean {
  if (text.trim() === '') return true
  const n = Number(text)
  return Number.isInteger(n) && n >= 1
}
