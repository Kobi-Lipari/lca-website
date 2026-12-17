// src/pages/BecomeSponsorPage.tsx
//
// Become a sponsor (the becomeSponsor switch), at /sponsor: why chess, where a sponsor's support goes, the seven
// sponsorship levels with their prices, a button to the Contact page, and a download link for the sponsorship package
// PDF only while Admin's Site settings holds an address for it. No email address or phone number is written here, and the
// page says nothing about tax status.
import { Link } from 'react-router-dom'
import { ArrowUpRight, BookOpen, Building2, GraduationCap, Package } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageHero } from '@/components/PageHero'
import { usePageMeta } from '@/hooks/usePageTitle'
import { ACTION_SIZE } from '@/lib/brand'
import { navEntry } from '@/lib/nav'
import { PAGES, pageTrail } from '@/lib/pageNames'
import { useSponsorPackage } from '@/lib/siteSettings'
import { SPONSOR_LEVELS, dollars, type SponsorLevelId } from '@domain/settings/sponsorLevels'

const SUPPORT = [
  { icon: Package, title: 'Equipment', words: 'Boards, pieces and clocks for tournaments, school clubs and community events.' },
  { icon: GraduationCap, title: 'Youth and schools', words: 'Starting and growing chess clubs in Louisiana schools, with memberships for students.' },
  { icon: BookOpen, title: 'Learning', words: 'Chess books and instruction that help new players and organizers build skills.' },
  { icon: Building2, title: 'Access', words: 'Tournament space and support that bring chess into more communities.' },
] as const

/** One line for each level, in the order of the list, as the sponsorship package words it. */
const LEVEL_LINES: Record<Exclude<SponsorLevelId, 'other'>, string> = {
  grandmaster: 'Everything in Champion Partner, plus presenting sponsor of a signature LCA event of the year, your banner at LCA events all year, and a monthly sponsor spotlight on LCA social media.',
  champion: 'Everything in Statewide Partner, plus named sponsor of one LCA tournament, your logo on louisianachess.org for 12 months, and a feature in the LCA newsletter.',
  statewide: 'Regional Partner recognition plus a featured acknowledgment at the supported event.',
  highSchool: 'Equips one high school club with 10 tournament sets with carrying cases, 10 digital clocks, 10 scorebooks, a demonstration board, and 10 LCA scholastic memberships and 10 US Chess youth memberships. Recognition includes your logo on the website, social media and the newsletter, a certificate of appreciation, photos of the equipment presentation (with consent), an invitation to the presentation ceremony, and an annual impact report.',
  regional: "Event Partner recognition plus your logo on the supported event's digital sponsor materials.",
  event: "Community Partner recognition plus your name on the supported event's sponsor materials.",
  community: 'Your name listed in a sponsor thank you after the supported event.',
}

const CARD = 'rounded-xl border border-border bg-card p-5'

/** `packageUrl` is for a test or a fixture; the page reads the address from the site settings when it is left out. */
export function BecomeSponsorPage({ packageUrl }: { packageUrl?: string | null }) {
  usePageMeta('sponsor')
  const contact = navEntry('contact').href ?? '/contact'
  const read = useSponsorPackage()
  const pdf = packageUrl === undefined ? read : packageUrl
  const levels = SPONSOR_LEVELS.filter((l) => l.id !== 'other')
  return (
    <div>
      <PageHero title={PAGES.sponsor.name} trail={pageTrail('sponsor')} subtitle="Help more people in Louisiana find a game." />

      <div className="mx-auto max-w-5xl space-y-14 px-6 py-10">
        <section aria-labelledby="sponsor-why" className="max-w-3xl">
          <h2 id="sponsor-why" className="text-2xl font-bold text-ink">Chess is for everyone</h2>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">
            Chess builds focus, patience and problem solving. It brings people of every age and background to the same board. The Louisiana Chess Association supports tournaments, school chess clubs and community events across the state.
          </p>
        </section>

        <section aria-labelledby="sponsor-goes">
          <h2 id="sponsor-goes" className="text-2xl font-bold text-ink">Where your support goes</h2>
          <ul className="mt-5 grid list-none gap-4 p-0 sm:grid-cols-2">
            {SUPPORT.map(({ icon: Icon, title, words }) => (
              <li key={title} className={CARD}>
                <Icon aria-hidden="true" className="size-6 text-ink" />
                <h3 className="mt-3 text-lg font-bold text-ink">{title}</h3>
                <p className="mt-1.5 text-base leading-relaxed text-muted-foreground">{words}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="sponsor-levels">
          <h2 id="sponsor-levels" className="text-2xl font-bold text-ink">Choose your level</h2>
          <ul className="mt-5 grid list-none gap-4 p-0 md:grid-cols-2">
            {levels.map((level) => (
              <li key={level.id} data-level={level.id} className={CARD}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h3 className="text-lg font-bold text-ink">{level.name}</h3>
                  <p className="text-lg font-bold tabular-nums text-ink">{dollars(level.price ?? 0)}</p>
                </div>
                <p className="mt-2 text-base leading-relaxed text-muted-foreground">{LEVEL_LINES[level.id as Exclude<SponsorLevelId, 'other'>]}</p>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            Recognition is coordinated for the event or program supported and depends on production deadlines and available space. Final benefits are confirmed with each partner.
          </p>
        </section>

        <section aria-labelledby="sponsor-kind" className="max-w-3xl">
          <h2 id="sponsor-kind" className="text-2xl font-bold text-ink">In kind gifts are welcome</h2>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">Boards and clocks, chess books and tournament space all help. Tell us what you would like to give.</p>
        </section>

        <section aria-labelledby="sponsor-talk" className="max-w-3xl rounded-xl border border-border bg-card p-6">
          <h2 id="sponsor-talk" className="text-2xl font-bold text-ink">Talk with us</h2>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">Send us a message and a board member will reply about the level and the events or programs you would like to support.</p>
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Button asChild variant="gold" size="lg" className={ACTION_SIZE}>
              <Link to={contact}>Talk with us about sponsoring</Link>
            </Button>
            {pdf && (
              <a href={pdf} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-base font-semibold text-ink underline underline-offset-4 hover:no-underline">
                Download the sponsorship package (PDF)
                <ArrowUpRight aria-hidden="true" className="size-4" />
                <span className="sr-only">, opens in a new tab</span>
              </a>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
