// domain/news/mirrorDisplay.ts
//
// How a post copied from the LCA Facebook page reads where its stored words
// would say nothing or say the same thing twice. Nothing here changes a
// post's words: a placeholder headline gives way to a plainer one, and a
// preview that only repeats the headline is left off.
//
// Plain code with no imports.

/** The two headlines the sync writes for a post with no words (mirroredTitle, functions/utils/news/sync.ts). */
const PLACEHOLDERS: Readonly<Record<string, string>> = {
  'Photo post': 'A photo from Facebook',
  'Post from our Facebook page': 'A post on Facebook',
}

/** The headline to show: the stored one, or a plainer one in place of the sync's placeholder. */
export function shownTitle(row: { title: string; source: string }): string {
  return row.source === 'facebook' ? PLACEHOLDERS[row.title] ?? row.title : row.title
}

/** A post copied with no words of its own: the sync gave it a placeholder headline, and nothing follows it. */
export function saysNothing(row: { title: string; summary: string; source: string }): boolean {
  return row.source === 'facebook' && row.title in PLACEHOLDERS && (flat(row.summary) === '' || flat(row.summary) === row.title)
}

const flat = (text: string) => text.replace(/\s+/g, ' ').trim()

/**
 * The preview under a headline: nothing when it only repeats the headline, and
 * what follows when it opens with the headline's whole sentence.
 */
export function shownSummary(title: string, summary: string): string {
  const head = flat(title)
  const words = flat(summary)
  if (words === head) return ''
  if (/[.!?]$/.test(head) && words.startsWith(`${head} `)) return words.slice(head.length + 1)
  return summary
}
