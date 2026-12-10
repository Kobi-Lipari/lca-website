// src/areas/workspace/components/PublishRoundControl.tsx
//
// A round's publish control in the TD console (WS08): says in words whether players can see the round's pairings
// and offers Publish round N or Take back round N, each behind a confirm step that says what players will see.
// The status line is a polite live region, and the block keeps one height through loading, asking and saving, so
// nothing below it moves. The calls come in as a prop so a test or fixture page can draw it with fixed answers.
import { useEffect, useRef, useState } from 'react'

import { describeRound } from '../publishWords'
import { adminGetRoundPublication, adminPublishRound, adminUnpublishRound, type ApiRoundPublication } from '@/areas/live/api'

export interface PublishApi {
  get: (tournamentId: string, round: number) => Promise<ApiRoundPublication>
  publish: (tournamentId: string, round: number) => Promise<ApiRoundPublication>
  unpublish: (tournamentId: string, round: number, force?: boolean) => Promise<ApiRoundPublication>
}

const LIVE_API: PublishApi = { get: adminGetRoundPublication, publish: adminPublishRound, unpublish: adminUnpublishRound }

const BUTTON = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-60'
const PRIMARY = `${BUTTON} bg-primary text-primary-foreground`
const PLAIN = `${BUTTON} border bg-card text-ink`

type Ask = 'publish' | 'unpublish' | null

/** The parent keys this by round, so a new round starts it afresh. */
export function PublishRoundControl({ tournamentId, round, canEdit, api = LIVE_API }: {
  tournamentId: string
  round: number
  canEdit: boolean
  api?: PublishApi
}) {
  const [state, setState] = useState<ApiRoundPublication | null>(null)
  const [ask, setAsk] = useState<Ask>(null)
  const [working, setWorking] = useState(false)
  const [note, setNote] = useState('')
  const [problem, setProblem] = useState('')
  const askRef = useRef<HTMLParagraphElement>(null)
  const mainRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let live = true
    api.get(tournamentId, round)
      .then((s) => { if (live) setState(s) })
      .catch((e) => { if (live) setProblem(e instanceof Error ? e.message : 'Could not check whether this round is published.') })
    return () => { live = false }
  }, [api, tournamentId, round])

  useEffect(() => { if (ask) askRef.current?.focus() }, [ask])

  async function run(kind: 'publish' | 'unpublish') {
    setWorking(true); setProblem('')
    try {
      const next = await (kind === 'publish' ? api.publish(tournamentId, round) : api.unpublish(tournamentId, round, (state?.resultsEntered ?? 0) > 0))
      setState(next)
      setNote(kind === 'publish' ? `Round ${round} is published. Players can now see its pairings.` : `Round ${round} is taken back. Players no longer see its pairings.`)
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Could not save. Try again.')
    } finally {
      setWorking(false)
      setAsk(null)
      requestAnimationFrame(() => mainRef.current?.focus())
    }
  }

  const sections = state?.sections ?? []
  const anyOff = sections.some((s) => !s.published)
  const anyOn = sections.some((s) => s.published)
  const status = problem || note || (state ? describeRound(round, sections) : 'Checking whether players can see this round.')

  return (
    <div className="min-h-[12rem] sm:min-h-[10rem] space-y-2 rounded-lg border bg-muted/40 p-3" data-testid="publish-round">
      <p role="status" aria-live="polite" className={`text-sm ${problem ? 'text-bad-800 dark:text-bad-100' : 'text-ink'}`}>{status}</p>
      {canEdit && state && sections.length > 0 && (ask ? (
        <div className="space-y-2">
          <p ref={askRef} tabIndex={-1} className="text-sm font-semibold text-ink outline-none">
            {ask === 'publish'
              ? `Players will see pairings for round ${round}.`
              : `Players will no longer see pairings for round ${round}.${(state?.resultsEntered ?? 0) > 0 ? ` Its ${state?.resultsEntered} entered result${state?.resultsEntered === 1 ? '' : 's'} will be hidden from players too.` : ''}`}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={PRIMARY} disabled={working} onClick={() => run(ask)}>
              {working ? 'Saving…' : ask === 'publish' ? `Publish round ${round}` : `Take back round ${round}`}
            </button>
            <button type="button" className={PLAIN} disabled={working} onClick={() => { setAsk(null); requestAnimationFrame(() => mainRef.current?.focus()) }}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {anyOff && <button ref={anyOn ? undefined : mainRef} type="button" className={PRIMARY} onClick={() => { setNote(''); setAsk('publish') }}>Publish round {round}</button>}
          {anyOn && <button ref={anyOff ? undefined : mainRef} type="button" className={PLAIN} onClick={() => { setNote(''); setAsk('unpublish') }}>Take back round {round}</button>}
        </div>
      ))}
    </div>
  )
}
