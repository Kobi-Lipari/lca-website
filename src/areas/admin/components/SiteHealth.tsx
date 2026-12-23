// src/areas/admin/components/SiteHealth.tsx
//
// The Site health page (controlRoom): one line that says whether all is well, then four tabs. Summary opens first and
// is short: what needs you now and what is worth a look this week, each line with one button that opens the right tab
// and brings the exact place into view. Health lists every check with when its trouble began and how to fix it, and the
// storage and use measures. Controls points to the controls that exist. Wellness is the association in numbers. A
// state is always a word beside its color, never color alone. Nothing here changes anything: it is all read.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, CircleHelp, XCircle, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'

import { adminGetControlRoom } from '@/areas/admin/api'
import { AutomationHealth } from '@/areas/admin/components/AutomationHealth'
import { ControlJobs } from '@/areas/admin/components/ControlJobs'
import { ControlSchedule } from '@/areas/admin/components/ControlSchedule'
import { ControlPauses, LOOK_ONLY_WORDS, SECOND_STEP_WORDS } from '@/areas/admin/components/ControlPauses'
import { bytesWords, checkTarget, comingUpLines, needsYouLines, overallWords, pausedLines, seeIn, worthALookLines, type HealthTab, type SummaryLine } from '@/areas/admin/siteHealthSummary'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatDate, formatTime } from '@domain/format'
import { cn } from '@/lib/utils'
import type { AutomationsResponse, ControlRoomResponse, HealthCheckShape, HealthState } from '@domain/contracts'

const STATE: Record<HealthState, { words: string; icon: LucideIcon; className: string }> = {
  ok: { words: 'Working', icon: CheckCircle2, className: 'bg-ok-100 text-ok-800' },
  warn: { words: 'Check', icon: AlertTriangle, className: 'bg-warn-100 text-warn-800' },
  bad: { words: 'Failing', icon: XCircle, className: 'bg-bad-100 text-bad-800' },
  unknown: { words: 'Not checked', icon: CircleHelp, className: 'bg-muted text-ink' },
}

const LINE_TONE = { ok: 'bg-ok-100 text-ok-800', warn: 'bg-warn-100 text-warn-800', bad: 'bg-bad-100 text-bad-800' } as const

const CARD = 'rounded-lg border bg-card p-4'
const LINK = 'inline-flex min-h-11 items-center rounded-md text-sm font-medium text-ink underline underline-offset-2 outline-none focus-visible:ring-3 focus-visible:ring-focus'
const TRIGGER = 'min-h-11 rounded-none border-b-2 border-transparent px-4 text-sm font-semibold text-ink-muted data-[state=active]:border-gold data-[state=active]:bg-transparent data-[state=active]:text-ink data-[state=active]:shadow-none'

const when = (stored: string): string => `${formatDate(stored, { stored: 'utc' })} · ${formatTime(stored, { stored: 'utc' })}`

function StateTag({ state }: { state: HealthState }) {
  const s = STATE[state]
  return (
    <span className={cn('inline-flex h-6 shrink-0 items-center gap-1.5 rounded-sm px-2 text-xs font-medium', s.className)}>
      <s.icon className="size-3.5" aria-hidden="true" /> {s.words}
    </span>
  )
}

function CheckRow({ check }: { check: HealthCheckShape }) {
  return (
    <li id={checkTarget(check.id)} tabIndex={-1} className="scroll-mt-24 py-3 outline-none focus-visible:ring-3 focus-visible:ring-focus">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">{check.label}</p>
          {check.since && <p className={cn('text-sm font-medium', check.state === 'bad' ? 'text-bad-800' : 'text-warn-800')}>Since {when(check.since)}</p>}
          <p className="text-sm text-ink-muted">{check.summary}</p>
        </div>
        <StateTag state={check.state} />
      </div>
      {check.fix.length > 0 && (
        <details className="mt-1 text-sm text-ink">
          <summary className="inline-flex min-h-11 cursor-pointer items-center underline underline-offset-2">How to fix it<span className="sr-only">: {check.label}</span></summary>
          <ol className="list-decimal space-y-1 pb-1 pl-5">{check.fix.map((step) => <li key={step}>{step}</li>)}</ol>
        </details>
      )}
    </li>
  )
}

function SummaryCard({ title, lines, empty, onOpen }: { title: string; lines: SummaryLine[]; empty: string; onOpen: (line: SummaryLine) => void }) {
  const id = `summary-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`
  return (
    <section aria-labelledby={id} className={CARD}>
      <h2 id={id} className="text-base font-bold text-ink">{title}{lines.length > 0 ? ` · ${lines.length}` : ''}</h2>
      {lines.length === 0 && <p className="mt-2 text-sm text-ink-muted">{empty}</p>}
      <ul className="mt-1 divide-y divide-hairline">
        {lines.map((line) => (
          <li key={line.key} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">{line.title}</p>
              {line.since && <p className={cn('text-sm font-medium', line.tone === 'bad' ? 'text-bad-800' : line.tone === 'warn' ? 'text-warn-800' : 'text-ink-muted')}>Since {when(line.since)}</p>}
              <p className="text-sm text-ink-muted">{line.note}</p>
            </div>
            <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={() => onOpen(line)}>
              {seeIn(line.tab)}<span className="sr-only">: {line.title}</span>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-xs font-semibold tracking-wide text-ink-muted uppercase">{label}</dt>
      <dd className="text-2xl font-bold text-ink tabular-nums">{value}</dd>
    </div>
  )
}

function WellnessCard({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={`wellness-${id}`} tabIndex={-1} aria-labelledby={`wellness-${id}-h`} className={cn(CARD, 'scroll-mt-24 outline-none focus-visible:ring-3 focus-visible:ring-focus')}>
      <h2 id={`wellness-${id}-h`} className="text-base font-bold text-ink">{title}</h2>
      {children}
    </section>
  )
}

interface Props {
  /** The scheduled jobs, as the admin home read them, for the Controls tab. */
  automations: AutomationsResponse | null
  /** False for a role that looks only. */
  canChange: boolean
  /** Whether the person may open Site settings (an LCA admin). */
  siteSettings: boolean
  onJobsChanged?: () => void
  /** Whether the person is signed in with the second sign-in step, which every change of a control needs. */
  secondStep?: boolean
  /** The data, given by a page that draws from fixed data; otherwise it is read. */
  data?: ControlRoomResponse
  /** The tab that opens; Summary unless a test page asks for another. */
  initialTab?: HealthTab
  /** Who gets the morning Needs attention email, drawn for an LCA admin who may change it. */
  recipients?: ReactNode
}

export function SiteHealth({ automations, canChange, siteSettings, secondStep = false, onJobsChanged, data: given, recipients, initialTab = 'summary' }: Props) {
  const [read, setRead] = useState<ControlRoomResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<HealthTab>(initialTab)
  const target = useRef<string | null>(null)

  const [turn, setTurn] = useState(0)
  useEffect(() => {
    if (given) return
    adminGetControlRoom()
      .then((answer) => {
        setRead(answer)
        setError(null)
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Site health could not be loaded. Try again in a moment.'))
  }, [given, turn])
  const data = given ?? read

  // After a summary line opens a tab, bring its place into view and move focus there. The tab's content is drawn a
  // moment after the tab changes, so the place is looked for on the next turn.
  useEffect(() => {
    const id = target.current
    if (!id) return
    const timer = window.setTimeout(() => {
      target.current = null
      const el = document.getElementById(id)
      if (!el) return
      el.scrollIntoView?.({ block: 'center' })
      el.focus({ preventScroll: true })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [tab])

  const open = (line: SummaryLine) => {
    target.current = line.target
    setTab(line.tab)
  }

  if (error && !data) return <p role="alert" className="text-sm text-bad-800">{error}</p>
  if (!data) return <p className="text-sm text-ink-muted">Loading…</p>

  const { health, wellness } = data
  const overall = overallWords(health)
  const pausedCount = data.controls.pauses.filter((p) => p.paused).length
  const OverallIcon = STATE[overall.tone].icon
  const needs = needsYouLines(health)
  const paused = pausedLines(data.controls)
  const comingUp = comingUpLines(data.controls)
  const cannotChange = !siteSettings ? LOOK_ONLY_WORDS : !secondStep ? SECOND_STEP_WORDS : null
  const worth = worthALookLines(wellness)
  const core = health.checks.filter((c) => c.group === 'core')
  const connections = health.checks.filter((c) => c.group === 'connection')
  const m = wellness.memberships
  const peak = Math.max(1, ...m.weeks.flatMap((w) => [w.paid, w.lapsed]))

  return (
    <div>
      {!canChange && <p className="mb-4 rounded-md bg-muted px-3 py-2 text-sm text-ink">You can look at everything here. Only an admin with the second sign-in step can change a control.</p>}
      {error && <p role="alert" className="mb-3 text-sm text-bad-800">{error}</p>}
      <p role="status" className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-4 py-3 text-sm', LINE_TONE[overall.tone])}>
        <OverallIcon className="size-5 shrink-0" aria-hidden="true" />
        <span><strong className="font-semibold">{overall.head}</strong> {overall.rest}{pausedCount > 0 ? ` ${pausedCount === 1 ? '1 pause is' : `${pausedCount} pauses are`} on.` : ''}</span>
        <span className="sm:ml-auto">Checked {when(data.checkedAt)}</span>
      </p>

      <Tabs value={tab} onValueChange={(v) => setTab(v as HealthTab)} className="mt-4">
        <TabsList aria-label="Site health" className="h-auto w-full justify-start gap-0 overflow-x-auto rounded-none border-b bg-transparent p-0">
          <TabsTrigger value="summary" className={TRIGGER}>Summary</TabsTrigger>
          <TabsTrigger value="health" className={TRIGGER}>Health{health.needLook > 0 && <span className="ml-2 rounded-full bg-warn-100 px-2 text-xs text-warn-800">{health.needLook}<span className="sr-only"> need a look</span></span>}</TabsTrigger>
          <TabsTrigger value="controls" className={TRIGGER}>Controls</TabsTrigger>
          <TabsTrigger value="wellness" className={TRIGGER}>Wellness</TabsTrigger>
        </TabsList>

        <TabsContent value="summary" className="mt-5 max-w-3xl space-y-5">
          <SummaryCard title="Needs you now" lines={needs} empty="Nothing needs you now." onOpen={open} />
          <SummaryCard title="Paused now" lines={paused} empty="Nothing is paused." onOpen={open} />
          {comingUp.length > 0 && <SummaryCard title="Coming up" lines={comingUp} empty="" onOpen={open} />}
          <SummaryCard title="Worth a look this week" lines={worth} empty="Nothing stands out this week." onOpen={open} />
          <p className="text-sm text-ink-muted">Open Health, Controls or Wellness for the full picture.</p>
        </TabsContent>

        <TabsContent value="health" className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-2">
          <div className="space-y-5">
            <section aria-labelledby="health-core-h" className={CARD}>
              <h2 id="health-core-h" className="text-base font-bold text-ink">Site, database and jobs</h2>
              <ul className="divide-y divide-hairline">{core.map((c) => <CheckRow key={c.id} check={c} />)}</ul>
            </section>
            <section aria-labelledby="health-limits-h" className={CARD}>
              <h2 id="health-limits-h" className="text-base font-bold text-ink">Storage and use</h2>
              {health.limits.length === 0 && <p className="mt-2 text-sm text-ink-muted">No measure could be read.</p>}
              <dl className="mt-1 divide-y divide-hairline">
                {health.limits.map((l) => (
                  <div key={l.id} className="flex justify-between gap-3 py-2.5 text-sm">
                    <dt className="font-medium text-ink">{l.label}</dt>
                    <dd className="text-ink-muted">{l.unit === 'bytes' ? bytesWords(l.used) : l.used}{l.limit !== null ? ` of ${l.unit === 'bytes' ? bytesWords(l.limit) : l.limit}` : ''}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
          <section aria-labelledby="health-connections-h" className={CARD}>
            <h2 id="health-connections-h" className="text-base font-bold text-ink">Connections</h2>
            <p className="text-sm text-ink-muted">Keys are kept in the host settings and are never shown or typed here.</p>
            <ul className="divide-y divide-hairline">{connections.map((c) => <CheckRow key={c.id} check={c} />)}</ul>
          </section>
        </TabsContent>

        <TabsContent value="controls" className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-2">
          <div className="lg:col-span-2">
            <ControlPauses pauses={data.controls.pauses} cannotChange={cannotChange} onChanged={() => setTurn((t) => t + 1)} />
          </div>
          <section aria-labelledby="controls-places-h" className={CARD}>
            <h2 id="controls-places-h" className="text-base font-bold text-ink">Where the controls are</h2>
            <ul className="mt-1 divide-y divide-hairline text-sm">
              {siteSettings && <li className="py-1"><Link to="/admin/site-settings" className={LINK}>Site settings</Link><p className="text-ink-muted">Switches, the pause of newsletter and group email, and the log of every change.</p></li>}
              <li className="py-1"><Link to="/admin/announcements" className={LINK}>Site banners</Link><p className="text-ink-muted">A notice across the top of every page, with a start and an end.</p></li>
              <li className="py-1"><Link to="/admin/needs-attention" className={LINK}>Needs attention</Link><p className="text-ink-muted">The queue, and who gets its morning email.</p></li>
              <li className="py-1"><Link to="/admin/activity" className={LINK}>Audit log</Link><p className="text-ink-muted">Who changed what, and when.</p></li>
            </ul>
          </section>
          {data.controls.schedulable.length > 0 && (
            <div className="lg:col-span-2">
              <ControlSchedule scheduled={data.controls.scheduled} schedulable={data.controls.schedulable} cannotChange={cannotChange ? cannotChange.replace('a pause', 'a control') : null} onChanged={() => setTurn((t) => t + 1)} />
            </div>
          )}
          <AutomationHealth data={automations} canMark={canChange} onChanged={onJobsChanged} />
          {data.controls.jobs.length > 0 && <ControlJobs jobs={data.controls.jobs} cannotChange={cannotChange ? cannotChange.replace('a pause', 'a control') : null} onRan={() => onJobsChanged?.()} />}
          {data.controls.holders && (
            <section aria-labelledby="controls-holders-h" className={CARD}>
              <h2 id="controls-holders-h" className="text-base font-bold text-ink">Who holds admin</h2>
              <p className="text-sm text-ink-muted">A change to any control needs an admin signed in with the second sign-in step.</p>
              <ul className="mt-1 divide-y divide-hairline">
                {data.controls.holders.map((h) => (
                  <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">{h.name}</p>
                      <p className="text-ink-muted">{h.role}</p>
                    </div>
                    <span className={cn('inline-flex h-6 items-center gap-1.5 rounded-sm px-2 text-xs font-medium', h.secondStep === true ? 'bg-ok-100 text-ok-800' : h.secondStep === false && h.canChange ? 'bg-warn-100 text-warn-800' : 'bg-muted text-ink')}>
                      {h.secondStep === true ? <CheckCircle2 className="size-3.5" aria-hidden="true" /> : h.secondStep === false && h.canChange ? <AlertTriangle className="size-3.5" aria-hidden="true" /> : <CircleHelp className="size-3.5" aria-hidden="true" />}
                      Second step: {h.secondStep === true ? 'on' : h.secondStep === false ? 'not set up' : 'not known'}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2"><Link to="/admin/members" className={LINK}>Change a role in Members</Link></p>
            </section>
          )}
          {recipients && <div className="lg:col-span-2">{recipients}</div>}
        </TabsContent>

        <TabsContent value="wellness" className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-2">
          <WellnessCard id="memberships" title="Memberships">
            <p className="text-sm text-ink-muted">{m.active} active now. The last 30 days and the next.</p>
            <dl className={cn('mt-3 grid gap-3', m.joined30 !== undefined ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3')}>
              {m.joined30 !== undefined ? (
                <>
                  <Stat label="Joined" value={m.joined30} />
                  <Stat label="Renewed" value={m.renewed30 ?? 0} />
                </>
              ) : (
                <Stat label="Joined or renewed" value={m.paid30} />
              )}
              <Stat label="Lapsed" value={m.lapsed30} />
              <Stat label="Lapse in 30 days" value={m.lapsing30} />
            </dl>
            {m.weeks.length > 0 && (
              <>
                <div className="mt-4 flex h-12 items-end gap-1" role="img" aria-label={`Joined or renewed and lapsed by week for ${m.weeks.length} weeks, oldest first: ${m.weeks.map((w) => `${w.paid} and ${w.lapsed}`).join(', ')}.`}>
                  {m.weeks.map((w) => (
                    <div key={w.start} className="flex h-full flex-1 items-end gap-px">
                      <div className="flex-1 rounded-t-sm bg-ok-600" style={{ height: `${Math.max(4, (w.paid / peak) * 100)}%` }} />
                      <div className="flex-1 rounded-t-sm bg-field" style={{ height: `${Math.max(4, (w.lapsed / peak) * 100)}%` }} />
                    </div>
                  ))}
                </div>
                <p className="mt-2 flex flex-wrap gap-x-4 text-xs text-ink-muted">
                  <span><span className="mr-1 inline-block size-2.5 rounded-sm bg-ok-600" aria-hidden="true" />Joined or renewed</span>
                  <span><span className="mr-1 inline-block size-2.5 rounded-sm bg-field" aria-hidden="true" />Lapsed</span>
                  <span>{m.weeks.length} weeks, oldest first</span>
                </p>
              </>
            )}
            <p className="mt-2"><Link to="/admin/members" className={LINK}>Open Members</Link></p>
          </WellnessCard>

          <WellnessCard id="events" title="Event sign-ups">
            {wellness.events.length === 0 && <p className="mt-2 text-sm text-ink-muted">No coming event takes entries on the site.</p>}
            <ul className="mt-1 divide-y divide-hairline">
              {wellness.events.map((e) => (
                <li key={e.id} className="py-2.5 text-sm">
                  <p className="font-semibold text-ink">{e.name}</p>
                  <p className="text-ink-muted">{formatDate(e.date)} · {e.entries} entered{e.capacity !== null ? ` of ${e.capacity} places` : ''} · {e.paid} paid</p>
                </li>
              ))}
            </ul>
            <p className="mt-2"><Link to="/admin/tournaments" className={LINK}>Open Tournaments</Link></p>
          </WellnessCard>

          <WellnessCard id="payments" title={`${wellness.failedPayments ? 'Stuck or failed payments' : 'Stuck payments'} · ${wellness.stuckPayments.count + (wellness.failedPayments?.count ?? 0)}`}>
            <p className="mt-2 text-sm text-ink-muted">{wellness.stuckPayments.oldestSince ? `The oldest began ${when(wellness.stuckPayments.oldestSince)}.` : 'No checkout is waiting to be confirmed.'}</p>
            {wellness.failedPayments && (
              <p id="wellness-failed" className="mt-2 text-sm text-ink-muted">
                <span className="font-semibold text-ink">{wellness.failedPayments.count} failed</span> in the last 30 days{wellness.failedPayments.latestAt ? `. The latest was ${when(wellness.failedPayments.latestAt)}.` : '.'}
              </p>
            )}
            <p className="mt-2"><Link to="/admin/payments" className={LINK}>Open Card payments to check</Link></p>
          </WellnessCard>

          <WellnessCard id="messages" title={`Unanswered messages · ${wellness.messages.open}`}>
            <p className="mt-2 text-sm text-ink-muted">{wellness.messages.oldestSince ? `${wellness.messages.waitingLong} have waited more than 3 days. The oldest came ${when(wellness.messages.oldestSince)}.` : 'No message is waiting.'}</p>
            <p className="mt-2"><Link to="/admin/support" className={LINK}>Open Support tickets</Link></p>
          </WellnessCard>

          <WellnessCard id="stale" title="Stale listings">
            <dl className="mt-3 grid grid-cols-2 gap-3">
              <Stat label="Clubs not confirmed in a year" value={wellness.stale.clubs} />
              <Stat label="Past events still marked upcoming" value={wellness.stale.events} />
            </dl>
            <p className="mt-2 flex flex-wrap gap-x-4"><Link to="/admin/clubs" className={LINK}>Open Clubs</Link><Link to="/admin/tournaments" className={LINK}>Open Tournaments</Link></p>
          </WellnessCard>
        </TabsContent>
      </Tabs>
    </div>
  )
}
