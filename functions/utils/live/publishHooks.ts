// functions/utils/live/publishHooks.ts
//
// What a publish does after it has changed something: the round-ready emails (WS07). afterPublish queues them through
// enqueueRoundAlerts (functions/utils/live/roundAlerts.ts) and answers the dedupe keys of the rows it is about, so the
// route can hand them to sendRoundAlerts through waitUntil and the five-minute worker can retry what fails.
//
// The route calls it only for a publish that changed something, with the sections that publish showed for the first
// time and with the request's own `notify`; the alerts module decides whether anyone is emailed (nothing unless
// notify is true and roundAlerts' server half is on), so a publish without the flag, a repeat, and a take-back queue
// nothing. Tests swap the property for a stand-in, so it stays one object with one function.
import { enqueueRoundAlerts } from './roundAlerts'

export interface PublishedRound {
  tournamentId: string
  round: number
  /** The sections this publish showed for the first time. */
  sectionIds: readonly string[]
  /** The request's `notify`, as sent; anything but true means no emails. */
  notify: boolean
}

/** What the hook hands back: the keys of the queued rows, for the immediate send. */
export interface PublishHookResult {
  keys: string[]
}

export const publishHooks: { afterPublish: (db: D1Database, published: PublishedRound) => Promise<PublishHookResult | void> } = {
  afterPublish: async (db, published) => {
    const queued = await enqueueRoundAlerts(db, {
      tournamentId: published.tournamentId,
      round: published.round,
      sectionIds: published.sectionIds,
      notify: published.notify,
    })
    return { keys: queued.keys }
  },
}
