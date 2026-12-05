// src/lib/posts.ts — small helpers shared by the news pages and editor.

/** "2026-07-01" → "Wed, Jul 1, 2026", with its weekday as every date the site shows. */
export function formatPostDate(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
}

/** A post's date with its weekday, as Admin's list of posts shows it: "Tue, Dec 1, 2026". */
export function formatPostDayDate(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
}
