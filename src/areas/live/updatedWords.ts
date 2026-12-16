// src/areas/live/updatedWords.ts
// "Updated 1 min ago", from the time of the last answer.
export function updatedWords(checkedAt: number | null, now: number): string {
  if (checkedAt == null) return 'Updating'
  const secs = Math.max(0, Math.round((now - checkedAt) / 1000))
  if (secs < 45) return 'Updated just now'
  const mins = Math.round(secs / 60)
  if (mins < 60) return `Updated ${mins} min ago`
  const hours = Math.floor(mins / 60)
  return `Updated ${hours} hr ago`
}

