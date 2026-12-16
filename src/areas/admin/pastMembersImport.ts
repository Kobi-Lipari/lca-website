// src/areas/admin/pastMembersImport.ts
//
// The plain parts of Admin's "Add past members" (decision 103), apart from
// its panel (components/PastMembersImport.tsx) so they can be read and
// tested alone: the pieces of a pasted list, the requests they go in, and
// the words the panel says. Counts only: nothing here keeps an address.
import {
  PAST_MEMBERS_PER_REQUEST,
  PAST_MEMBERS_PER_RUN,
  type PastMemberCounts,
} from '@domain/members/pastMember'

/**
 * The pieces of a list as the person gave it: split on spaces, commas, semicolons and line breaks, each trimmed, the
 * empty ones dropped. The server decides which are addresses.
 */
export function piecesOf(text: string): string[] {
  return text.split(/[\s,;]+/).map((piece) => piece.trim()).filter((piece) => piece !== '')
}

/** The pieces in requests of PAST_MEMBERS_PER_REQUEST, in order. */
export function requestsOf(pieces: readonly string[]): string[][] {
  const out: string[][] = []
  for (let i = 0; i < pieces.length; i += PAST_MEMBERS_PER_REQUEST) out.push(pieces.slice(i, i + PAST_MEMBERS_PER_REQUEST))
  return out
}

/** A count written with a comma for thousands, as "2,000". */
export const countWords = (n: number) => n.toLocaleString('en-US')

/** The refusal of a list longer than one run takes, or null when it fits. */
export function tooManyWords(pieces: number): string | null {
  if (pieces <= PAST_MEMBERS_PER_RUN) return null
  return `This list has ${countWords(pieces)} entries. Add at most ${countWords(PAST_MEMBERS_PER_RUN)} at a time.`
}

/** The progress line: "Checked 150 of 760." */
export function progressWords(checked: number, total: number): string {
  return `Checked ${countWords(checked)} of ${countWords(total)}.`
}

/** The counts in words: added, already and not an address always; the other three when there are any. */
export function countsWords(counts: PastMemberCounts): string {
  const parts = [`Added ${countWords(counts.added)}.`, `Already had an account ${countWords(counts.already)}.`, `Not an address ${countWords(counts.notAddress)}.`]
  if (counts.signInOnly > 0) parts.push(`Has a sign-in but no account: ${countWords(counts.signInOnly)}.`)
  if (counts.doNotSend > 0) parts.push(`On the do-not-send list: ${countWords(counts.doNotSend)}.`)
  if (counts.failed > 0) parts.push(`Could not be added: ${countWords(counts.failed)}.`)
  return parts.join(' ')
}

/** The end of a run that went through: "Done. Added 540. Already had an account 200. Not an address 20." */
export function doneWords(counts: PastMemberCounts): string {
  return `Done. ${countsWords(counts)}`
}

/** The end of a run that stopped, by a failure or by Stop, after `checked` of `total`, with the counts so far. */
export function stoppedWords(checked: number, total: number, counts: PastMemberCounts): string {
  return `Stopped after ${countWords(checked)} of ${countWords(total)}. ${countsWords(counts)} Nothing is lost: adding the same list again skips what is done.`
}

/** Two requests' counts added together. */
export function addCounts(a: PastMemberCounts, b: PastMemberCounts): PastMemberCounts {
  return {
    added: a.added + b.added,
    already: a.already + b.already,
    signInOnly: a.signInOnly + b.signInOnly,
    doNotSend: a.doNotSend + b.doNotSend,
    notAddress: a.notAddress + b.notAddress,
    failed: a.failed + b.failed,
  }
}

/** Counts with nothing in them yet. */
export const NO_COUNTS: PastMemberCounts = { added: 0, already: 0, signInOnly: 0, doNotSend: 0, notAddress: 0, failed: 0 }
