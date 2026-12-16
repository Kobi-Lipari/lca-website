// src/pages/TournamentTvPage.tsx
//
// The hall TV (WS07, newLive): /tournaments/:id/tv. Built for a 1080p screen,
// always in the live look. By default one section at a time, two big pairing
// columns, changing every 15 seconds; when the director picks it, every
// section on one screen, two across, no cycling, alternating with the
// standings once results are in. The layout is the director's pick and only
// a new answer from the server changes it. A visible Pause control (and
// Space) stops the changes; the arrow keys step and S shows the standings
// now. The QR code opens the phone view.
import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { Pause, Play } from 'lucide-react'

import { LivePageFrame } from '@/areas/live/components/LivePageFrame'
import { QrCode } from '@/areas/live/components/QrCode'
import { TvPairings, TvStandings } from '@/areas/live/components/TvBoard'
import { TvClock } from '@/areas/live/components/TvClock'
import { TV_STAGE, tvPosition, tvScale } from '@/areas/live/components/tvPolish'
import { countdownWords, TV_STEP_MS, tvCycleReducer, tvFrames, type TvFrame } from '@/areas/live/components/tvCycle'
import { useLivePoll } from '@/hooks/useLivePoll'
import { usePageTitle } from '@/hooks/usePageTitle'
import { FEATURES } from '@/lib/features'
import { formatTime } from '@/lib/format'
import { lcaTimeToMs } from '@/lib/lcaTime'

export function TournamentTvPage() {
  const { id } = useParams<{ id: string }>()
  const { data, error } = useLivePoll(id)
  usePageTitle(data ? `Hall TV · ${data.tournament.name}` : 'Hall TV')

  return (
    <LivePageFrame forceLive>
      {() => (
        <TvStage polish={FEATURES.hallTvPolish}>
          {error === 'missing' && <p className="text-[32px]">Event not found.</p>}
          {error === 'failed' && <p className="text-[32px]">The pairings could not be loaded. Trying again.</p>}
          {!data && !error && <p className="text-[32px]">Loading the pairings.</p>}
          {data && id && <TvScreen id={id} data={data} polish={FEATURES.hallTvPolish} />}
        </TvStage>
      )}
    </LivePageFrame>
  )
}

/**
 * Plain, the screen fills its window. Polished, it is drawn once at 1920 by
 * 1080 and scaled whole to the window, so a 1280 by 720 screen shows the same
 * picture as a 1080p one and nothing reflows between sizes.
 */
function TvStage({ polish, children }: { polish: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(() => tvScale(window.innerWidth, window.innerHeight))
  useEffect(() => {
    if (!polish) return
    // The width is the stage's own, since the site's frame may leave less than the window.
    const fit = () => setScale(tvScale(box.current?.clientWidth || window.innerWidth, window.innerHeight))
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [polish])
  if (!polish) return <div className="min-h-screen px-10 py-6 text-[28px]">{children}</div>
  return (
    <div ref={box} className="overflow-x-hidden overflow-y-auto" style={{ width: '100%', height: TV_STAGE.height * scale }} data-testid="tv-stage" data-scale={scale}>
      <div className="px-10 py-6 text-[28px]" style={{ width: TV_STAGE.width, minHeight: TV_STAGE.height, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
        {children}
      </div>
    </div>
  )
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReduced(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])
  return reduced
}

function TvScreen({ id, data, polish }: { id: string; data: NonNullable<ReturnType<typeof useLivePoll>['data']>; polish: boolean }) {
  const reducedMotion = useReducedMotion()
  const t = data.tournament
  const round = t.currentRound ?? data.progress.round ?? Math.max(0, ...data.games.map((g) => g.round))
  const roundGames = useMemo(() => data.games.filter((g) => g.round === round), [data.games, round])
  const sections = useMemo(
    () => data.sections.map((s) => s.name).filter((name) => roundGames.some((g) => g.section === name)),
    [data.sections, roundGames],
  )
  const anyResult = roundGames.some((g) => g.result !== 'pending')
  const frames = useMemo(
    () => tvFrames({ layout: t.tvLayout, sections, showStandings: t.tvShowStandings, anyResult }),
    [t.tvLayout, sections, t.tvShowStandings, anyResult],
  )
  const [state, dispatch] = useReducer((s: { index: number; paused: boolean }, a: Parameters<typeof tvCycleReducer>[1]) => tvCycleReducer(s, a, frames.length), { index: 0, paused: false })
  const [standingsNow, setStandingsNow] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => { dispatch({ type: 'clamp', count: frames.length }) }, [frames.length])
  useEffect(() => {
    if (frames.length < 2 || state.paused) return
    const timer = setInterval(() => dispatch({ type: 'tick' }), TV_STEP_MS)
    return () => clearInterval(timer)
  }, [frames.length, state.paused])
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) return
      if (e.key === ' ') { if (target?.tagName === 'BUTTON') return; e.preventDefault(); dispatch({ type: 'toggle' }) }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') dispatch({ type: 'next' })
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') dispatch({ type: 'prev' })
      else if (e.key === 's' || e.key === 'S') setStandingsNow((v) => !v)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const scheduled = data.schedule.find((r) => r.round === round)
  const startMs = scheduled?.date && scheduled.time ? lcaTimeToMs(`${scheduled.date} ${scheduled.time}`) : Number.NaN
  const countdown = Number.isFinite(startMs) ? countdownWords(startMs, now) : null
  const frame: TvFrame | undefined = frames[Math.min(state.index, frames.length - 1)]
  const position = tvPosition(frames, state.index, standingsNow)
  const phoneUrl = `${window.location.origin}/tournaments/${id}/pairings`

  return (
    <div>
      <header className="mb-4 flex items-start justify-between gap-8 border-b border-border pb-4">
        <div>
          <h1 className="font-heading text-[56px] leading-none font-bold">{t.name}</h1>
          <p className="mt-2 text-[32px]">
            {round > 0 ? `Round ${round}` : 'Pairings'}
            {scheduled?.time ? ` · ${formatTime(scheduled.time)}` : ''}
            {countdown ? ` · starts in ${countdown}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-6">
          {polish && <TvClock nowMs={now} showSeconds={!reducedMotion} />}
          <button
            type="button"
            onClick={() => dispatch({ type: 'toggle' })}
            aria-pressed={state.paused}
            className="inline-flex min-h-14 items-center gap-2 rounded-md border border-border px-5 text-[28px] font-semibold"
          >
            {state.paused ? <Play className="size-7" aria-hidden="true" /> : <Pause className="size-7" aria-hidden="true" />}
            {state.paused ? 'Resume' : 'Pause'}
          </button>
          <div className="text-center">
            <QrCode value={phoneUrl} label="QR code for the pairings on your phone" size={150} centerMark />
            <p className="mt-1 text-[28px]">Pairings on your phone</p>
          </div>
        </div>
      </header>

      {polish && position.caption && (
        <div className="mb-4 flex items-center gap-4" data-testid="tv-position">
          <p className="font-heading text-[36px] leading-none font-bold">{position.caption}</p>
          {position.dots.length > 1 && (
            <ul className="flex items-center gap-3" aria-hidden="true">
              {position.dots.map((d) => <li key={d.key} className={d.current ? 'size-5 rounded-full bg-foreground' : 'size-5 rounded-full border-2 border-foreground'} />)}
            </ul>
          )}
        </div>
      )}
      <div className={polish ? 'min-h-[620px]' : undefined}>
        {frames.length === 0 || !frame ? (
          <p className="text-[32px]">Round {round > 0 ? round : ''} pairings are not posted yet.</p>
        ) : standingsNow || frame.kind === 'standings-all' ? (
          <div className="grid grid-cols-2 gap-x-12 gap-y-8">
            {(frame.kind === 'section' ? [frame.section] : sections).map((s) => <TvStandings key={s} standings={data.standings} section={s} limit={frame.kind === 'section' ? 12 : 8} />)}
          </div>
        ) : frame.kind === 'section' ? (
          <TvPairings games={roundGames.filter((g) => g.section === frame.section)} section={frame.section} big />
        ) : (
          <div className="grid grid-cols-2 gap-x-12 gap-y-8">
            {sections.map((s) => <TvPairings key={s} games={roundGames.filter((g) => g.section === s)} section={s} big={false} />)}
          </div>
        )}
      </div>
      <p className="mt-4 text-[28px]">{state.paused ? 'Paused. ' : ''}Space pauses, arrow keys step, S shows standings.</p>
    </div>
  )
}
