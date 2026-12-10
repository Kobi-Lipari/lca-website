// domain/news/months.ts — a month's heading for Latest's groups: "October 2026".

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** "2026-10-01" gives "October 2026"; anything unreadable gives its own text back. */
export function monthHeading(iso: string): string {
  const m = /^(\d{4})-(\d{2})-\d{2}/.exec(iso)
  if (!m) return iso
  const month = MONTHS[Number(m[2]) - 1]
  return month ? `${month} ${m[1]}` : iso
}
