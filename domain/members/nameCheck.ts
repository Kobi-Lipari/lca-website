// domain/members/nameCheck.ts
//
// Admin's "Names to check" (behind nameParts): the list of members whose
// first and last name the rules of nameParts.ts could only guess, and the
// step that splits the names stored before the parts existed. The sizes the
// server and the page share, and the words the page says. It imports
// nothing that touches the database or the page.

import type { NameDoubt } from './nameParts'

/** The most names to check one read answers; a confirmed name leaves the list, so the next read brings the next. */
export const NAME_CHECK_PAGE = 100

/** The most stored names one request of the split step reads; the page sends the requests in turn. */
export const NAMES_SPLIT_PER_REQUEST = 200

/** Why a name needs a check, in a few words each. */
export const DOUBT_WORDS: Record<NameDoubt, string> = {
  oneWord: 'one word',
  manyWords: 'three or more words',
  particle: 'a word like "de" or "van"',
  suffix: 'a suffix like "Jr." or "III"',
  hyphen: 'a hyphen',
  initial: 'an initial',
  allCapitals: 'all capital letters',
  allSmall: 'all small letters',
  case: 'a word that may need a capital inside it',
  email: 'an email address',
  title: 'a title like "Dr."',
  commas: 'more than one comma',
  characters: 'characters a name rarely has',
}

const known = (doubt: string): doubt is NameDoubt => Object.prototype.hasOwnProperty.call(DOUBT_WORDS, doubt)

/** "Why: three or more words, an initial." for the doubts given, or null for none the page knows. */
export function doubtLine(doubts: readonly string[]): string | null {
  const words = doubts.filter(known).map((d) => DOUBT_WORDS[d])
  return words.length > 0 ? `Why: ${words.join(', ')}.` : null
}

/** "No names to check.", "1 name to check." or "12 names to check." */
export function toCheckWords(count: number): string {
  if (count === 0) return 'No names to check.'
  return `${count.toLocaleString('en-US')} ${count === 1 ? 'name' : 'names'} to check.`
}

/** "1 name is not split into a first and last name yet." or "340 names are ...", or null for none. */
export function notSplitWords(count: number): string | null {
  if (count === 0) return null
  return count === 1
    ? '1 name is not split into a first and last name yet.'
    : `${count.toLocaleString('en-US')} names are not split into a first and last name yet.`
}

/** The counts of a run of the split step, summed. */
export interface SplitCounts {
  sure: number
  toCheck: number
}

/** "Split 200 so far." while the split step runs. */
export function splitProgressWords(counts: SplitCounts): string {
  return `Split ${(counts.sure + counts.toCheck).toLocaleString('en-US')} so far.`
}

/** "Done. 300 split for sure, 40 to check." */
export function splitDoneWords(counts: SplitCounts): string {
  return `Done. ${counts.sure.toLocaleString('en-US')} split for sure, ${counts.toCheck.toLocaleString('en-US')} to check.`
}

/** "Stopped. 200 split for sure, 10 to check. Split them again to go on." */
export function splitStoppedWords(counts: SplitCounts): string {
  return `Stopped. ${counts.sure.toLocaleString('en-US')} split for sure, ${counts.toCheck.toLocaleString('en-US')} to check. Choose Split them again to go on.`
}

/** "Saved: Ava Sample." once a name is confirmed or fixed. */
export function savedWords(fullName: string): string {
  return `Saved: ${fullName.replace(/\.$/, '')}.`
}
