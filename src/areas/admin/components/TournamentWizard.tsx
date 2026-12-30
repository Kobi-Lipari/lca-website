// src/areas/admin/components/TournamentWizard.tsx
// The new-tournament wizard, shared by the admin panel and the club
// workspace. Extracted from AdminPage.tsx unchanged apart from: the club
// picker (admins only: a club rep's events always belong to their club),
// and sending time control / registration close / copied custom details,
// which the wizard collected but previously never saved.
//
// With a fixed club (WS09 step 19, behind regionEvents: a club's Events tab
// in My region passes it) the event is that club's: the basics name the
// club in words and offer no picker, and the create sends that club alone,
// whatever an event copied from carries. For an event that waits for an LCA
// admin's approval (the club's answer says so, never the page), a fee above
// $0 meets G1 through FeeNotice, its ask drawn only where the server can
// take it, and the review step says the event waits for approval in place of
// the line about making it visible.
import { useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft, ArrowRight, Check, Copy, Pencil, Plus, X,
  type LucideIcon,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  adminCreateTournament, moveTournamentApproval,
  getTournamentCreation,
  requestPayoutAccount,
  type ApiClubListItem,
  type ApiCompletedTournamentLine,
  type ApiCustomDetail,
  type ApiSectionDraft,
  type ApiTournamentCreation,
  type ApiTournamentListItem,
} from '@/lib/api'
import { cn } from '@/lib/utils'
import { GOLD_BUTTON as GOLD } from '@/lib/brand'
import { SectionRulesEditor } from '@/areas/events'
import { useAuth } from '@/contexts/auth-context'
import { FEATURES } from '@/lib/features'
import { FeeNotice, FeeNoticeStatus } from './FeeNotice'
import { formatDate } from '@/lib/format'
import { centralDay } from '@domain/events/discovery'
import { END_BEFORE_START_MESSAGE, MAX_PLAYERS_MESSAGE, ROUNDS_MAX, ROUNDS_MESSAGE, ROUNDS_MIN, endBeforeStart, maxPlayersOk, roundsOk } from '@domain/events/basics'

// ── Constants ─────────────────────────────────────────────────────────────────

const SECTION_PRESETS = [
  'Open','U2200','U2000','U1800','U1600','U1400','U1200','U1000',
  'K-12','K-8','K-5','Blitz','Quick',
]
const TC_PRESETS = ['G/60+5','G/90+30','G/120+30','G/30+5','G/15+2','G/5+2','G/3+2']
const ROUND_OPTIONS = [3,4,5,6,7]

export type WizardStep = 'template' | 'basics' | 'sections' | 'review'

interface WizardState {
  templateType: 'existing' | 'scratch'
  existingTournamentId: string
  name: string
  startDate: string
  endDate: string
  location: string
  venue: string
  rounds: number
  timeControl: string
  customTimeControl: string
  isRated: boolean
  maxPlayers: string
  description: string
  sections: ApiSectionDraft[]
  registrationClosesAt: string
  /** Admin only; '' = no organizing club. Ignored server-side for club reps. */
  clubId: string
  customDetails: ApiCustomDetail[]
}

const defaultWizard = (): WizardState => ({
  templateType: 'scratch',
  existingTournamentId: '',
  name: '', startDate: '', endDate: '',
  location: '', venue: '',
  rounds: 5, timeControl: 'G/90+30', customTimeControl: '',
  isRated: true, maxPlayers: '', description: '',
  sections: [], registrationClosesAt: '',
  clubId: '', customDetails: [],
})

/**
 * The club a wizard opened from a club's page creates for (WS09 step 19):
 * its id and name, whether the event waits for an LCA admin's approval and
 * so runs at $0, and whether a payout request can go through, each as the
 * club's answer gives them (GET /api/admin/clubs/[id]'s eventRights).
 */
export interface WizardFixedClub {
  id: string
  name: string
  waitsForApproval: boolean
  mayAskForPayout: boolean
}

// ── Wizard step bar ───────────────────────────────────────────────────────────

const WIZARD_STEPS: { key: WizardStep; label: string }[] = [
  { key: 'basics', label: 'Basics' },
  { key: 'sections', label: 'Sections' },
  { key: 'review', label: 'Review' },
]

function StepBar({ current }: { current: WizardStep }) {
  const currentIdx = WIZARD_STEPS.findIndex((s) => s.key === current)
  return (
    <div className="flex items-center overflow-x-auto border-b border-border bg-muted/20 px-4">
      {WIZARD_STEPS.map((step, idx) => (
        <div key={step.key} className="flex flex-shrink-0 items-center">
          <div className={cn('flex items-center gap-1.5 border-b-2 py-2.5 pr-3 text-[11px] font-medium transition-colors',
            idx < currentIdx ? 'border-transparent text-muted-foreground'
            : idx === currentIdx ? 'border-lca-gold text-ink'
            : 'border-transparent text-muted-foreground/50')}>
            <span className={cn('flex size-4 flex-shrink-0 items-center justify-center rounded-full border text-[9px] font-semibold',
              idx < currentIdx ? 'border-lca-gold bg-lca-gold text-brand-navy'
              : idx === currentIdx ? 'border-brand-navy bg-brand-navy text-white dark:border-lca-gold'
              : 'border-border text-muted-foreground')}>
              {idx < currentIdx ? <Check className="size-2.5" /> : idx + 1}
            </span>
            {step.label}
          </div>
          {idx < WIZARD_STEPS.length - 1 && <ArrowRight className="mx-1 size-3 flex-shrink-0 text-border" />}
        </div>
      ))}
    </div>
  )
}

// ── Preview banner ────────────────────────────────────────────────────────────

function PreviewBanner({ w }: { w: WizardState }) {
  if (!w.name && !w.startDate) return null
  return (
    <div className="mb-4 rounded-lg border border-lca-gold/30 bg-lca-gold/8 p-3">
      <p className="text-sm font-semibold text-ink">{w.name || 'New tournament'}</p>
      {(w.startDate || w.location) && (
        <p className="mt-0.5 text-xs text-muted-foreground">
          {w.startDate ? formatDate(w.startDate, { year: true }) : ''}{w.startDate && w.location ? ' · ' : ''}{w.location}
        </p>
      )}
      <p className="mt-0.5 text-xs text-muted-foreground">
        {w.rounds} rounds · {w.timeControl || w.customTimeControl || 'No time control yet'} · {w.isRated ? 'US Chess rated' : 'Unrated'}
      </p>
      {w.sections.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {w.sections.map((s) => (
            <span key={s.name} className="rounded-full border border-ink/20 bg-ink/7 px-2 py-0.5 text-[10px] font-medium text-ink">{s.name}</span>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Preview sidebar ───────────────────────────────────────────────────────────

function PreviewSidebar({ w }: { w: WizardState }) {
  return (
    <div className="hidden lg:block lg:w-52 lg:flex-shrink-0">
      <p className="mb-2 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Preview</p>
      <div className="overflow-hidden rounded-xl border">
        <div className="bg-brand-navy px-3 py-2.5">
          <p className="text-sm font-semibold text-white">{w.name || 'New tournament'}</p>
        </div>
        <div className="space-y-1.5 p-3 text-xs text-muted-foreground">
          <p>{w.startDate ? formatDate(w.startDate, { year: true }) : 'Date not set'}</p>
          <p>{w.location || 'Location not set'}</p>
          <p>{w.rounds} rounds · {w.timeControl || 'Time control not set'}</p>
          {w.sections.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-1">
              {w.sections.map((s) => (
                <span key={s.name} className="rounded-full border border-ink/20 bg-ink/7 px-2 py-0.5 text-[10px] font-medium text-ink">{s.name}</span>
              ))}
            </div>
          )}
        </div>
      </div>
      <p className="mt-2 text-[10px] italic text-muted-foreground">Preview updates as you fill in details.</p>
    </div>
  )
}

// ── Wizard steps ──────────────────────────────────────────────────────────────

/** The list endpoint returns custom_details as the raw stored JSON string. */
function parseCustomDetails(raw: unknown): ApiCustomDetail[] {
  if (Array.isArray(raw)) return raw as ApiCustomDetail[]
  if (typeof raw !== 'string' || !raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as ApiCustomDetail[]) : []
  } catch {
    return []
  }
}

/** Completed events offered as starting points by name and date alone, and the way to read one in full. */
export interface WizardMoreTemplates {
  lines: readonly ApiCompletedTournamentLine[]
  load: (ids: string[]) => Promise<ApiTournamentListItem[]>
}

/**
 * The starting points New tournament offers: the events read in full and the completed ones lined, each once, in order
 * by date, as the whole list gave them.
 */
function templateChoices(tournaments: readonly ApiTournamentListItem[], more?: WizardMoreTemplates): { id: string; name: string; date: string }[] {
  const have = new Set(tournaments.map((t) => t.id))
  const lined = (more?.lines ?? []).filter((l) => !have.has(l.id)).reverse()
  return [...tournaments, ...lined].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

function StepTemplate({ w, set, tournaments, more, onNext }: {
  w: WizardState; set: (p: Partial<WizardState>) => void
  tournaments: ApiTournamentListItem[]
  /** Completed events not read in full yet: offered by name and date, and read when one is chosen. */
  more?: WizardMoreTemplates
  onNext: () => void
}) {
  const [reading, setReading] = useState(false)
  const [readFailed, setReadFailed] = useState(false)
  // Every event the list holds, in order by date as the whole list gave them: the ones read in full and the completed
  // ones lined.
  const choices = templateChoices(tournaments, more)

  async function handleContinue() {
    if (reading) return
    if (w.templateType === 'existing' && w.existingTournamentId) {
      let src = tournaments.find((t) => t.id === w.existingTournamentId)
      if (!src && more) {
        setReading(true)
        setReadFailed(false)
        try {
          src = (await more.load([w.existingTournamentId]))[0]
        } catch {
          src = undefined
        } finally {
          setReading(false)
        }
        // Not read, or no longer to be seen: nothing is copied, and the step stays.
        if (!src) {
          setReadFailed(true)
          return
        }
      }
      if (src) {
        // The copies are new sections of a new event, so they leave the
        // source's section ids behind (the server ignores ids on create).
        const sections = src.sections.map((s) => {
          const copy: ApiSectionDraft = { ...s }
          delete copy.id
          return copy
        })
        set({
          sections,
          rounds: src.rounds,
          ...(src.time_control ? { timeControl: src.time_control, customTimeControl: '' } : {}),
          customDetails: parseCustomDetails(src.custom_details),
          // Copying a club's event keeps it with that club unless changed.
          ...(src.club_id ? { clubId: src.club_id } : {}),
        })
      }
    }
    onNext()
  }
  return (
    <div className="p-5">
      <p className="mb-3 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Start from</p>
      <div className="space-y-3">
        {([
          { type: 'existing' as const, icon: Copy, title: 'From an existing tournament', desc: 'Copy sections, time control, and rounds from a past tournament.', note: 'Name, date, and round times are not copied.' },
          { type: 'scratch' as const, icon: Pencil, title: 'From scratch', desc: 'Step-by-step wizard. Start with a blank slate.', note: undefined },
        ] as { type: 'existing' | 'scratch'; icon: LucideIcon; title: string; desc: string; note?: string }[]).map(({ type, icon: Icon, title, desc, note }) => (
          <button key={type} type="button" onClick={() => set({ templateType: type })}
            className={cn('w-full rounded-xl border p-4 text-left transition-colors',
              w.templateType === type ? 'border-[2px] border-lca-gold bg-lca-gold/4' : 'border-border hover:border-border-strong')}>
            <div className="mb-1.5 flex items-center gap-3">
              <div className="flex size-7 flex-shrink-0 items-center justify-center rounded-lg bg-ink/8">
                <Icon className="size-3.5 text-ink" />
              </div>
              <span className="text-sm font-semibold">{title}</span>
            </div>
            <p className="pl-10 text-xs text-muted-foreground">{desc}</p>
            {note && <p className="pl-10 mt-1 text-xs italic text-ink">{note}</p>}
            {type === 'existing' && w.templateType === 'existing' && (
              <div className="mt-3 pl-10">
                <select aria-label="Tournament to copy from" className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  value={w.existingTournamentId} onChange={(e) => set({ existingTournamentId: e.target.value })}
                  onClick={(e) => e.stopPropagation()}>
                  <option value="">Select a tournament…</option>
                  {choices.map((t) => <option key={t.id} value={t.id}>{t.name} ({formatDate(t.date, { year: true })})</option>)}
                </select>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {['Sections','Time control','Rounds','Custom details'].map((p) => (
                    <span key={p} className="rounded-full border border-ink/20 bg-ink/7 px-2 py-0.5 text-[10px] font-medium text-ink">{p}</span>
                  ))}
                  {['Name','Date','Round times'].map((p) => (
                    <span key={p} className="rounded-full border border-border bg-muted/30 px-2 py-0.5 text-[10px] text-muted-foreground line-through">{p}</span>
                  ))}
                </div>
              </div>
            )}
          </button>
        ))}
      </div>
      {readFailed && (
        <p role="alert" className="mt-4 text-sm text-destructive">That tournament could not be loaded. Try again.</p>
      )}
      <div className="mt-5 flex justify-end">
        <Button
          type="button"
          className={GOLD}
          disabled={w.templateType === 'existing' && !w.existingTournamentId}
          aria-disabled={reading || undefined}
          onClick={() => void handleContinue()}
        >
          {reading ? 'Loading…' : <>Continue <ArrowRight className="ml-1.5 size-3.5" /></>}
        </Button>
      </div>
    </div>
  )
}

function StepBasics({ w, set, onBack, onNext, onDraft, creating, clubs, fixedClub }: {
  w: WizardState; set: (p: Partial<WizardState>) => void
  onBack: () => void; onNext: () => void; onDraft: () => void; creating: boolean
  /** Present only for admins, who choose the organizing club. */
  clubs?: ApiClubListItem[]
  /** The club the event is for, which cannot be changed. */
  fixedClub?: WizardFixedClub
}) {
  // Each problem is said under its own field, and the step does not go on
  // (or save a draft) while one stands.
  const endProblem = endBeforeStart(w.startDate, w.endDate)
  const roundsProblem = !roundsOk(w.rounds)
  const maxProblem = !maxPlayersOk(w.maxPlayers)
  const basicsComplete = !!(w.name.trim() && w.startDate && w.location.trim()) && !endProblem && !roundsProblem && !maxProblem
  // Next and Save draft can always be pressed: a press with something missing marks it.
  const [tried, setTried] = useState(false)
  // Today in Louisiana, read once as the step opens.
  const [today] = useState(() => centralDay(Date.now()))
  const missing = ([
    ['t-name', 'tournament name', !w.name.trim()],
    ['t-start', 'start date', !w.startDate],
    ['t-loc', 'location', !w.location.trim()],
  ] as const).filter(([, , gone]) => gone)
  const marked = (id: string) => tried && missing.some(([field]) => field === id)
  const mark = (id: string) => ({ 'aria-invalid': marked(id) || undefined, 'aria-describedby': marked(id) ? `${id}-missing` : undefined })
  const required = (id: string) => marked(id) && <p id={`${id}-missing`} className="mt-1 text-xs text-destructive">Required.</p>
  function press(go: () => void) {
    if (basicsComplete) { go(); return }
    setTried(true)
    const problem = missing[0]?.[0] ?? (endProblem ? 't-end' : roundsProblem ? null : 't-max')
    if (problem) document.getElementById(problem)?.focus()
  }
  return (
    <div className="flex gap-6 p-5">
      <div className="flex-1 min-w-0 space-y-4">
        <PreviewBanner w={w} />
        <div>
          <Label htmlFor="t-name">Tournament name</Label>
          <Input id="t-name" placeholder="e.g. Louisiana Open Championship 2026" value={w.name} onChange={(e) => set({ name: e.target.value })} className="mt-1" {...mark('t-name')} />
          {required('t-name')}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><Label htmlFor="t-start">Start date</Label><Input id="t-start" type="date" value={w.startDate} onChange={(e) => set({ startDate: e.target.value })} className="mt-1" {...mark('t-start')} />{required('t-start')}
            {/* A warning only: an event already played can still be entered. */}
            {w.startDate && w.startDate < today && <p role="status" className="mt-1 text-xs text-ink">This start date has already passed. Check the year.</p>}
          </div>
          <div><Label htmlFor="t-end">End date <span className="text-xs font-normal text-muted-foreground">(if multi-day)</span></Label><Input id="t-end" type="date" value={w.endDate} onChange={(e) => set({ endDate: e.target.value })} className="mt-1" aria-invalid={endProblem || undefined} aria-describedby={endProblem ? 't-end-problem' : undefined} />
            {endProblem && <p id="t-end-problem" role="alert" className="mt-1 text-xs text-destructive">{END_BEFORE_START_MESSAGE}</p>}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><Label htmlFor="t-loc">Location</Label><Input id="t-loc" placeholder="Baton Rouge, LA" value={w.location} onChange={(e) => set({ location: e.target.value })} className="mt-1" {...mark('t-loc')} />{required('t-loc')}</div>
          <div><Label htmlFor="t-venue">Venue <span className="text-xs font-normal text-muted-foreground">(optional)</span></Label><Input id="t-venue" placeholder="Convention Center" value={w.venue} onChange={(e) => set({ venue: e.target.value })} className="mt-1" /></div>
        </div>
        {fixedClub && (
          <div>
            <p className="text-sm font-medium">Organizing club</p>
            <p className="mt-1 text-sm text-ink">{fixedClub.name}</p>
          </div>
        )}
        {clubs && !fixedClub && (
          <div>
            <Label htmlFor="t-club">Organizing club <span className="text-xs font-normal text-muted-foreground">(optional)</span></Label>
            <select id="t-club" className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
              value={w.clubId} onChange={(e) => set({ clubId: e.target.value })}>
              <option value="">LCA (no club)</option>
              {clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <p className="mt-1 text-xs text-muted-foreground">The club's reps will be able to manage this event.</p>
          </div>
        )}
        <div>
          <Label>Rounds</Label>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {ROUND_OPTIONS.map((n) => (
              <button key={n} type="button" onClick={() => set({ rounds: n })}
                className={cn('rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors',
                  w.rounds === n ? 'border-brand-navy bg-brand-navy text-white dark:border-lca-gold' : 'border-border text-muted-foreground hover:border-ink/40')}>
                {n}
              </button>
            ))}
            <Input type="number" min={ROUNDS_MIN} max={ROUNDS_MAX} step={1} placeholder="Other" aria-label="Another number of rounds" className="h-8 w-20 text-sm"
              value={ROUND_OPTIONS.includes(w.rounds) || w.rounds === 0 ? '' : w.rounds}
              aria-invalid={roundsProblem || undefined} aria-describedby={roundsProblem ? 't-rounds-problem' : undefined}
              onChange={(e) => set({ rounds: Number(e.target.value) })} />
          </div>
          {roundsProblem && <p id="t-rounds-problem" role="alert" className="mt-1 text-xs text-destructive">{ROUNDS_MESSAGE}</p>}
        </div>
        <div>
          <Label>Time control</Label>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {TC_PRESETS.map((tc) => (
              <button key={tc} type="button" onClick={() => set({ timeControl: tc, customTimeControl: '' })}
                className={cn('rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                  w.timeControl === tc ? 'border-brand-navy bg-brand-navy text-white dark:border-lca-gold' : 'border-border text-muted-foreground hover:border-lca-gold')}>
                {tc}
              </button>
            ))}
            <Input placeholder="Custom…" aria-label="Custom time control" className="h-8 w-28 text-xs"
              value={!TC_PRESETS.includes(w.timeControl) ? w.timeControl : w.customTimeControl}
              onChange={(e) => set({ timeControl: e.target.value, customTimeControl: e.target.value })} />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label>Rating</Label>
            <div className="mt-1.5 flex gap-2">
              {[{ val: true, label: 'US Chess rated' }, { val: false, label: 'Unrated' }].map(({ val, label }) => (
                <button key={label} type="button" onClick={() => set({ isRated: val })}
                  className={cn('flex-1 rounded-lg border py-2 text-sm font-medium transition-colors',
                    w.isRated === val ? 'border-brand-navy bg-brand-navy text-white dark:border-lca-gold' : 'border-border text-muted-foreground')}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div><Label htmlFor="t-max">Max players <span className="text-xs font-normal text-muted-foreground">(optional)</span></Label><Input id="t-max" type="number" min={1} placeholder="No limit" value={w.maxPlayers} onChange={(e) => set({ maxPlayers: e.target.value })} className="mt-1" aria-invalid={maxProblem || undefined} aria-describedby={maxProblem ? 't-max-problem' : undefined} />
            {maxProblem && <p id="t-max-problem" role="alert" className="mt-1 text-xs text-destructive">{MAX_PLAYERS_MESSAGE}</p>}
          </div>
        </div>
        <div>
          <Label htmlFor="t-desc">Description <span className="text-xs font-normal text-muted-foreground">(optional)</span></Label>
          <textarea id="t-desc" className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm min-h-[72px]"
            placeholder="Brief description shown on the public tournament page…"
            value={w.description} onChange={(e) => set({ description: e.target.value })} />
        </div>
        {tried && missing.length > 0 && <p role="alert" className="text-sm text-destructive">Still needed: {missing.map(([, name]) => name).join(', ')}.</p>}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <Button type="button" variant="outline" onClick={onBack}><ArrowLeft className="mr-1.5 size-3.5" /> Back</Button>
          <div className="ml-auto flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={creating} onClick={() => press(onDraft)}>Save draft</Button>
            <Button type="button" className={GOLD} onClick={() => press(onNext)}>
              Next: Sections <ArrowRight className="ml-1.5 size-3.5" />
            </Button>
          </div>
        </div>
      </div>
      <PreviewSidebar w={w} />
    </div>
  )
}

/** The words a failed payout request is drawn with: in the wizard's error line, and in the sections step's status line while G1 shows. */
function askFailedWords(err: unknown): string {
  return err instanceof Error ? err.message : 'Could not send the request'
}

function StepSections({ w, set, onBack, onNext, onDraft, creating, copiedFrom, creation, payoutAsked, onAskForAccount, fixedClub }: {
  w: WizardState; set: (p: Partial<WizardState>) => void
  onBack: () => void; onNext: () => void; onDraft: () => void; creating: boolean; copiedFrom?: string
  /** The club the event is for; with waitsForApproval its fees stay at $0 until a payout account exists. */
  fixedClub?: WizardFixedClub
  /** What the signed-in person may do with fees, read with standingDirectors on; null until read, or when the read fails. */
  creation: ApiTournamentCreation | null
  /** Whether the payout request has gone. */
  payoutAsked: boolean
  onAskForAccount: () => Promise<void>
}) {
  const [noSections, setNoSections] = useState(false)
  const [custom, setCustom] = useState('')
  // A failed ask's words, the wizard's error line's own, which the status
  // line says while G1 shows. The next press of the ask clears them, and they
  // go with the panel, so Keep it at $0, which takes it away, clears them too.
  const [askFailure, setAskFailure] = useState<string | null>(null)
  const askForAccount = async () => {
    setAskFailure(null)
    try {
      await onAskForAccount()
    } catch (err) {
      setAskFailure(askFailedWords(err))
      throw err
    }
  }
  // The fee boxes by section name, and the one to move the focus to once
  // Keep it at $0's fees are drawn: the panel goes with the button pressed
  // in it, which would drop the focus to the page.
  const feeBoxes = useRef(new Map<string, HTMLInputElement>())
  const focusAfterKeep = useRef<HTMLInputElement | null>(null)
  useLayoutEffect(() => {
    const to = focusAfterKeep.current
    focusAfterKeep.current = null
    if (to?.isConnected) to.focus()
  })
  const addPreset = (name: string) => {
    if (w.sections.some((s) => s.name === name)) return
    set({ sections: [...w.sections, { name, entryFee: 0 }] })
  }
  const removeSection = (name: string) => set({ sections: w.sections.filter((s) => s.name !== name) })
  const updateFee = (name: string, val: string) => set({ sections: w.sections.map((s) => s.name === name ? { ...s, entryFee: Math.max(0, Number(val) || 0) } : s) })
  // (A fee is never below $0: a minus typed in the box reads as $0.)
  // Keep it at $0: every section's fee to 0, as updateFee writes one, in one
  // update, since updateFee called for each section would start each time
  // from the same sections and keep only the last change. For a press from
  // the keyboard the focus goes to the fee box of the first section whose fee
  // was above $0; a tap or a mouse press moves none, since a fee box given the
  // focus opens the number keyboard on a tablet. On a representative's event
  // (fixedClub.waitsForApproval, WS09 step 19) the focus goes back to that
  // fee box after any press, so it is never dropped to the page when the
  // panel goes.
  const keepFree = (fromKeyboard = true) => {
    const first = w.sections.find((s) => s.entryFee > 0) ?? w.sections[0]
    const moveFocus = fromKeyboard || !!fixedClub?.waitsForApproval
    focusAfterKeep.current = moveFocus ? (first && feeBoxes.current.get(first.name)) || null : null
    set({ sections: w.sections.map((s) => ({ ...s, entryFee: 0 })) })
  }
  const updatePrize = (name: string, val: string) => set({ sections: w.sections.map((s) => s.name === name ? { ...s, prizeFund: val } : s) })
  const addCustom = () => {
    const n = custom.trim()
    if (!n || w.sections.some((s) => s.name === n)) return
    set({ sections: [...w.sections, { name: n, entryFee: 0 }] })
    setCustom('')
  }
  // The fee notes under the fee table, with standingDirectors on. G1 is wired
  // for WS09's regional representatives, the first creators not on D24's
  // list: the wizard loads no prices, so any fee above $0 reads as a raise.
  // Every grant that may create may charge today, so only G2, a standing
  // director's note, can show.
  // A representative's event, which waits for an LCA admin's approval, runs at
  // $0: the club's answer says so (fixedClub.waitsForApproval), never
  // GET /api/me/tournament-creation, which asks about no club.
  const representativeFees = !!fixedClub?.waitsForApproval && w.sections.some((s) => s.entryFee > 0)
  const feesNeedAccount = representativeFees || (FEATURES.standingDirectors && !!creation && !creation.canChargeFees && w.sections.some((s) => s.entryFee > 0))
  const standingFeeNote = FEATURES.standingDirectors && creation?.grant === 'standing_director' && w.sections.length > 0
  if (askFailure && !feesNeedAccount) setAskFailure(null)

  return (
    <div className="flex gap-6 p-5">
      <div className="flex-1 min-w-0">
        {/* With standingDirectors on, the line a screen reader hears as G1 shows under the fee table, and after a failed ask the error line's words; visually hidden, it moves nothing. */}
        {(FEATURES.standingDirectors || !!fixedClub?.waitsForApproval) && <FeeNoticeStatus shows={feesNeedAccount} failure={askFailure} />}
        <PreviewBanner w={w} />
        {copiedFrom && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-lca-gold/30 bg-lca-gold/8 px-3 py-2 text-xs text-gold-ink-badge">
            <Copy className="size-3.5 flex-shrink-0 text-gold-ink" />
            Pre-filled from {copiedFrom}. Edit freely: the original is unchanged.
          </div>
        )}
        <div className="mb-3">
          <Label>Add sections</Label>
          <div className="mt-2 flex flex-wrap gap-2">
            {SECTION_PRESETS.map((name) => (
              <button key={name} type="button" onClick={() => addPreset(name)}
                className={cn('rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                  w.sections.some((s) => s.name === name)
                    ? 'border-brand-navy bg-brand-navy text-white dark:border-lca-gold cursor-default'
                    : 'border-border text-muted-foreground hover:border-lca-gold')}>
                {name}
              </button>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <Input placeholder="Custom section…" aria-label="Custom section name" value={custom} onChange={(e) => setCustom(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom() } }} className="h-8 text-sm" />
            <Button type="button" variant="outline" size="sm" onClick={addCustom}><Plus className="mr-1 size-3.5" />Add</Button>
          </div>
        </div>
        {w.sections.length > 0 && (
          <div className="mt-4 overflow-hidden rounded-xl border">
            <div className="grid bg-muted/30 border-b border-border" style={{ gridTemplateColumns: 'minmax(0,1.2fr) minmax(0,1fr) minmax(0,1.1fr) 32px' }}>
              {['Section','Entry fee','Prize fund',''].map((h) => (
                <div key={h} className="px-3 py-2 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{h}</div>
              ))}
            </div>
            {w.sections.map((s) => (
              <div key={s.name} className="border-t border-border">
              <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1.2fr) minmax(0,1fr) minmax(0,1.1fr) 32px' }}>
                <div className="flex items-center px-3 py-2 text-sm font-medium">{s.name}</div>
                <div className="flex items-center px-2 py-1.5">
                  <Input ref={(box) => { if (box) feeBoxes.current.set(s.name, box); else feeBoxes.current.delete(s.name) }}
                    type="number" min={0} aria-label={`Entry fee for ${s.name}, in dollars`} value={s.entryFee} onChange={(e) => updateFee(s.name, e.target.value)}
                    className="h-8 text-sm" style={{ paddingTop: '6px', paddingBottom: '2px' }} />
                </div>
                <div className="flex items-center px-2 py-1.5">
                  <Input placeholder="e.g. $500" aria-label={`Prize fund for ${s.name}`} value={s.prizeFund ?? ''} onChange={(e) => updatePrize(s.name, e.target.value)}
                    className="h-8 text-sm" style={{ paddingTop: '6px', paddingBottom: '2px' }} />
                </div>
                <div className="flex items-center justify-center">
                  <button type="button" onClick={() => removeSection(s.name)} aria-label={`Remove section ${s.name}`} className="inline-flex size-8 items-center justify-center text-muted-foreground hover:text-destructive"><X className="size-3.5" aria-hidden="true" /></button>
                </div>
              </div>
              <div className="px-3 pb-2">
                <SectionRulesEditor section={s} onChange={(next) => set({ sections: w.sections.map((x) => (x.name === s.name ? next : x)) })} />
              </div>
              </div>
            ))}
          </div>
        )}
        {feesNeedAccount && (
          <div className="mt-4">
            <FeeNotice
              kind="needs-account"
              onKeepFree={keepFree}
              onAskForAccount={askForAccount}
              asked={payoutAsked}
              canAsk={fixedClub?.waitsForApproval ? fixedClub.mayAskForPayout : true}
            />
          </div>
        )}
        {standingFeeNote && (
          <div className="mt-4">
            <FeeNotice kind="accepted" />
          </div>
        )}
        <div className="mt-4">
          <Label htmlFor="reg-closes">Registration closes <span className="text-xs font-normal text-muted-foreground">(optional)</span></Label>
          <Input id="reg-closes" type="datetime-local" value={w.registrationClosesAt} onChange={(e) => set({ registrationClosesAt: e.target.value })} className="mt-1" />
          <p className="mt-1 text-xs text-muted-foreground">Registration will automatically close at this time.</p>
        </div>
        {noSections && w.sections.length === 0 && <p role="alert" className="mt-4 text-sm text-destructive">Still needed: at least one section. Add one above.</p>}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <Button type="button" variant="outline" onClick={onBack}><ArrowLeft className="mr-1.5 size-3.5" /> Back</Button>
          <div className="ml-auto flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={creating} onClick={onDraft}>Save draft</Button>
            <Button type="button" className={GOLD} onClick={() => { if (w.sections.length === 0) setNoSections(true); else onNext() }}>
              Next: Review <ArrowRight className="ml-1.5 size-3.5" />
            </Button>
          </div>
        </div>
      </div>
      <PreviewSidebar w={w} />
    </div>
  )
}

function StepReview({ w, onBack, onCreate, onSend, creating, error, unsent, fixedClub }: {
  w: WizardState; onBack: () => void; onCreate: () => void; onSend: () => void; creating: boolean; error: string | null
  /** The draft that was saved but not sent for approval, so it is not made twice. */
  unsent: string | null
  fixedClub?: WizardFixedClub
}) {
  return (
    <div className="flex gap-6 p-5">
      <div className="flex-1 min-w-0">
        <div className="space-y-4 rounded-xl border bg-card p-5">
          <h3 className="text-base font-semibold text-ink">{w.name}</h3>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
            <div><dt className="text-muted-foreground">Date</dt><dd className="font-medium">{w.startDate ? formatDate(w.startDate, { year: true }) : 'Not set'}{w.endDate ? ` to ${formatDate(w.endDate, { year: true })}` : ''}</dd></div>
            <div><dt className="text-muted-foreground">Location</dt><dd className="font-medium">{w.location}</dd></div>
            {w.venue && <div><dt className="text-muted-foreground">Venue</dt><dd className="font-medium">{w.venue}</dd></div>}
            <div><dt className="text-muted-foreground">Rounds</dt><dd className="font-medium">{w.rounds}</dd></div>
            <div><dt className="text-muted-foreground">Time control</dt><dd className="font-medium">{w.timeControl || 'Not set'}</dd></div>
            <div><dt className="text-muted-foreground">Rating</dt><dd className="font-medium">{w.isRated ? 'US Chess rated' : 'Unrated'}</dd></div>
          </dl>
          <div>
            <p className="mb-2 text-sm text-muted-foreground">Sections</p>
            <div className="flex flex-wrap gap-2">
              {w.sections.map((s) => (
                <span key={s.name} className="rounded-full border border-ink/20 bg-ink/7 px-3 py-1 text-xs font-medium text-ink">
                  {s.name}{s.entryFee > 0 ? ` · $${s.entryFee}` : ''}
                </span>
              ))}
            </div>
          </div>
          {w.description && <div><p className="mb-1 text-sm text-muted-foreground">Description</p><p className="text-sm">{w.description}</p></div>}
        </div>
        <div className="mt-3 rounded-lg border border-lca-gold/30 bg-lca-gold/8 px-4 py-3 text-xs text-gold-ink-badge">
          {fixedClub?.waitsForApproval ? (
            <>Tournament will be created as a <strong>draft</strong> for {fixedClub.name}. It waits for LCA approval: send it now, or save the draft and send it later from its management page. An LCA admin publishes it.</>
          ) : (
            <>
          Tournament will be created as a <strong>draft</strong>, hidden from the public until you make it visible in the management page.
            </>
          )}
        </div>
        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <Button type="button" variant="outline" onClick={onBack}><ArrowLeft className="mr-1.5 size-3.5" /> Back</Button>
          {unsent ? (
            <Button asChild className={GOLD}><Link to={`/admin/tournaments/${unsent}`}>Open the draft</Link></Button>
          ) : fixedClub?.waitsForApproval ? (
            <div className="ml-auto flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={onCreate} disabled={creating}>Save draft</Button>
              <Button type="button" className={GOLD} onClick={onSend} disabled={creating}>
                {creating ? 'Sending…' : 'Send for LCA approval'}
              </Button>
            </div>
          ) : (
            <Button type="button" className={GOLD} onClick={onCreate} disabled={creating}>
              {creating ? 'Creating…' : 'Create tournament'}
            </Button>
          )}
        </div>
      </div>
      <PreviewSidebar w={w} />
    </div>
  )
}

// ── Wizard shell ──────────────────────────────────────────────────────────────

/**
 * Owns the wizard's state and the create call. On success it navigates to
 * the new tournament's management page; with standingDirectors on it first
 * reads the signed-in member again, so the manage page finds the director
 * row the create wrote: its guard admits a standing director only to an
 * event they direct, and it lifts view-only for the president only on one.
 */
export function TournamentWizard({ templates, moreTemplates, clubs, fixedClub, scholasticOnly, onCancel }: {
  /** Tournaments offered under "From an existing tournament". */
  templates: ApiTournamentListItem[]
  /** The completed events the list holds but has not read in full: offered too, and read when one is chosen. */
  moreTemplates?: WizardMoreTemplates
  /** Pass for admins only: shows the organizing-club picker. */
  clubs?: ApiClubListItem[]
  /** The club the event is for, shown in words and sent with the create; no other club can be picked or sent. */
  fixedClub?: WizardFixedClub
  /** The Scholastic Director's event: said under the step bar, and read as a director's after it is made. */
  scholasticOnly?: boolean
  onCancel: () => void
}) {
  const navigate = useNavigate()
  const { refreshMember } = useAuth()
  const [step, setStep] = useState<WizardStep>('template')
  const [wizard, setWizard] = useState<WizardState>(defaultWizard())
  const [creating, setCreating] = useState(false)
  // Held at once, before the next draw, so a second press of Save draft or
  // Create tournament while the first is on its way sends nothing: two
  // creates would make two events of the same name.
  const createSent = useRef(false)
  const [createError, setCreateError] = useState<string | null>(null)
  // The fee notes on the sections step, with standingDirectors on: what the
  // signed-in person may do with fees, and whether their payout request has
  // gone.
  const [creation, setCreation] = useState<ApiTournamentCreation | null>(null)
  const [creationAsked, setCreationAsked] = useState(false)
  const [payoutAsked, setPayoutAsked] = useState(false)

  function patchWizard(patch: Partial<WizardState>) {
    setWizard((prev) => ({ ...prev, ...patch }))
  }

  /**
   * Opens the sections step. With standingDirectors on, the first time it
   * opens, the wizard asks what the signed-in person may do with fees, for
   * the notes under the fee table; it never asks as it opens, so a draft
   * saved from the basics is followed by no other request. A failed answer
   * draws no note.
   */
  function openSections() {
    setStep('sections')
    if (!FEATURES.standingDirectors || creationAsked) return
    setCreationAsked(true)
    getTournamentCreation().then(setCreation).catch(() => {})
  }

  /**
   * G1's ask, about no event yet. A failed one is drawn in the wizard's own
   * error line, and the promise rejects, so the sections step's status line
   * says the same words and the panel puts the focus back on the ask.
   */
  async function askForPayoutAccount() {
    try {
      await requestPayoutAccount()
      setPayoutAsked(true)
    } catch (err) {
      setCreateError(askFailedWords(err))
      throw err
    }
  }

  const copiedFromName = wizard.templateType === 'existing' && wizard.existingTournamentId
    ? templateChoices(templates, moreTemplates).find((t) => t.id === wizard.existingTournamentId)?.name
    : undefined

  const [unsent, setUnsent] = useState<string | null>(null)

  async function handleCreate(send = false) {
    if (createSent.current) return
    createSent.current = true
    setCreating(true)
    setCreateError(null)
    try {
      const result = await adminCreateTournament({
        name: wizard.name,
        location: wizard.location,
        date: wizard.startDate,
        endDate: wizard.endDate || null,
        venue: wizard.venue || null,
        entryFee: wizard.sections[0]?.entryFee ?? 0,
        sections: wizard.sections,
        rounds: wizard.rounds,
        maxPlayers: wizard.maxPlayers ? Number(wizard.maxPlayers) : null,
        description: wizard.description || null,
        isRated: wizard.isRated,
        status: 'upcoming' as const,
        timeControl: wizard.timeControl.trim() || null,
        registrationClosesAt: wizard.registrationClosesAt || null,
        customDetails: wizard.customDetails.length ? wizard.customDetails : undefined,
        ...(fixedClub ? { clubId: fixedClub.id } : clubs ? { clubId: wizard.clubId || null } : {}),
      })
      // The manage page reads the events the member directs, as they were
      // read at sign-in. A refresh draws "Loading..." in place of the page
      // while it runs, and the page is drawn once more after it, at its own
      // address, since the router moves inside a transition; so it waits for
      // the switch: with it off a create is followed by no request.
      if (FEATURES.standingDirectors || scholasticOnly) await refreshMember()
      if (send) {
        try {
          await moveTournamentApproval(String(result.id), { action: 'submit' })
        } catch (err) {
          setUnsent(String(result.id))
          setCreateError(`The tournament was saved as a draft, but it was not sent for approval: ${err instanceof Error ? err.message : 'the request failed'} Send it from its management page.`)
          setCreating(false)
          return
        }
      }
      navigate(`/admin/tournaments/${String(result.id)}`)
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create tournament')
      createSent.current = false
      setCreating(false)
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="flex items-center justify-between border-b border-border bg-muted/20 px-5 py-3">
        <p className="text-sm font-semibold text-ink">
          {step === 'template' ? 'Choose a starting point' : WIZARD_STEPS.find((s) => s.key === step)?.label}
        </p>
        <button type="button" onClick={onCancel} aria-label="Close" className="text-muted-foreground hover:text-foreground"><X className="size-4" /></button>
      </div>
      {step !== 'template' && <StepBar current={step} />}
      {scholasticOnly && (
        <p className="border-b border-border px-5 py-3 text-sm text-muted-foreground">
          Scholastic events are free for now, so every fee is $0. Say it is scholastic in the name or a section name,
          for example Scholastic, Youth or K-8.
        </p>
      )}
      {step === 'template' && <StepTemplate w={wizard} set={patchWizard} tournaments={templates} more={moreTemplates} onNext={() => setStep('basics')} />}
      {step === 'basics' && <StepBasics w={wizard} set={patchWizard} clubs={clubs} fixedClub={fixedClub} onBack={() => setStep('template')} onNext={openSections} onDraft={() => { void handleCreate() }} creating={creating} />}
      {step === 'sections' && (
        <StepSections
          w={wizard} set={patchWizard} onBack={() => setStep('basics')} onNext={() => setStep('review')} onDraft={() => { void handleCreate() }} creating={creating} copiedFrom={copiedFromName}
          creation={creation} payoutAsked={payoutAsked} onAskForAccount={askForPayoutAccount} fixedClub={fixedClub}
        />
      )}
      {step === 'review' && <StepReview w={wizard} onBack={() => setStep('sections')} onCreate={() => { void handleCreate() }} onSend={() => { void handleCreate(true) }} unsent={unsent} creating={creating} error={createError} fixedClub={fixedClub} />}
      {createError && step !== 'review' && (
        <p className="border-t border-destructive/30 bg-destructive/10 px-5 py-2 text-sm text-destructive">{createError}</p>
      )}
    </div>
  )
}
