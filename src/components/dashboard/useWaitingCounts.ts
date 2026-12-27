// src/components/dashboard/useWaitingCounts.ts
//
// The counts My LCA's tabs show while dashboardTabs is on, each asked of an
// answer the site already gives and only of a person that answer is for:
//
// - the clubs' requests to announce an event that no sender has taken up
//   (status "asked"), GET /api/admin/mail/announce-requests, for an LCA
//   sender, as Your tools asks it (src/components/dashboard/YourTools.tsx)
// - the club requests waiting for review and the events waiting in LCA
//   review, from My region's answer, GET /api/workspace/region, for an LCA
//   admin and for a regional seat's holder whose account is not a guest's,
//   the people My region's guard lets in; only while clubKeepers is on
// - the addresses on the Not delivered list, GET
//   /api/admin/mail/not-delivered, for an LCA admin and the Media manager,
//   whom Group email shows the list; only while mailTools is on
// - how many items Needs attention holds, GET /api/admin/queue, for who has the
//   Admin panel; only while adminHome is on
//
// Each is asked once a visit, after the page's own answers. A count that
// fails, or that the server answers 403 or 404 for while its switch is off,
// is simply not shown, and nothing is said.
import { useEffect, useState } from 'react'
import { adminGetNotDelivered, adminGetQueue, getOpenAnnounceRequests } from '@/areas/admin/api'
import { getWorkspaceRegion } from '@/areas/clubs/api'
import { FEATURES } from '@/lib/features'

/** Who to ask each count for. */
export interface WaitingAsks {
  readonly announceRequests: boolean
  readonly region: boolean
  readonly notDelivered: boolean
  readonly queue?: boolean
}

/** The counts, each null until known or when it cannot be known. */
export interface WaitingCounts {
  readonly announceRequests: number | null
  readonly clubRequests: number | null
  readonly eventsInReview: number | null
  readonly notDelivered: number | null
  readonly needsAttention: number | null
}

const NONE: WaitingCounts = { announceRequests: null, clubRequests: null, eventsInReview: null, notDelivered: null, needsAttention: null }

export function useWaitingCounts(asks: WaitingAsks, ready: boolean): WaitingCounts {
  const [counts, setCounts] = useState<WaitingCounts>(NONE)
  const region = asks.region && FEATURES.clubKeepers
  const notDelivered = asks.notDelivered && FEATURES.mailTools
  const { announceRequests } = asks
  const queue = !!asks.queue && FEATURES.adminHome

  useEffect(() => {
    if (!ready) return
    let current = true
    const merge = (part: Partial<WaitingCounts>) => {
      if (current) setCounts((was) => ({ ...was, ...part }))
    }
    if (announceRequests) {
      getOpenAnnounceRequests()
        .then((answer) => merge({ announceRequests: answer.requests.filter((r) => r.status === 'asked').length }))
        .catch(() => {})
    }
    if (region) {
      getWorkspaceRegion()
        .then((answer) => merge({
          clubRequests: (answer.clubRequests?.length ?? 0) + (answer.repRequests?.length ?? 0),
          eventsInReview: answer.thisMonth.inReview ?? null,
        }))
        .catch(() => {})
    }
    if (notDelivered) {
      adminGetNotDelivered()
        .then((answer) => merge({ notDelivered: answer.addresses.length }))
        .catch(() => {})
    }
    if (queue) {
      adminGetQueue()
        .then((answer) => merge({ needsAttention: answer.total }))
        .catch(() => {})
    }
    return () => {
      current = false
    }
  }, [ready, announceRequests, region, notDelivered, queue])

  return counts
}
