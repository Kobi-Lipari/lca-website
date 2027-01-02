// src/areas/clubs/components/ClubProfile.tsx
//
// The club page as a profile (the clubProfile switch), drawn by ClubPage.tsx
// from the same answer in place of the page it draws with the switch off:
//   - One navy header with the club's own badge, its name as the page's h1,
//     its city and region, and the page's three actions: Contact the club
//     (the one gold button), Directions to its first place with a point, and
//     Share, whose outcome the page's one status says under them. The LCA's
//     logo plate is not drawn, since the site's top bar carries the mark.
//   - A facts card, first on a phone and at the right on a wide page, where it
//     stays in view: when the club meets, in short lines read from its own
//     sentence with the sentence itself under them, where, and what is good to
//     know (its cost, who is welcome and its links), then the month the listing
//     was last checked and Suggest an update.
//   - About only when the club's words say something the schedule does not
//     (saysNothingNew in domain/clubs/dayLabels.ts), then its events, news,
//     photos and people, each only with something in it, Contact, and the
//     nearest clubs as rows with a badge.
//   - No section links and no strip with the page's address: the page is short,
//     and Share copies the address.
// Photo 1 is drawn as a short band over About, not as a full cover, so people
// in it stay small, and the others are under Photos. Who keeps a club is not said here, as on the page with the
// switch off: the keeper's own line and the invitation to be its rep are passed
// in by the page, which decides both.
import type { ReactNode, Ref } from 'react'
import { Link } from 'react-router-dom'
import { Check, ExternalLink, MapPin } from 'lucide-react'

import { cn } from '@/lib/utils'
import { PAGES, SECTION_STEPS } from '@/lib/pageNames'
import { HeroTrail } from '@/components/PageSeal'
import { Button } from '@/components/ui/button'
import { FollowStar } from '@/areas/live'
import {
  CLEAR_OF_BARS, CONTROL, CONTROLS_CLEAR_OF_BARS, SECTION_IDS, WORD_LINK, cityLine, copyLink, focusContactForm, hasWords, pageLink, paragraphs, photoSrc, webLink, type DrawnSection, type Keeper,
} from '@/areas/clubs/clubPage'
import { directionsUrl, type PlacePoint } from '@/areas/clubs/clubMap'
import { nearbyHeading } from '@/areas/clubs/clubPageRows'
import { ASK_FOR_TIMES, FACTS } from '@/areas/clubs/profileWords'
import { AuthorLine } from '@/areas/clubs/components/AuthorLine'
import { ClubBadge, DayLabels } from '@/areas/clubs/components/ClubRowParts'
import { ClubEvents } from '@/areas/clubs/components/ClubEvents'
import { ClubLinks, SectionHeading } from '@/areas/clubs/components/ClubAbout'
import { ClubNews } from '@/areas/clubs/components/ClubNews'
import { ClubPeople } from '@/areas/clubs/components/ClubPeople'
import { ClubPhotos } from '@/areas/clubs/components/ClubPhotos'
import { ClubContact } from '@/areas/clubs/components/ContactRelayForm'
import { LCAMap } from '@/areas/clubs/components/LCAMap'
import { SUMMER_ONLY, meetingLabels, saysNothingNew } from '@domain/clubs/dayLabels'
import { ABOUT_LABELS, ABOUT_TICKS, aboutHeading, aboutLabel, whenAndWhereHeading, whenAndWhereLabel } from '@domain/clubs/pageWords'
import type { ClubPageResponse, ClubPhoto } from '@domain/contracts'

type Place = ClubPageResponse['places'][number]

/** The header's quiet buttons: a white outline on the navy. */
const ON_NAVY = 'border border-white/70 text-white underline-offset-4 hover:border-white hover:underline'

/** A panel of the page's main column. The page's own sections, drawn inside one, leave their bands' ground and rules to it (said as a width, since the dark look's rule for lines passes over a class that names a side's 0). */
const PANEL = 'min-w-0 rounded-xl border border-hairline bg-surface [&>section]:[border-block-width:0] [&>section]:bg-transparent [&>section]:py-5'

/** The facts card's map, in pixels. */
const MAP_HEIGHT = 180

/** The room the header takes while the club's answer is on its way, in the header's own navy, so the page under it does not move. */
export function ProfileWait() {
  return <div aria-hidden="true" data-slot="club-page-wait" className="h-[206px] bg-brand-navy sm:h-[175px]" />
}

/** The navy header: the trail, the badge, the name and the line under it, and the three actions with the page's one status. */
function ProfileHeader({ club, headingRef, place, said, say }: {
  club: ClubPageResponse['club']
  headingRef?: Ref<HTMLHeadingElement>
  place: PlacePoint | null
  said: string
  say: (words: string) => void
}) {
  async function share() {
    const address = pageLink(window.location.origin, club.slug)
    say('')
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: club.name, url: address })
        say('Shared.')
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') say('Not shared.')
        else say(await copyLink(address))
      }
      return
    }
    say(await copyLink(address))
  }

  return (
    <section data-slot="club-profile-header" className="border-b-[3px] border-lca-gold bg-brand-navy text-white">
      <div className="mx-auto max-w-6xl px-4 pt-3 pb-4 sm:px-6 sm:pt-6 sm:pb-6">
        <HeroTrail trail={[{ label: PAGES.home.name, to: PAGES.home.path }, SECTION_STEPS.clubs, { label: club.name }]} className="-mt-2 mb-1 sm:mb-2" />
        <div className="flex flex-col gap-4 @3xl:flex-row @3xl:items-center @3xl:gap-6">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <ClubBadge name={club.name} logo={club.logo} size="header" />
            <div className="min-w-0">
              <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-bold leading-tight tracking-tight text-white outline-none [overflow-wrap:anywhere] sm:text-4xl">{club.name}</h1>
              <p className="mt-1 break-words text-sm text-white/80">{cityLine(club.city, club.region)}</p>
              <FollowStar kind="club" targetKey={club.id} name={club.name} showWord onDark className="-ml-2" />
            </div>
          </div>
          <div className="min-w-0 @3xl:shrink-0">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <Button asChild variant="commit" className={cn(CONTROL, 'px-3 sm:px-4')}>
                <a href={`#${SECTION_IDS.contact}`} onClick={focusContactForm}>Contact the club</a>
              </Button>
              {place && (
                <a
                  href={directionsUrl(place)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Directions to ${place.name} (opens in a new tab)`}
                  className={cn(CONTROL, 'px-3 sm:px-4', ON_NAVY)}
                >
                  Directions
                </a>
              )}
              <button type="button" onClick={() => { void share() }} className={cn(CONTROL, 'px-3 sm:px-4', ON_NAVY)}>Share</button>
            </div>
            <p role="status" className={cn('max-w-md break-words text-sm text-white', said && 'mt-2')}>{said}</p>
          </div>
        </div>
      </div>
    </section>
  )
}

/** One row of the facts card: its label over what the club said. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border-t border-hairline px-4 py-3 first:[border-top-width:0]">
      <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">{label}</h3>
      <div className="mt-1 space-y-1 break-words text-base text-ink">{children}</div>
    </div>
  )
}

/** One of the club's places. With two, each has its own way in the visitor's maps app; with one, the header's Directions is it. */
function PlaceLines({ place, way }: { place: Place; way: boolean }) {
  const point = typeof place.latitude === 'number' && typeof place.longitude === 'number' ? { lat: place.latitude, lng: place.longitude } : null
  return (
    <li className="flex gap-2">
      <MapPin aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-ink" />
      <div className="min-w-0 break-words">
        <p className="font-semibold">{place.name}</p>
        {hasWords(place.street) && <p className="text-sm">{place.street}</p>}
        {hasWords(place.note) && <p className="whitespace-pre-line text-sm">{place.note}</p>}
        {way && point && (
          <a href={directionsUrl(point)} target="_blank" rel="noopener noreferrer" aria-label={`Directions to ${place.name} (opens in a new tab)`} className={cn(WORD_LINK, 'text-sm')}>
            Directions
            <ExternalLink aria-hidden="true" className="size-4 shrink-0" />
          </a>
        )}
      </div>
    </li>
  )
}

/** When, where and good to know, in one card, with the month the listing was last checked and Suggest an update at its foot. */
function FactsCard({ answer, pins, update, className }: { answer: ClubPageResponse; pins: PlacePoint[]; update: ReactNode; className?: string }) {
  const { club, about, places } = answer
  const statement = hasWords(answer.statement.text) ? answer.statement.text.trim() : null
  const { long, summerOnly } = meetingLabels(statement)
  const ticks = [about.weekend_play && ABOUT_TICKS.weekendPlay, about.scholastic_friendly && ABOUT_TICKS.scholasticFriendly].filter((t): t is string => !!t)
  const links = [about.facebook, about.website, about.other].some((url) => webLink(url) !== null)
  const goodToKnow = hasWords(about.cost) || hasWords(about.welcome) || ticks.length > 0 || links
  return (
    <section id={SECTION_IDS.when_and_where} aria-label={whenAndWhereLabel(club.name)} data-slot="club-facts" className={cn(CLEAR_OF_BARS, 'flex min-w-0 flex-col overflow-hidden rounded-xl border border-hairline bg-surface', className)}>
      <h2 className="sr-only">{whenAndWhereHeading()}</h2>
      <div>
        <Fact label={FACTS.meets}>
          {long.map((line) => <p key={line} className="font-semibold">{line}</p>)}
          {summerOnly && <p className="text-sm font-semibold">{SUMMER_ONLY}</p>}
          {statement
            ? <p className={cn('whitespace-pre-line', long.length > 0 && 'text-sm')}>{statement}</p>
            : <a href={`#${SECTION_IDS.contact}`} onClick={focusContactForm} className={WORD_LINK}>{ASK_FOR_TIMES}</a>}
        </Fact>
        {places.length > 0 && (
          <Fact label={FACTS.where}>
            <ul aria-label={places.length > 1 ? 'The club\'s places' : 'The club\'s place'} className="space-y-2">
              {places.map((place, i) => <PlaceLines key={`${i}:${place.name}`} place={place} way={places.length > 1} />)}
            </ul>
          </Fact>
        )}
        {goodToKnow && (
          <Fact label={FACTS.good}>
            {hasWords(about.cost) && <p className="whitespace-pre-line"><span className="font-semibold">{ABOUT_LABELS.cost}:</span> {about.cost.trim()}</p>}
            {hasWords(about.welcome) && <p className="whitespace-pre-line"><span className="font-semibold">{ABOUT_LABELS.welcome}:</span> {about.welcome.trim()}</p>}
            {ticks.length > 0 && (
              <ul className="space-y-1">
                {ticks.map((tick) => (
                  <li key={tick} className="flex items-center gap-2"><Check aria-hidden="true" className="size-4 shrink-0 text-ok" />{tick}</li>
                ))}
              </ul>
            )}
            {links && <ClubLinks about={about} />}
          </Fact>
        )}
        <div className="flex flex-wrap items-center justify-between gap-x-4 border-t border-hairline px-4 py-1">
          {answer.statement.told && <p className="text-sm text-ink-muted">{answer.statement.told}</p>}
          {update}
        </div>
      </div>
      {/* Under the facts on a phone, over them on a wide page, where the card stands beside the page's other parts. */}
      {pins.length > 0 && (
        <div className="border-t border-hairline empty:hidden @3xl:order-first @3xl:border-t-0 @3xl:border-b [&>div]:rounded-none [&>div]:border-0">
          <LCAMap key={club.id} mode="single" clubName={club.name} places={pins} directions={false} quietWithoutKey height={MAP_HEIGHT} />
        </div>
      )}
    </section>
  )
}

/** The nearest clubs, each a row that is one link: its badge, its name, its town and the distance as the server words it, and when it meets. */
function NearbyRows({ nearest }: { nearest: ClubPageResponse['nearest'] }) {
  return (
    <div data-slot="nearby-clubs" className={cn(PANEL, 'pt-5 pb-2')}>
      <div className="px-4 sm:px-6"><SectionHeading compact={false}>{nearbyHeading()}</SectionHeading></div>
      <ul className="mt-2">
        {nearest.slice(0, 3).map((club) => (
          <li key={club.slug} className="border-t border-hairline first:[border-top-width:0]">
            <Link to={`/clubs/${encodeURIComponent(club.slug)}`} className="group flex items-start gap-3 px-4 py-3 text-sm text-ink outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-focus focus-visible:ring-inset sm:px-6">
              <ClubBadge name={club.name} logo={club.logo} />
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold leading-snug underline-offset-2 [overflow-wrap:anywhere] group-hover:underline">{club.name}</span>
                {' '}
                <span className="block break-words text-ink-muted">{[club.city.trim(), club.distance.trim()].filter(Boolean).join(' · ')}</span>
                {' '}
                <DayLabels statement={club.statement} className="mt-1.5" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="px-4 sm:px-6"><Link to={PAGES.clubs.path} className={cn(WORD_LINK, 'text-sm')}>Clubs near you</Link></p>
    </div>
  )
}

export function ClubProfile({ answer, sections, photos, pins, keeper, headingRef, said, say, update, rep }: {
  answer: ClubPageResponse
  /** The sections the page draws, as it works them out with the switch off. */
  sections: readonly DrawnSection[]
  /** The club's photos at the server's own address. */
  photos: readonly ClubPhoto[]
  /** The club's places with a point. */
  pins: PlacePoint[]
  keeper: Keeper | null
  headingRef?: Ref<HTMLHeadingElement>
  /** What the page's one status says now, and what sets it. */
  said: string
  say: (words: string) => void
  /** Suggest an update's button, which the page passes with the sheet it opens. */
  update: ReactNode
  /** The invitation to be the club's rep, or null. */
  rep: ReactNode
}) {
  const { club, about } = answer
  const words = hasWords(about.text) && !saysNothingNew(about.text, answer.statement.text) ? about.text.trim() : null
  const [photo = null, ...others] = photos
  const cover = photo ? photoSrc(photo.url) : null
  return (
    <div data-slot="club-page" data-layout="profile" className="@container bg-ground text-ink">
      <div className={CONTROLS_CLEAR_OF_BARS}>
        <ProfileHeader club={club} headingRef={headingRef} place={pins[0] ?? null} said={said} say={say} />
        {keeper && <AuthorLine keeper={keeper} />}
        <div className="mx-auto grid max-w-6xl gap-4 px-4 py-4 sm:px-6 sm:py-6 @3xl:grid-cols-[minmax(0,1.6fr)_minmax(20rem,1fr)] @3xl:items-start @3xl:gap-6">
          <FactsCard
            answer={answer}
            pins={pins}
            update={update}
            className="@3xl:col-start-2 @3xl:row-start-1 [@media(min-height:44rem)]:@3xl:sticky [@media(min-height:44rem)]:@3xl:top-[calc(var(--header-h,4rem)+1rem)]"
          />
          <div className="@container min-w-0 space-y-4 @3xl:col-start-1 @3xl:row-start-1">
            {cover && photo && (
              <img src={cover} alt={photo.caption} width={1440} height={480} fetchPriority="high" decoding="async" className="aspect-[3/1] w-full rounded-xl bg-surface-2 object-cover object-center" />
            )}
            {words && (
              <div className={PANEL}>
                <section id={SECTION_IDS.about} aria-label={aboutLabel(club.name)} className={cn(CLEAR_OF_BARS, 'px-4 sm:px-6')}>
                  <SectionHeading compact={false}>{aboutHeading()}</SectionHeading>
                  <div className="mt-2 space-y-3 break-words text-base leading-relaxed text-ink">
                    {paragraphs(words).map((part, i) => <p key={i} className="whitespace-pre-line">{part}</p>)}
                  </div>
                </section>
              </div>
            )}
            {sections.includes('events') && <div className={PANEL}><ClubEvents id={SECTION_IDS.events} events={answer.events} /></div>}
            {sections.includes('news') && <div className={PANEL}><ClubNews id={SECTION_IDS.news} news={answer.news} /></div>}
            {sections.includes('photos') && others.length > 0 && <div className={PANEL}><ClubPhotos id={SECTION_IDS.photos} photos={others} /></div>}
            {sections.includes('people') && <div className={PANEL}><ClubPeople id={SECTION_IDS.people} people={answer.people ?? []} /></div>}
            {sections.includes('contact') && (
              <div className={PANEL}>
                <ClubContact id={SECTION_IDS.contact} address={club.slug} region={club.region} goesTo={answer.contact.goes_to} />
              </div>
            )}
            {answer.nearest.length > 0 && <NearbyRows nearest={answer.nearest} />}
            {rep}
          </div>
        </div>
      </div>
    </div>
  )
}
