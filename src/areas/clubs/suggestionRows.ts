// src/areas/clubs/suggestionRows.ts
//
// What the keeper's rows for visitors' suggestions (WS09 step 28,
// src/areas/clubs/components/SuggestionRows.tsx) share with the pages that
// draw them: a row's shape, the words of the list's question mark, and when
// a page draws the list, and the line a row passed on to the LCA admins
// after 14 days carries (WS09 step 29).
import { useState } from 'react'

import { errorWords } from '@/areas/clubs/region'
import { ApiError, resolveClubSuggestion } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { FIX_WORDS, RESOLVED_WORDS } from '@domain/clubs/suggestion'
import type { OpenSuggestion } from '@domain/contracts'

/** A row as the list draws it: the suggestion, with its club. */
export interface SuggestionRow extends OpenSuggestion {
  clubId: string
  clubName: string
}

/**
 * The line of a row passed on to the LCA admins after 14 days with no answer: "Passed to the LCA admins on Mon, Nov 23,
 * 2026", the day in Central time with its weekday, by the site's own date helper.
 */
export function passedOnWords(passedOnAt: string): string {
  return `Passed to the LCA admins on ${formatDate(passedOnAt, { year: true, stored: 'utc' })}`
}

/** What the list's mark holds. */
export const ROWS_HELP: ReadonlyArray<readonly [string, string]> = [
  ['Suggestions', 'A visitor sent each of these from the club\'s page. Fix the listing, reply, or choose Not an issue. Until each is answered, the club cannot be marked still accurate.'],
  ['Reply', 'Your reply goes to the visitor from LCA\'s own address, so they never see yours and you never see theirs.'],
] as const

/**
 * Whether the page draws the list: from the first draw that has a row, and
 * on after its last row has gone, so its status and its heading, where the
 * focus goes, stay on the page. With no row from the start it is never drawn.
 */
export function useRowsShown(hasRows: boolean): boolean {
  const [ever, setEver] = useState(hasRows)
  if (hasRows && !ever) setEver(true)
  return ever || hasRows
}


/** The status a 409 answers with: the suggestion was handled already, so the row leaves the list. */
export function handledElsewhere(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 409 || err.status === 404)
}

/**
 * The suggestions a keeper chose to fix on a club's page. Nothing is sent
 * until the listing is saved; `saved` then marks each applied. `first` is a
 * row chosen on My region before the page opened.
 */
export function useSuggestionFix(clubId: string, first?: number) {
  const [pending, setPending] = useState<ReadonlySet<number>>(() => new Set(first === undefined ? [] : [first]))
  const [closed, setClosed] = useState<ReadonlySet<number>>(() => new Set())
  const [said, setSaid] = useState('')

  function start(id: number) {
    setPending((now) => new Set(now).add(id))
    setSaid(FIX_WORDS)
  }

  async function saved() {
    for (const id of pending) {
      let words: string = RESOLVED_WORDS.applied
      try {
        await resolveClubSuggestion(clubId, id, { action: 'apply' })
      } catch (err) {
        if (!handledElsewhere(err)) {
          setSaid(`The listing is saved, but the suggestion is still open: ${errorWords(err)} Save again to close it.`)
          continue
        }
        words = errorWords(err)
      }
      setSaid(words)
      setClosed((now) => new Set(now).add(id))
      setPending((now) => new Set([...now].filter((other) => other !== id)))
    }
  }

  return { pending, closed, said, start, saved }
}

export type SuggestionFix = ReturnType<typeof useSuggestionFix>
