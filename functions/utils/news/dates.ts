// functions/utils/news/dates.ts — today's date in Louisiana, as "2026-10-09".
import { LCA_TIME_ZONE } from '../time'

export function louisianaToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: LCA_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}
