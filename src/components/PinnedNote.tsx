// src/components/PinnedNote.tsx
import type { ReactNode } from 'react'

/**
 * A refusal or a success note at the top of a long part of a page. The button that caused it may be many screens
 * further down, so the note stays under the header while its part of the page is on the screen. The person keeps their
 * place. It must be a direct child of the box that holds those buttons, or it has nothing to stay within.
 */
export function PinnedNote({ children }: { children: ReactNode }) {
  return <div data-slot="pinned-note" className="sticky top-[var(--header-h,0px)] z-20 bg-[var(--calm-page,var(--ground))] py-2">{children}</div>
}
