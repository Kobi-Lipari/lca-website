// src/pages/ClubDetailPage.tsx
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft, Calendar, Mail, MapPin, Newspaper, Trophy, User, Users,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  getClub,
  type ApiClubDetail,
  type ApiClubNews,
  type ApiClubOfficer, type ApiClubTournament,
} from '@/lib/api'
import { clubColorTint, clubTextColor, clubTextOnDark } from '@/areas/clubs/clubColors'
import { LinkedText } from '@/components/LinkedText'
import { cn } from '@/lib/utils'
import { usePageTitle } from '@/hooks/usePageTitle'
import { LCAMap } from '@/areas/clubs/components/LCAMap'
import { FollowStar } from '@/areas/live/components/FollowStar'
import { ACTION_SIZE, GOLD_BUTTON, LCA } from '@/lib/brand'
import { FEATURES } from '@/lib/features'
import { formatEventDate } from '@/lib/format'

const LCA_GOLD = LCA.gold
const NAVY = LCA.navy

/** The one contact line, in the strip and in Visit us: it goes through LCA (decision 122). */
const CONTACT_WORDS = 'Ask LCA about this club'

function formatOfficerRole(role: string): string {
  return role.replace(/\b\w/g, (c) => c.toUpperCase())
}

/** Navy text on light club colors, white text on dark ones — some clubs use
 *  dark brand colors and the old hardcoded navy-on-color was unreadable. */
function readableTextOn(hex: string): string {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex)
  if (!m) return NAVY
  const n = parseInt(m[1], 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b
  return luminance > 150 ? NAVY : '#ffffff'
}

const statusBadge: Record<string, { label: string; className: string }> = {
  upcoming: { label: 'Upcoming', className: 'bg-lca-gold/15 text-gold-ink-badge-club' },
  active: { label: 'In progress', className: 'bg-ok-100 text-ok' },
  completed: { label: 'Completed', className: 'bg-muted text-muted-foreground' },
}

function TournamentRow({ t, color }: { t: ApiClubTournament; color: string }) {
  const badge = statusBadge[t.status] ?? statusBadge.upcoming
  return (
    <li
      className="flex flex-col gap-2 rounded-xl border bg-card p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
      style={{ backgroundColor: clubColorTint(color, 0.04) }}
    >
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-medium text-ink">{t.name}</p>
          <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-medium', badge.className)}>
            {badge.label}
          </span>
        </div>
        <p className="text-sm text-muted-foreground">{formatEventDate(t.date)}</p>
      </div>
      <Button asChild variant="outline" size="sm" className="min-h-11">
        <Link to={`/tournaments/${t.id}`}>
          {t.status === 'completed' ? 'View results' : 'View tournament'}
        </Link>
      </Button>
    </li>
  )
}

export function ClubDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [club, setClub] = useState<ApiClubDetail | null>(null)
  const [officers, setOfficers] = useState<ApiClubOfficer[]>([])
  const [tournaments, setTournaments] = useState<ApiClubTournament[]>([])
  const [news, setNews] = useState<ApiClubNews[]>([])
  // The route param is known at first render, so a missing id is the state we
  // start in rather than something an effect corrects a render later.
  const [loading, setLoading] = useState(!!id)
  const [notFound, setNotFound] = useState(!id)
  const [error, setError] = useState<string | null>(null)

  usePageTitle(club?.name ?? 'Club')

  useEffect(() => {
    if (!id) return
    getClub(id)
      .then((data) => {
        setClub(data.club)
        setOfficers(data.officers)
        setTournaments(data.tournaments)
        setNews(data.news)
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : 'Failed to load club'
        if (msg.toLowerCase().includes('not found')) setNotFound(true)
        else setError(msg)
      })
      .finally(() => setLoading(false))
  }, [id])

  if (loading) return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
      <p className="text-muted-foreground">Loading club…</p>
    </div>
  )

  if (error) return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 text-center">
      <p className="text-destructive">{error}</p>
      <Button asChild className="mt-6" variant="outline">
        <Link to="/clubs"><ArrowLeft className="size-4" /> Back to clubs</Link>
      </Button>
    </div>
  )

  if (notFound || !club) return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 text-center">
      <Users className="mx-auto size-12 text-muted-foreground" />
      <h1 className="mt-4 text-2xl font-bold text-ink">Club not found</h1>
      <Button asChild className="mt-6" variant="outline">
        <Link to="/clubs"><ArrowLeft className="size-4" /> Back to clubs</Link>
      </Button>
    </div>
  )

  const color = club.color || LCA_GOLD
  // Words in the club's colour: brand gold, every club's colour until it
  // picks one, takes the gold-ink token (clubTextColor).
  const textColor = clubTextColor(club.color)
  const imageUrl = club.image_url
  const buttonText = readableTextOn(color)
  // With clubEmailHidden on, the page offers the contact form in place of
  // the club's address and never draws the address, even from an answer
  // that still carries it (D29; WS09's relay replaces the link).
  const emailHidden = FEATURES.clubEmailHidden

  const upcoming = tournaments.filter((t) => t.status === 'upcoming' || t.status === 'active')
  const recent = tournaments.filter((t) => t.status === 'completed').slice(0, 5)

  return (
    <div>
      {/* ── Hero ── */}
      {/* data-ground="dark": the navy is an inline style here, not a navy
          class, so this marker is what gives the links the gold focus ring
          under the new look. */}
<section
  className="border-b-[3px] text-white"
  style={{ backgroundColor: LCA.navy, borderBottomColor: color }}
  data-ground="dark"
>
  <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
    <Link
      to="/clubs"
      className="inline-flex items-center gap-1.5 text-sm text-white/55 transition-colors hover:text-lca-gold"
    >
      <ArrowLeft className="size-3.5" /> All clubs
    </Link>

    <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-center">
      {imageUrl && (
        <div className="h-24 w-24 flex-shrink-0 overflow-hidden rounded-xl border border-white/15 bg-white shadow-sm sm:h-28 sm:w-28">
          <div
            className="h-full w-full bg-contain bg-center bg-no-repeat"
            style={{ backgroundImage: `url(${imageUrl})` }}
          />
        </div>
      )}
      <div className="min-w-0">
        <div className="mb-2 flex items-center gap-2.5">
          <span
            className="size-2.5 flex-shrink-0 rounded-full"
            style={{ backgroundColor: color }}
          />
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {club.name}
          </h1>
          <FollowStar kind="club" targetKey={club.id} name={club.name} showWord onDark />
        </div>
        <div className="flex flex-col gap-2 text-sm text-white/70 sm:flex-row sm:flex-wrap sm:gap-x-5">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="size-4 flex-shrink-0 text-lca-gold" />
            {club.city}, LA
          </span>
          {/* Under the new look the strip names the city only: when, where and how to reach the club are said once, in Visit us (decision 119). */}
          {!FEATURES.newLook && club.meeting_schedule && (
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="size-4 flex-shrink-0 text-lca-gold" />
              {club.meeting_schedule}
            </span>
          )}
          {!FEATURES.newLook && (emailHidden || club.contact_email) && (
            <span className="inline-flex items-center gap-1.5">
              <Mail className="size-4 flex-shrink-0 text-lca-gold" />
              {emailHidden ? (
                <Link to="/contact" className="underline underline-offset-2 hover:text-white">
                  {CONTACT_WORDS}
                </Link>
              ) : club.contact_email}
            </span>
          )}
        </div>
      </div>
    </div>
  </div>
</section>

      {/* ── Body ── */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
        <div className="grid gap-8 lg:grid-cols-3">

          {/* ── Main column ── */}
          <div className="space-y-8 lg:col-span-2">

            {/* About */}
            {(club.description || (!FEATURES.newLook && club.location)) && (
              <div>
                <h2 className="text-xl font-bold text-ink">About</h2>
                {club.description && (
                  <p className="mt-3 text-muted-foreground">{club.description}</p>
                )}
                {!FEATURES.newLook && club.location && (
                  <p className="mt-2 text-sm text-muted-foreground">
                    <span className="font-medium text-ink">Meeting location:</span>{' '}
                    {club.location}
                  </p>
                )}
              </div>
            )}

            {/* Officers */}
            {officers.length > 0 && (
              <div>
                <div className="flex items-center gap-2">
                  <User className="size-5 text-gold-ink" />
                  <h2 className="text-xl font-bold text-ink">Officers</h2>
                </div>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                  {officers.map((officer) => (
                    <li
                      key={`${officer.full_name}-${officer.role}`}
                      className="overflow-hidden rounded-xl border bg-card shadow-sm"
                      style={{ borderLeftColor: color, borderLeftWidth: 3 }}
                    >
                      <div className="px-4 py-3">
                        <p className="font-medium text-ink">{officer.full_name}</p>
                        <p className={cn('text-sm', clubTextOnDark(club.color))} style={{ color: textColor }}>
                          {formatOfficerRole(officer.role)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Upcoming tournaments */}
            <div>
              <div className="flex items-center gap-2">
                <Trophy className="size-5 text-gold-ink" />
                <h2 className="text-xl font-bold text-ink">Upcoming tournaments</h2>
              </div>
              {upcoming.length > 0 ? (
                <ul className="mt-4 space-y-3">
                  {upcoming.map((t) => (
                    <TournamentRow key={t.id} t={t} color={color} />
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-sm text-muted-foreground">
                  No upcoming club tournaments scheduled. Check back soon.
                </p>
              )}
            </div>

            {/* Recent results */}
            {recent.length > 0 && (
              <div>
                <h2 className="text-xl font-bold text-ink">Recent tournaments</h2>
                <ul className="mt-4 space-y-3">
                  {recent.map((t) => (
                    <TournamentRow key={t.id} t={t} color={color} />
                  ))}
                </ul>
              </div>
            )}

            {/* News */}
            {news.length > 0 && (
              <div>
                <div className="flex items-center gap-2">
                  <Newspaper className="size-5 text-gold-ink" />
                  <h2 className="text-xl font-bold text-ink">Club news</h2>
                </div>
                <ul className="mt-4 space-y-4">
                  {news.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-xl border bg-card p-5 shadow-sm"
                    >
                      <p className={cn('text-xs font-medium', clubTextOnDark(club.color))} style={{ color: textColor }}>
                        {formatEventDate(item.news_date)}
                      </p>
                      <h3 className="mt-1 font-semibold text-ink">{item.title}</h3>
                      <p className="mt-2 break-words text-sm text-muted-foreground"><LinkedText text={item.excerpt} /></p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* ── Sidebar ── */}
          {/* Under the new look it comes first under the hero on a phone and a tablet, so when and where come before the rest. */}
          <div className={FEATURES.newLook ? 'order-first h-fit space-y-4 lg:order-none lg:sticky lg:top-20' : 'h-fit space-y-4 lg:sticky lg:top-20'}>
            <div className="overflow-hidden rounded-xl border shadow-sm">
              <div
                className="px-5 py-4 text-white"
                style={{ backgroundColor: NAVY }}
              >
                <h2 className="font-semibold">Visit us</h2>
              </div>
              <div className="bg-card p-5">
                <dl className="space-y-3 text-sm">
                  {club.meeting_schedule && (
                    <div>
                      <dt className="font-medium text-ink">When</dt>
                      <dd className="text-muted-foreground">{club.meeting_schedule}</dd>
                    </div>
                  )}
                  {club.location && (
                    <div>
                      <dt className="font-medium text-ink">Where</dt>
                      <dd className="text-muted-foreground">{club.location}</dd>
                    </div>
                  )}
                </dl>
                {/* One contact line with no label above it (decision 122). Today's answer says nothing of the club's own address, so the line goes through LCA, as the form it opens does. */}
                {(emailHidden || club.contact_email) && (
                  <p data-visit-contact className="mt-3 text-sm">
                    {emailHidden ? (
                      <Link to="/contact" className="font-medium text-ink underline underline-offset-2">
                        {CONTACT_WORDS}
                      </Link>
                    ) : (
                      <a
                        href={`mailto:${club.contact_email}`}
                        className={cn('hover:underline', clubTextOnDark(club.color))}
                        style={{ color: textColor }}
                      >
                        {club.contact_email}
                      </a>
                    )}
                  </p>
                )}
                <p className="mt-4 text-xs text-muted-foreground">
                  New players are always welcome. No membership required to attend your first meeting.
                </p>
                {/* Under the new look the site's gold primary action, as everywhere else, in every look and in dark mode (decision 119). */}
                {FEATURES.newLook ? (
                  <Button asChild className={cn('mt-4 w-full', ACTION_SIZE, GOLD_BUTTON)}>
                    <Link to="/membership">Join LCA</Link>
                  </Button>
                ) : (
                  <Button
                    asChild
                    className="mt-4 w-full font-semibold"
                    style={{ backgroundColor: color, color: buttonText }}
                  >
                    <Link to="/membership">Join LCA</Link>
                  </Button>
                )}
                {/* Map goes LAST: the -mx-5/-mb-5 bleed means anything after it
                    renders on top of the map (the overlap bug in the screenshots). */}
                <div data-slot="club-map" className="mt-5 -mx-5 -mb-5 overflow-hidden dark:[filter:invert(0.92)_hue-rotate(180deg)_brightness(0.92)_contrast(0.9)_saturate(0.7)]">
                  <LCAMap
                    mode="single"
                    clubName={club.name}
                    location={club.latitude != null && club.longitude != null ? { lat: club.latitude, lng: club.longitude } : null}
                    height={200}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}