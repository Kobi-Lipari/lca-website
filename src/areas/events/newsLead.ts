// src/areas/events/newsLead.ts
//
// Which post leads the News page (newsLeadCard): the pinned one, else the newest with a photo near the top of the list, else
// the newest as it is. The lead can so be older than a post under it, which is why the page calls it "Top story" and the list
// under it "More news", never "Latest" or "Older posts".
import type { LatestRow, PinnedRow } from '@domain/contracts'
import { saysNothing } from '@domain/news/mirrorDisplay'

/** How far down the list the lead card looks for a post with a photo before it takes the newest as it is. */
const LEAD_WITHIN = 4

/** The post that leads, or null when no post has words of its own. */
export function leadOf(pinned: PinnedRow | null, items: readonly LatestRow[]): LatestRow | null {
  const told = items.filter((row) => !saysNothing(row))
  return pinned ?? told.slice(0, LEAD_WITHIN).find((row) => row.image_url) ?? told[0] ?? null
}
