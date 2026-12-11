// functions/utils/live/publishHooks.ts
//
// SEAM, not yet wired: what a publish does after it has changed something. The round-ready emails belong here:
// once the branch that builds functions/utils/live/roundAlerts.ts has merged, afterPublish calls
//   enqueueRoundAlerts(db, { tournamentId, round, sectionIds, notify })
// and passes the keys to sendRoundAlerts through waitUntil, exactly as that module describes. Until then it does
// nothing, so a publish emails no one. The route calls it only for a publish that changed something and only
// with the request's own `notify`; the route never decides whether to email, the alerts module does.
export interface PublishedRound {
  tournamentId: string
  round: number
  sectionIds: readonly string[]
  /** The request's `notify`, as sent; anything but true means no emails. */
  notify: boolean
}

export const publishHooks: { afterPublish: (db: D1Database, published: PublishedRound) => Promise<void> } = {
  afterPublish: async () => {},
}
