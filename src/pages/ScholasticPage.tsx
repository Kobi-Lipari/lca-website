// src/pages/ScholasticPage.tsx
import { Suspense, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, ExternalLink, MapPin, Trophy, Users } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { PageHero } from '@/components/PageHero'
import { StatusBadge } from '@/components/StatusBadge'
import { TOURNAMENT_STATUS } from '@/areas/events/tournamentStatus'
import { getClearinghouse } from '@/areas/events/api'
import { type UnifiedTournament } from '@/areas/events/clearinghouse'
import { formatEventDate } from '@/lib/format'
import { isScholasticTournament } from '@/areas/events/scholastic'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES, pageTrail } from '@/lib/pageNames'
import { LCA } from '@/lib/brand'
import { FEATURES } from '@/lib/features'
import { GlossaryLink } from '@/areas/glossary'
import { LoadNotice } from '@/components/LoadNotice'
import { ScholasticTodayRow } from '@/areas/events/components/ScholasticEventRows'
import { ScholasticParents } from '@/areas/events/components/ScholasticParents'
import { ParentQuestions } from '@/areas/events/components/ParentQuestions'
import { ScopeStylesheetReady, ThemeScope } from '@/components/ThemeScope'
import { ScholasticKitLine } from '@/areas/scanner/components/ScholasticKitLine'
import { LoadingRows } from '@/components/layout/LoadingRows'

function ScholasticCard({ t }: { t: UnifiedTournament }) {
  if (FEATURES.eventRow) return <ScholasticTodayRow t={t} />
  const isLca = t.is_lca === 1
  const status = TOURNAMENT_STATUS[t.status ?? 'upcoming'] ?? TOURNAMENT_STATUS.upcoming
  const sections = t.sections ?? []

  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {/* No External badge: every card here but the LCA's own is another organizer's, and the organizer is named below (decision 119). */}
          <p className="font-semibold text-ink">{t.name}</p>
          {/* Each icon keeps its size and sits on the first line of its words, however they wrap. */}
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
            <span className="flex items-start gap-1">
              <Calendar className="mt-[3px] size-3.5 shrink-0 text-gold-ink" />
              {formatEventDate(t.start_date)}
            </span>
            {(t.city || t.venue) && (
              <span className="flex items-start gap-1">
                <MapPin className="mt-[3px] size-3.5 shrink-0 text-gold-ink" />
                <span className="min-w-0">{t.city ?? t.venue}{t.state && t.state !== 'LA' ? `, ${t.state}` : ''}</span>
              </span>
            )}
            {!isLca && t.organizer && (
              <span className="flex items-start gap-1">
                <Users className="mt-[3px] size-3.5 shrink-0 text-gold-ink" />
                <span className="min-w-0">{t.organizer}</span>
              </span>
            )}
          </div>
          {sections.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {sections.map((s) => {
                const name = s.name
                return (
                  <span
                    key={name}
                    className="rounded-full border border-ink/20 bg-ink/7 px-2 py-0.5 text-[10px] font-medium text-ink"
                  >
                    {name}
                  </span>
                )
              })}
            </div>
          )}
        </div>
        <div className="flex flex-shrink-0 flex-col items-end gap-2">
          {isLca && (
            <StatusBadge tone={status.tone} on="light">{status.label}</StatusBadge>
          )}
          {isLca ? (
            <Button asChild size="sm" variant={t.registration_status === 'open' ? 'commit' : 'outline'} className="min-h-11 text-xs">
              <Link to={`/tournaments/${t.id}`}>
                {t.registration_status === 'open' ? 'Register' : 'View'}
              </Link>
            </Button>
          ) : t.link ? (
            <Button asChild size="sm" variant="outline" className="min-h-11 text-xs">
              <a href={t.link} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-1 size-3" /> Details
              </a>
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}

function ScholasticPageToday() {
  usePageMeta('scholastic')
  const [tournaments, setTournaments] = useState<UnifiedTournament[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    getClearinghouse(true)
      .then((d) => {
        // An error answer has no list: it is a failed read, not an empty calendar.
        if (!Array.isArray(d.tournaments)) throw new Error('No list in the answer')
        const scholastic = d.tournaments
          .filter((t) => isScholasticTournament(t.name, t.sections, t.eligibility))
          // LCA events first, then soonest first within each group
          .sort(
            (a, b) =>
              b.is_lca - a.is_lca ||
              (a.start_date ?? '').localeCompare(b.start_date ?? ''),
          )
        setTournaments(scholastic)
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false))
  }, [attempt])

  const askAgain = () => {
    setFailed(false)
    setLoading(true)
    setAttempt((n) => n + 1)
  }

  return (
    <div>
      {/* ── Hero ── */}
      <PageHero
        photo="scholastic"
        title={PAGES.scholastic.name}
        trail={pageTrail('scholastic')}
        subtitle="Tournaments, programs, and resources for players in kindergarten through grade 12, and the educators who support them."
      />

      {/* Questions parents ask, with the next scholastic event beside them (parentGuide). */}
      {FEATURES.parentGuide && <ParentQuestions events={tournaments} loading={loading} failed={failed} />}

      {/* ── Two-zone body ── */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
        <div className="grid gap-10 lg:grid-cols-2">

          {/* ── Left: Tournaments ── */}
          <div>
            <div className="mb-4 flex items-center gap-2">
              <Trophy className="size-5 text-gold-ink" />
              <h2 className="text-xl font-bold text-ink">Scholastic tournaments</h2>
            </div>
            <p className="-mt-2 mb-4 text-xs text-muted-foreground">
              LCA events and regional youth tournaments from the Gulf South tournament calendar, by date.
            </p>

            {loading ? (
              <>
                {/* The one wait pattern (LoadingRows): a quiet block where the first card will be, about its height on a phone and on a wide screen, so the page below does not jump when the list arrives. */}
                <p role="status" className="sr-only">Loading tournaments…</p>
                <LoadingRows count={1} rowClass="h-56 sm:h-36" />
              </>
            ) : failed ? (
              <LoadNotice alert words="The tournaments could not be loaded. Check your connection and try again." onRetry={askAgain} />
            ) : tournaments.length === 0 ? (
              <div className="rounded-xl border border-dashed px-6 py-10 text-center">
                <Trophy className="mx-auto mb-3 size-8 text-muted-foreground" />
                <p className="font-medium text-ink">No upcoming scholastic tournaments</p>
                <p className="mt-1 text-sm text-muted-foreground">Check back soon. Events are added regularly.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {tournaments.map((t) => (
                  <ScholasticCard key={`${t.source}-${t.id}`} t={t} />
                ))}
              </div>
            )}

            <div className="mt-5">
              <Button asChild variant="outline" className="min-h-11 w-full sm:w-auto">
                <Link to="/tournaments">See all tournaments</Link>
              </Button>
            </div>
          </div>

          {/* ── Right: Programs ── */}
          <div>
            <div className="mb-4 flex items-center gap-2">
              <Users className="size-5 text-gold-ink" />
              <h2 className="text-xl font-bold text-ink">Scholastic programs</h2>
            </div>

            <div className="space-y-4">

              <div
                className="rounded-xl border bg-card p-5 shadow-sm"
                style={{ borderLeftColor: LCA.gold, borderLeftWidth: 3 }}
              >
                <h3 className="font-semibold text-ink">Rated play, kindergarten through grade 12</h3>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                  <GlossaryLink id="sanctioned">LCA-sanctioned</GlossaryLink> scholastic tournaments are <GlossaryLink id="rated">US Chess rated</GlossaryLink> and open to players
                  from kindergarten through grade 12. <GlossaryLink id="section">Sections</GlossaryLink> are set by grade, so children play others close to their own age.
                </p>
              </div>

              <div
                className="rounded-xl border bg-card p-5 shadow-sm"
                style={{ borderLeftColor: LCA.gold, borderLeftWidth: 3 }}
              >
                <h3 className="font-semibold text-ink">National recognition</h3>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                  LCA helps players in kindergarten through grade 12 earn a place in national tournaments. Watch for our Tournament of Champions qualifying events.
                </p>
              </div>

            </div>

            {/* The notation kit's line, on the new Scholastic page only (scanner2 and newScholastic). */}
            <ScholasticKitLine />

            <div className="mt-6 rounded-xl border-[3px] border-lca-gold bg-brand-navy p-5 text-white">
              <h3 className="font-semibold">Get involved</h3>
              <p className="mt-2 text-sm text-white/65 leading-relaxed">
                Interested in bringing chess to your school, starting a scholastic club,
                or sponsoring youth chess in Louisiana? We'd love to hear from you.
              </p>
              <Button asChild variant="outline" className="mt-4 h-auto min-h-11 whitespace-normal py-2 text-ink">
                <Link to="/contact?to=scholastic-director">Contact LCA about scholastic chess</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

/**
 * The Scholastic page. With newScholastic off it is today's page; with it on
 * it is the one page for parents. The Bright Scholastic look wraps it when
 * themeScholastic and newLook are on too (without it the page opens on the
 * site's own page header), and the page waits (three seconds
 * at most) for the look's stylesheet and faces before it first paints.
 */
export function ScholasticPage() {
  if (!FEATURES.newScholastic) return <ScholasticPageToday />
  const look = FEATURES.themeScholastic && FEATURES.newLook
  if (!look) return <ScholasticParents siteHeader afterBring={<ScholasticKitLine />} />
  return (
    <ThemeScope scope="scholastic" layout="box" data-layout="scholastic" className="bg-ground text-ink">
      <Suspense fallback={<div className="min-h-screen" />}>
        <ScholasticParents afterBring={<ScholasticKitLine />} />
        <ScopeStylesheetReady scope="scholastic" />
      </Suspense>
    </ThemeScope>
  )
}
