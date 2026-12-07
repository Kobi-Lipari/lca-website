// src/areas/governance/components/BoardEntryPrompt.tsx
//
// A short reminder on My Profile, while boardBios is on, for someone the
// Board page lists who has no photo or no bio there yet. With
// boardPhotosSelf on it points to their own boxes below; with it off, to an
// LCA admin through the contact form. "Not now" hides it in this browser
// (localStorage, every read and write wrapped, so a browser that blocks
// storage simply shows it again next time). It draws nothing for anyone
// else, or when the seat list cannot be read.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Info } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { getBoardSeats } from '@/lib/api'
import { FEATURES } from '@/lib/features'
import { boardEntryGaps, boardPromptKey, type BoardEntryGap } from '../boardEntries'


/** "photo", "short bio" or "photo and no short bio", after "has no". */
function lacking(gap: BoardEntryGap): string {
  if (gap.needsPhoto && gap.needsBio) return 'photo and no short bio'
  return gap.needsPhoto ? 'photo' : 'short bio'
}

function hiddenBefore(memberId: string): boolean {
  try {
    return window.localStorage.getItem(boardPromptKey(memberId)) === '1'
  } catch {
    return false
  }
}

/**
 * `version` goes up each time the person changes their photo or bio below
 * (BoardPhotoCard's onChanged), so the reminder reads the list again and
 * never says something is missing once it is there. `headingLevel` is 3 on
 * My LCA's roles tab, under the Board heading; 2 everywhere else.
 */
export function BoardEntryPrompt({ memberId, version = 0, headingLevel = 2 }: { memberId: string; version?: number; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 3 ? 'h3' : 'h2'
  const [gap, setGap] = useState<BoardEntryGap | null>(null)
  const [hidden, setHidden] = useState(() => hiddenBefore(memberId))

  useEffect(() => {
    if (hidden) return
    let cancelled = false
    getBoardSeats()
      .then((seats) => {
        if (cancelled) return
        const mine = boardEntryGaps(seats).filter((g) => g.memberId === memberId)
        // The photo and the bio are the person's, so one entry says what every seat they hold needs.
        setGap(mine[0] ?? null)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [memberId, hidden, version])

  if (hidden || !gap) return null

  function notNow() {
    try {
      window.localStorage.setItem(boardPromptKey(memberId), '1')
    } catch {
      // Storage is blocked: hide it for now; it comes back on the next visit.
    }
    setHidden(true)
  }

  return (
    <section aria-labelledby="board-entry-prompt-heading" className="mt-6 rounded-xl border border-lca-gold/50 bg-lca-gold/8 p-5">
      <div className="flex items-start gap-3">
        <Info aria-hidden className="mt-0.5 size-5 flex-shrink-0 text-ink" />
        <div className="min-w-0">
          <Heading id="board-entry-prompt-heading" className="text-base font-bold text-ink">Your entry on the Board page</Heading>
          <p className="mt-1 text-sm text-ink">
            Your entry as {gap.role} has no {lacking(gap)} yet.
            {' '}Members see the Board page to know who to ask, so a photo and a few lines about you help them.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {FEATURES.boardPhotosSelf ? (
              <Button asChild className="min-h-11 px-4">
                <a href="#board-photo-heading">Add them below</a>
              </Button>
            ) : (
              <Button asChild className="min-h-11 px-4">
                <Link to="/contact">Send them to an LCA admin</Link>
              </Button>
            )}
            <Button type="button" variant="outline" className="min-h-11 px-4" onClick={notNow}>Not now</Button>
          </div>
        </div>
      </div>
    </section>
  )
}
