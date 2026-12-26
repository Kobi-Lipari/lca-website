// src/areas/events/roundsOrder.ts
//
// The order of the cards on an event's Rounds tab (the roundsResultsFirst
// switch). Before the first pairing the tab is set-up work, so it keeps the
// order it always had: the schedule, pairing, publishing, the manual
// override, then the results. Once any round is paired the director is
// entering results and then pairing the next round, so those two come first
// and the schedule, which was set before the event, goes last. Nothing is
// hidden or removed in either order. No React and no calls
// (test/unit/rounds-order.test.ts).

/** One card of the Rounds tab. */
export type RoundsCard = 'schedule' | 'pair' | 'publish' | 'manual' | 'results'

/** The order the tab always had, and still has before the first pairing. */
export const ROUNDS_ORDER_SETUP: readonly RoundsCard[] = ['schedule', 'pair', 'publish', 'manual', 'results']

/** The order once a round is paired: results, then pairing the next round. */
export const ROUNDS_ORDER_PLAYING: readonly RoundsCard[] = ['results', 'pair', 'publish', 'manual', 'schedule']

/**
 * The cards in the order the tab draws them. `switchOn` is the roundsResultsFirst switch; `pairedGames` is how many
 * boards the event has, in any section and any round, byes included.
 */
export function roundsOrder(switchOn: boolean, pairedGames: number): readonly RoundsCard[] {
  return switchOn && pairedGames > 0 ? ROUNDS_ORDER_PLAYING : ROUNDS_ORDER_SETUP
}
