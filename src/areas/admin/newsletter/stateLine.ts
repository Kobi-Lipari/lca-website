// src/areas/admin/newsletter/stateLine.ts
//
// Where the open newsletter stands, in one plain line, for the Newsletter page's top and for the card on My LCA: read
// from the letter's own read (GET /api/admin/mail/newsletter/issue), never written. A letter given a time says when it
// goes, its weekday and Central time ("Scheduled to send Tuesday, December 8 at 7:00 PM"); a letter with no time is a
// draft; with none open, "No letter started". A letter that was held says why, and when it was to go when that is kept.
import { formatDate } from '@/lib/format'
import { boxesOf, dayTimeWords } from './laterWords'

export const NO_LETTER = 'No letter started'
export const DRAFT_NOT_SCHEDULED = 'Draft, not scheduled'

/** The part of the letter's read the line needs. */
export interface LetterStateSource {
  state: 'none' | 'draft'
  later?: {
    status: 'draft' | 'scheduled' | 'not_sent_yet'
    schedule: { sendAt: string } | null
    heldReason: string | null
  } | null
}

/** A letter's time in words, "Tuesday, December 8 at 7:00 PM" in Central time; null for one not read. */
export function sendTimeWords(sendAt: string): string | null {
  const boxes = boxesOf(sendAt)
  return boxes ? dayTimeWords(boxes.day, boxes.time) : null
}

/** The line, and the held letter's reason when it has one. */
export function letterStateLines(read: LetterStateSource | null): { line: string; held: string | null } {
  if (read === null || read.state === 'none') return { line: NO_LETTER, held: null }
  const later = read.later ?? null
  const when = later?.schedule ? sendTimeWords(later.schedule.sendAt) : null
  const reason = later?.heldReason && later.heldReason.trim() !== '' ? later.heldReason.trim() : null
  if (later?.status === 'scheduled' && when) return { line: `Scheduled to send ${when}`, held: null }
  if (later?.status === 'not_sent_yet' && when) {
    return { line: `Not sent yet: it was scheduled to send ${when}`, held: reason ? `Held: ${reason}` : null }
  }
  if (reason) return { line: DRAFT_NOT_SCHEDULED, held: when ? `Held, so it did not go on ${when}: ${reason}` : `Held: ${reason}` }
  return { line: DRAFT_NOT_SCHEDULED, held: null }
}

export const TEMPLATES_HEADING = 'Saved templates'
export const TEMPLATES_NONE = 'No templates saved yet.'
export const TEMPLATES_NOT_READ = 'The saved templates could not be read.'
/** A template's last change, with its weekday: "Changed Tue, Dec 1, 2026". */
export const changedWords = (savedAt: string): string => `Changed ${formatDate(savedAt, { stored: 'utc', year: true })}`
