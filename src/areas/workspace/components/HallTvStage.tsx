// src/areas/workspace/components/HallTvStage.tsx
//
// The Hall TV stage. The choices the board draws (one section at a time or all
// on one screen, standings after results) have nowhere to be stored until the
// live tables arrive (WS07), so this stage names what the TV does today and
// links to it, and invents no setting.
import { Link } from 'react-router-dom'

import { Button } from '@/components/ui/button'

export function HallTvStage({ eventId, boards, sections }: { eventId: string; boards: number; sections: number }) {
  return (
    <section aria-labelledby="tv-h" className="space-y-3 rounded-xl border bg-card p-4">
      <h2 id="tv-h" className="text-lg font-bold text-ink">Hall TV</h2>
      <p className="text-sm text-ink-muted">
        The pairings page is the one to put on the hall screen. It shows {sections} section{sections === 1 ? '' : 's'}
        {boards > 0 ? ` and ${boards} board${boards === 1 ? '' : 's'} in the latest round` : ' once a round is paired'}.
        Choosing how the screen cycles, and showing standings once results come in, arrive with the live pages.
      </p>
      <Button asChild variant="outline" className="min-h-11">
        <Link to={`/tournaments/${eventId}/pairings`}>Open the pairings page</Link>
      </Button>
    </section>
  )
}
