// src/lib/posts.ts — small helpers shared by the news pages and editor.
import { formatEventDate } from '@domain/format'

/** "2026-07-01" → "Wed, Jul 1", with its weekday and, when it is not this year, its year: as every date a visitor reads. */
export function formatPostDate(iso: string | null | undefined): string {
  if (!iso) return ''
  return formatEventDate(iso.slice(0, 10))
}

/** A post's date with its weekday, as Admin's list of posts shows it: "Tue, Dec 1, 2026". */
export function formatPostDayDate(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
}
