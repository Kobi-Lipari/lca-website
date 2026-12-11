// src/areas/workspace/components/PublishRoundControl.tsx
//
// A round's publish control in the TD console (WS08): says in words whether players can see the round's pairings
// and offers Publish round N or Take back round N, each behind a confirm step that says what players will see.
// The status line is a polite live region, and the block keeps one height through loading, asking and saving, so
// nothing below it moves. The calls come in as a prop so a test or fixture page can draw it with fixed answers.
import { useEffect, useRef, useState } from 'react'

import { describeRound } from '../publishWords'
import { FEATURES } from '@/lib/features'
import { adminGetRoundPublication, adminPublishRound, adminUnpublishRound, type ApiRoundPublication } from '@/areas/live/api'

export interface PublishApi {
  get: (tournamentId: string, round: number) => Promise<ApiRoundPublication>
  publish: (tournamentId: string, round: number, notify?: boolean) => Promise<ApiRoundPublication>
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
  // Off each time: emailing people is a choice made for this publish, never a leftover.
  const [notify, setNotify] = useState(false)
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
      const next = await (kind === 'publish' ? (FEATURES.roundAlerts && notify ? api.publish(tournamentId, round, true) : api.publish(tournamentId, round)) : api.unpublish(tournamentId, round, (state?.resultsEntered ?? 0) > 0))
      setState(next)
      setNote(kind === 'publish' ? `Round ${round} is published. Players can now see its pairings.${FEATURES.roundAlerts && notify ? ' Emails are going out.' : ''}` : `Round ${round} is taken back. Players no longer see its pairings.`)
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Could not save. Try again.')
    } finally {
      setWorking(false)
      setAsk(null)
      setNotify(false)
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
          {ask === 'publish' && FEATURES.roundAlerts && (
            <div className="space-y-1">
              <label className="flex min-h-11 items-center gap-2 text-sm text-ink">
                <input type="checkbox" className="size-5" checked={notify} disabled={working} onChange={(e) => setNotify(e.target.checked)} />
                Email followers and parents
              </label>
              <p className="text-sm text-muted-foreground">
                {notify
                  ? typeof state.emailCount === 'number'
                    ? `About ${state.emailCount} ${state.emailCount === 1 ? 'email' : 'emails'} will go out, one for each address. Players who turned them off are left out.`
                    : 'Emails will go out, one for each address. Players who turned them off are left out.'
                  : 'Off: players can see the pairings on the site, and no emails go out.'}
              </p>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={PRIMARY} disabled={working} onClick={() => run(ask)}>
              {working ? 'Saving…' : ask === 'publish' ? `Publish round ${round}` : `Take back round ${round}`}
            </button>
            <button type="button" className={PLAIN} disabled={working} onClick={() => { setAsk(null); setNotify(false); requestAnimationFrame(() => mainRef.current?.focus()) }}>Cancel</button>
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
