// src/areas/registration/changeSection.ts
//
// The rules and words of "Change section" (switch changeSection) that are not
// a component: when an entry is offered the button, and what the page says
// once a move is saved. The button and its form are
// components/ChangeSection.tsx; this lives here because a component file
// exports only components (react-refresh/only-export-components).
import type { ApiTournamentDetail } from '@/lib/api'

export const CHANGE_FAILED = 'The section could not be changed. Check your connection and try again.'

/** Whether an entry gets the Change section button at all. */
export function shouldOfferSectionChange(opts: {
  switchOn: boolean
  entry: { payment_status: string; withdrawn_at?: string | null; waitlisted_at?: string | null }
  tournament: Pick<ApiTournamentDetail, 'registration_status' | 'status' | 'sections'>
}): boolean {
  const { entry, tournament } = opts
  return opts.switchOn
    && entry.payment_status === 'pending' && !entry.withdrawn_at && !entry.waitlisted_at
    && tournament.registration_status === 'open' && tournament.status === 'upcoming'
    && tournament.sections.length > 1
}

/** What the page says once a move is saved: where the entry is now, then the server's note about the fee. */
export function movedWords(section: string, who: string | null, feeNote: string | null): string {
  return `${who ? `${who} is` : 'You are'} now in ${section}.${feeNote ? ` ${feeNote}` : ''}`
}
