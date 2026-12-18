// src/components/home/ClubFinderLine.tsx
//
// The lighter homepage's club finder, in place of the clubs map band: one line with a town or ZIP box, Find clubs and
// Near me. Both leave for the Clubs page, which does the finding; this page loads no map and no places file. It
// is a search of its own and says so by name.
import { useId, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Navigation } from 'lucide-react'
import { goNearMe, goToClubs } from '@/components/home/lighterData'

const BUTTON = 'inline-flex min-h-11 min-w-11 flex-none items-center justify-center gap-2 rounded-md px-3.5 text-sm font-semibold'

/**
 * The finder as a bar of its own (the lighter homepage as it was), or with `inCard` (homeOnce) the box and Find clubs only, at the
 * foot of the "This weekend" card: the Near me chip under the headline already does that job, so the card has one way less.
 */
export function ClubFinderLine({ inCard = false }: { inCard?: boolean }) {
  const navigate = useNavigate()
  const id = useId()
  const [text, setText] = useState('')
  function send(event: FormEvent) {
    event.preventDefault()
    void goToClubs(text, navigate)
  }
  if (inCard) {
    return (
      <form role="search" aria-label="Find a club" data-slot="club-finder" onSubmit={send} className="mt-4 flex items-center gap-2 border-t border-hairline pt-4">
        <label htmlFor={id} className="sr-only">Find a club near you: town or ZIP</label>
        <input
          id={id}
          type="search"
          name="place"
          value={text}
          onChange={(e) => setText(e.target.value)}
          enterKeyHint="search"
          autoComplete="off"
          maxLength={60}
          placeholder="Town or ZIP"
          className="min-h-11 min-w-0 flex-1 rounded-md border border-hairline bg-surface px-3 text-base text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus"
        />
        <button type="submit" className={`${BUTTON} bg-ink text-ground`}>Find clubs</button>
      </form>
    )
  }
  return (
    <form
      role="search"
      aria-label="Find a club"
      data-slot="club-finder"
      onSubmit={send}
      className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[10px] border border-hairline bg-surface-2 px-4 py-3"
    >
      <label htmlFor={id} className="text-base font-semibold text-ink">Find a club near you</label>
      <input
        id={id}
        type="search"
        name="place"
        value={text}
        onChange={(e) => setText(e.target.value)}
        enterKeyHint="search"
        autoComplete="off"
        maxLength={60}
        placeholder="Town or ZIP"
        className="min-h-11 min-w-0 flex-1 basis-40 rounded-md border border-hairline bg-surface px-3 text-base text-ink outline-none focus-visible:ring-3 focus-visible:ring-focus"
      />
      <button type="submit" className={`${BUTTON} bg-ink text-ground`}>Find clubs</button>
      <button type="button" onClick={() => goNearMe(navigate)} className={`${BUTTON} border border-hairline bg-surface text-ink hover:bg-muted`}>
        <Navigation aria-hidden="true" className="size-4" />Near me
      </button>
    </form>
  )
}
