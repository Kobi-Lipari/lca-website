// src/areas/events/components/ScholasticParents.tsx
//
// The Scholastic page for parents (Schol-Final): one page, its jump links in
// page order, no doors and no audience switch. It reads today's
// clearinghouse feed for the upcoming events and the champions list for the
// honor roll, and sends Ask a person through the board contact. The look
// (Bright Scholastic) is put on by the page that draws this, never here; in
// that look the page opens on its own large title, and in the site's own look
// (siteHeader) on the header every other page has, with the Scholastic photo.

import { ORGANIZER_SITE_WORDS } from '@/lib/eventRowWords'
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink } from 'lucide-react'

import { GlossaryLink } from '@/areas/glossary'
import { Button } from '@/components/ui/button'
import { DateBlock } from '@/components/DateBlock'
import { PageHero } from '@/components/PageHero'
import { StatusBadge } from '@/components/StatusBadge'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES, pageTrail } from '@/lib/pageNames'
import { submitContact } from '@/lib/api'
import { FEATURES } from '@/lib/features'
import { GOLD_BUTTON } from '@/lib/brand'
import { cn } from '@/lib/utils'
import { getChampions, getClearinghouse, type ApiChampion } from '@/areas/events/api'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'
import { eventStatus, placesLeft, scholasticEvents } from '@/areas/events/scholasticEvents'
import { FAMILY_PRICE, GRADE_BANDS, KEPT_ABOUT_CHILD, QUESTIONS, SCHOLASTIC_PRICE } from '@/areas/events/scholasticGuide'
import { ScholasticParentsRow } from '@/areas/events/components/ScholasticEventRows'
import { AskAPerson } from '@/areas/events/components/AskAPerson'
import { DayTimeline } from '@/areas/events/components/DayTimeline'
import { Glossary } from '@/areas/events/components/Glossary'
import { HonorRollByBand } from '@/areas/events/components/HonorRollByBand'
import { SeasonSchedule } from '@/areas/events/components/SeasonSchedule'
import { WhatToBring } from '@/areas/events/components/WhatToBring'
import { LoadingList } from '@/components/layout/LoadingRows'

const JUMPS = [
  ['first-tournament', "Your child's first tournament"],
  ['questions', 'Before your first event'],
  ['events', 'Upcoming events'],
  ['season', "This season's schedule"],
  ['clubs', 'Clubs near you'],
  ['honor-roll', 'Honor roll'],
  ['ask', 'Ask a person'],
] as const

/** The jump links the page draws: the season block, and its link, wait for seasonSchedule, so a parent is never sent to a schedule that is not there yet. */
const jumps = () => JUMPS.filter(([id]) => id !== 'season' || FEATURES.seasonSchedule)

const SEASON = '2026 to 2027'

/** Below this width (Tailwind's sm) a long block folds behind its heading. */
const PHONE = '(max-width: 639px)'

function subscribePhone(onChange: () => void) {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
  const query = window.matchMedia(PHONE)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** True on a phone. Read before the first paint, so the page does not move when it settles. */
function usePhone(): boolean {
  return useSyncExternalStore(
    subscribePhone,
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(PHONE).matches,
    () => false,
  )
}

/**
 * One block of "Your child's first tournament": a heading with its words under it, and on a phone the same heading
 * as the summary of a details element that opens in place, closed to begin with, its summary 44 pixels tall. The
 * words stay drawn while it is closed, so a block that keeps state (the packing list's ticks) keeps it.
 */
function Fold({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const phone = usePhone()
  if (!phone) {
    return (
      <div>
        <h3 className="mb-2 text-2xl font-bold text-ink">{title}</h3>
        {children}
      </div>
    )
  }
  return (
    <details data-fold={id} className="group rounded-2xl border border-hairline bg-surface">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 py-2 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus">
        <h3 className="text-2xl font-bold text-ink">{title}</h3>
        <span aria-hidden="true" className="text-ink-muted group-open:rotate-45">+</span>
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  )
}
const FIRST_SHOWN = 4

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-20 py-8">
      <h2 id={`${id}-h`} className="mb-4 text-3xl font-bold text-ink">{title}</h2>
      {children}
    </section>
  )
}

function EventRow({ t }: { t: UnifiedTournament }) {
  if (FEATURES.eventRow) return <ScholasticParentsRow t={t} />
  const lca = t.is_lca === 1
  const left = lca ? placesLeft(t) : null
  const place = t.city ?? t.venue
  return (
    <li className="flex gap-4 rounded-2xl border border-hairline bg-surface p-4">
      <DateBlock value={t.start_date} />
      <div className="min-w-0 flex-1">
        <p className="text-lg font-bold text-ink">{t.name}</p>
        <p className="text-base text-ink-muted">
          {place}{t.state && t.state !== 'LA' ? `, ${t.state}` : ''}
          {!lca && t.organizer ? ` · ${t.organizer}` : ''}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
          {lca ? (
            <>
              <StatusBadge status={eventStatus(t)} on="light" />
              {left !== null && <span className="text-base text-ink">{left} {left === 1 ? 'place' : 'places'} left</span>}
              {t.entry_fee != null && <span className="text-base text-ink">{t.entry_fee > 0 ? `$${t.entry_fee} entry` : 'Free entry'}</span>}
              <Button asChild size="sm" className={cn('min-h-11', GOLD_BUTTON)}>
                <Link to={`/tournaments/${t.id}`}>{t.registration_status === 'open' ? 'Register' : 'View'}</Link>
              </Button>
            </>
          ) : (
            <>
              <StatusBadge status="partner" on="light" />
              {t.link ? (
                <a href={t.link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-base font-semibold text-ink underline underline-offset-2">
                  {ORGANIZER_SITE_WORDS} <ExternalLink className="size-4" aria-hidden="true" />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              ) : (
                <span className="text-base text-ink">{ORGANIZER_SITE_WORDS}</span>
              )}
            </>
          )}
        </div>
      </div>
    </li>
  )
}

function UpcomingEvents({ events, loading }: { events: UnifiedTournament[]; loading: boolean }) {
  const [more, setMore] = useState(false)
  const [nearby, setNearby] = useState(false)
  const inState = events.filter((t) => !t.state || t.state === 'LA')
  const away = events.filter((t) => t.state && t.state !== 'LA')
  const list = nearby ? events : inState
  const shown = more ? list : list.slice(0, FIRST_SHOWN)
  if (loading) return <LoadingList words="Loading events"><p role="status" className="text-base text-ink-muted">Loading events</p></LoadingList>
  if (events.length === 0) {
    return (
      <div className="rounded-2xl border border-hairline bg-surface p-5">
        <p className="text-base font-semibold text-ink">No upcoming scholastic tournaments</p>
        <p className="mt-1 text-base text-ink-muted">Check back soon. Events are added regularly.</p>
      </div>
    )
  }
  return (
    <div>
      <ul className="space-y-3">{shown.map((t) => <EventRow key={`${t.source}-${t.id}`} t={t} />)}</ul>
      <div className="mt-4 flex flex-wrap gap-3">
        {!more && list.length > FIRST_SHOWN && (
          <Button type="button" variant="outline" className="min-h-11" onClick={() => setMore(true)}>Show {list.length - FIRST_SHOWN} more</Button>
        )}
        {away.length > 0 && (
          <Button type="button" variant="outline" className="min-h-11" aria-pressed={nearby} onClick={() => setNearby(!nearby)}>
            {nearby ? 'Hide nearby-state events' : 'Show nearby-state events'}
          </Button>
        )}
        <Button asChild variant="outline" className="min-h-11"><Link to="/tournaments">All tournaments</Link></Button>
      </div>
    </div>
  )
}

const FOR_PARENTS = 'For parents of players in kindergarten through grade 12'

/** `afterBring` is drawn under the packing list: the page puts the notation kit's line there. `siteHeader` opens the page on the site's own page header. */
export function ScholasticParents({ afterBring, siteHeader = false }: { afterBring?: ReactNode; siteHeader?: boolean } = {}) {
  usePageMeta('scholastic')
  const [events, setEvents] = useState<UnifiedTournament[]>([])
  const [loading, setLoading] = useState(true)
  const [champions, setChampions] = useState<ApiChampion[]>([])

  useEffect(() => {
    getClearinghouse(true)
      .then((d) => setEvents(scholasticEvents(d.tournaments ?? [])))
      .catch(() => setEvents([]))
      .finally(() => setLoading(false))
    getChampions().then((d) => setChampions(d.champions ?? [])).catch(() => setChampions([]))
  }, [])

  const card = 'rounded-2xl border border-hairline bg-surface p-5'
  const jumpNav = (
    <nav aria-label="On this page" className={siteHeader ? 'pt-6' : 'mt-5'}>
      <ul className="flex flex-wrap gap-2">
        {jumps().map(([id, label]) => (
          <li key={id}>
            <a href={`#${id}`} className="inline-flex min-h-11 items-center rounded-full border border-field bg-surface px-4 text-base font-semibold text-ink hover:bg-surface-2">{label}</a>
          </li>
        ))}
      </ul>
    </nav>
  )
  return (
    <div data-page="scholastic">
      {siteHeader && <PageHero photo="scholastic" title={PAGES.scholastic.name} trail={pageTrail('scholastic')} subtitle={FOR_PARENTS} />}
      <div className={cn('mx-auto pb-16', siteHeader ? 'max-w-6xl px-4 sm:px-6' : 'max-w-5xl px-4 sm:px-6')}>
      {siteHeader ? jumpNav : (
        <header className="pt-10 pb-2">
          <h1 className="text-5xl font-extrabold text-ink">{PAGES.scholastic.name}</h1>
          <p className="mt-2 text-xl text-ink-muted">{FOR_PARENTS}</p>
          {jumpNav}
        </header>
      )}

      <Section id="first-tournament" title="Your child's first tournament">
        <div className="space-y-8">
          <Fold id="the-day" title="The day">
            <DayTimeline />
          </Fold>
          <Fold id="what-to-bring" title="What to bring">
            <WhatToBring />
            {afterBring}
          </Fold>
          <div>
            <h3 className="mb-2 text-2xl font-bold text-ink">Chess words, in plain English</h3>
            <Glossary />
          </div>
          <div>
            <h3 className="mb-2 text-2xl font-bold text-ink">Sections by grade band</h3>
            <div className={card}>
              <ul className="flex flex-wrap gap-2">
                {GRADE_BANDS.map((b) => (
                  <li key={b.id} className="inline-flex items-center gap-2 rounded-sm px-3 py-1 text-base font-bold text-ink" style={{ background: `var(--${b.hue}-tile)` }}>
                    <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: `var(--${b.hue})` }} />
                    {b.label}
                    <span className="font-normal text-ink-muted">{b.note}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-base text-ink">When you register, eligibility is one yes or no box: "Is your child in the section's grades or below this school year?" No grade, no birthdate.</p>
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-2xl font-bold text-ink">What it costs</h3>
            <div className={card}>
              <ul className="space-y-2 text-base text-ink">
                <li>A Scholastic membership is ${SCHOLASTIC_PRICE} a year; a Family membership is ${FAMILY_PRICE} a year.</li>
                <li>Each event sets its own entry fees. An LCA event's page shows them.</li>
                <li>LCA-run events need an LCA membership, which you can add at checkout.</li>
                <li>Partner events set their own fees on the organizer's site.</li>
              </ul>
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-2xl font-bold text-ink">Safety</h3>
            <div className={card}>
              <p className="text-base text-ink">Parents and coaches may come in at the start of a round to help players settle, and wait outside once games begin. A tournament director runs every event, and children raise a hand for help.</p>
              <p className="mt-3 text-base text-ink">LCA events follow US Chess rules and the US Chess Safe Play Policy. LCA's US Chess Delegates, named on the <Link to="/about/board" className="font-semibold underline underline-offset-2">Board page</Link>, are responsible.</p>
              <p className="mt-3 text-base text-ink">Take concerns to the President or the Scholastic Director, or write to <a href="mailto:info@louisianachess.org" className="font-semibold underline underline-offset-2">info@louisianachess.org</a>.</p>
              <p className="mt-3 text-base text-ink">These are read by volunteers, so for anything urgent, contact 911 or local authorities.</p>
              <p className="mt-3"><a href="#ask" className="font-semibold text-ink underline underline-offset-2">Report a concern</a></p>
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-2xl font-bold text-ink">What LCA keeps about your child</h3>
            <div className={card}>
              <ul className="list-disc space-y-1 pl-5 text-base text-ink">
                {KEPT_ABOUT_CHILD.map((k) => <li key={k}>{k}</li>)}
              </ul>
              <p className="mt-3 text-base text-ink">Nothing else. Children under 13 do not have their own account.</p>
            </div>
          </div>
        </div>
      </Section>

      <Section id="questions" title="Before your first event">
        <div className="divide-y divide-hairline rounded-2xl border border-hairline bg-surface">
          {QUESTIONS.map((x, i) => (
            <details key={x.q} open={i < 2} className="group">
              <summary className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 px-4 py-2 text-lg font-bold text-ink focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus">
                <span>{x.q}</span>
                <span aria-hidden="true" className="text-ink-muted group-open:rotate-45">+</span>
              </summary>
              <p className="px-4 pb-3 text-base text-ink-muted">{x.a}</p>
            </details>
          ))}
        </div>
      </Section>

      <Section id="events" title="Upcoming events">
        <UpcomingEvents events={events} loading={loading} />
      </Section>

      {FEATURES.seasonSchedule && (
        <Section id="season" title="This season's schedule">
          <SeasonSchedule season={SEASON} />
        </Section>
      )}

      <Section id="clubs" title="Clubs near you">
        <div className={card}>
          <p className="text-base text-ink">A club night is an easy way to try chess before an event.</p>
          <Button asChild variant="outline" className="mt-3 min-h-11"><Link to="/clubs">Find a club</Link></Button>
          <p className="mt-3 text-sm text-ink-muted">LCA lists clubs; it doesn't vet or certify them.</p>
        </div>
      </Section>

      <Section id="honor-roll" title="Honor roll">
        <HonorRollByBand champions={champions} allYearsTo={FEATURES.championsPage ? '/champions#scholastic-champions' : FEATURES.newNews ? '/about/champions?title=scholastic' : '/champions'} />
      </Section>

      <Section id="programs" title="Scholastic programs">
        <div className="space-y-4">
          <div className={card}>
            <h3 className="text-xl font-bold text-ink">Rated play, kindergarten through grade 12</h3>
            <p className="mt-2 text-base leading-relaxed text-ink-muted">
              <GlossaryLink id="sanctioned">LCA-sanctioned</GlossaryLink> scholastic tournaments are <GlossaryLink id="rated">US Chess rated</GlossaryLink> and open to players
              from kindergarten through grade 12. <GlossaryLink id="section">Sections</GlossaryLink> are set by grade, so children play others close to their own age.
            </p>
          </div>
          <div className={card}>
            <h3 className="text-xl font-bold text-ink">National recognition</h3>
            <p className="mt-2 text-base leading-relaxed text-ink-muted">
              LCA helps players in kindergarten through grade 12 earn a place in national tournaments. Watch for our Tournament of Champions qualifying events.
            </p>
          </div>
        </div>
      </Section>

      <Section id="get-involved" title="Get involved">
        <div className={card}>
          <p className="text-base leading-relaxed text-ink">
            Interested in bringing chess to your school, starting a scholastic club,
            or sponsoring youth chess in Louisiana? We'd love to hear from you.
          </p>
          <Button asChild variant="outline" className="mt-4 min-h-11 text-ink">
            <Link to="/contact">Contact LCA about scholastic chess</Link>
          </Button>
        </div>
      </Section>

      <Section id="ask" title="Still unsure? Ask a person">
        <AskAPerson send={submitContact} />
      </Section>
      </div>
    </div>
  )
}
