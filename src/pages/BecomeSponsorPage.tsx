// src/pages/BecomeSponsorPage.tsx
//
// Become a sponsor (the becomeSponsor switch), at /sponsor: why chess, where a sponsor's support goes, the seven
// sponsorship levels with their prices, a button to the Contact page, and a download link for the sponsorship package
// PDF only while Admin's Site settings holds an address for it. No email address or phone number is written here, and the
// page says nothing about tax status.
import { Link } from 'react-router-dom'
import { ArrowUpRight, BookOpen, Building2, School, Package } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageHero } from '@/components/PageHero'
import { usePageMeta } from '@/hooks/usePageTitle'
import { ACTION_SIZE } from '@/lib/brand'
import { navEntry } from '@/lib/nav'
import { PAGES, pageTrail } from '@/lib/pageNames'
import { FEATURES } from '@/lib/features'
import { useSponsorPackage } from '@/lib/siteSettings'
import { SPONSOR_LEVELS, dollars, type LevelWords, type SponsorLevelId } from '@domain/settings/sponsorLevels'

const SUPPORT = [
  { icon: Package, title: 'Equipment', words: 'Boards, pieces and clocks for tournaments, school clubs and community events.' },
  { icon: School, title: 'Youth and schools', words: 'Starting and growing chess clubs in Louisiana schools, with memberships for students.' },
  { icon: BookOpen, title: 'Learning', words: 'Chess books and instruction that help new players and organizers build skills.' },
  { icon: Building2, title: 'Access', words: 'Tournament space and support that bring chess into more communities.' },
] as const

/** One line for each level, in the order of the list, as the sponsorship package words it. */
const LEVEL_LINES: Record<LevelRow, string> = {
  grandmaster: 'Everything in Champion Partner, plus presenting sponsor of a signature LCA event of the year, your banner at LCA events all year, and a monthly sponsor spotlight on LCA social media.',
  champion: 'Everything in Statewide Partner, plus named sponsor of one LCA tournament, your logo on louisianachess.org for 12 months, and a feature in the LCA newsletter.',
  statewide: 'Regional Partner recognition plus a featured acknowledgment at the supported event.',
  highSchool: 'Equips one high school club with 10 tournament sets with carrying cases, 10 digital clocks, 10 scorebooks, a demonstration board, and 10 LCA scholastic memberships and 10 US Chess youth memberships. Recognition includes your logo on the website, social media and the newsletter, a certificate of appreciation, photos of the equipment presentation (with consent), an invitation to the presentation ceremony, and an annual impact report.',
  regional: "Event Partner recognition plus your logo on the supported event's digital sponsor materials.",
  event: "Community Partner recognition plus your name on the supported event's sponsor materials.",
  community: 'Your name listed in a sponsor thank you after the supported event.',
}

const CARD = 'rounded-xl border border-border bg-card p-5'

type LevelRow = Exclude<SponsorLevelId, 'other'>

/**
 * The part of a level's line that says what the level adds, when the line begins by naming another level: after
 * "Everything in X, plus" or "X recognition plus". Null for a line that stands on its own. The High School Chess
 * Package is a different kind of gift and keeps its full text.
 */
function addedWords(id: LevelRow, line: string): string | null {
  if (id === 'highSchool') return null
  const lead = /^(?:Everything in .+?, plus |.+? recognition plus )/.exec(line)
  return lead ? line.slice(lead[0].length) : null
}

/** The levels from the lowest price to the highest. */
function ladderOrder<T extends { price: number | null }>(levels: readonly T[]): T[] {
  return [...levels].sort((a, b) => (a.price ?? 0) - (b.price ?? 0))
}

/** The sponsor ladder's list: one row for each level, lowest price first. */
function Ladder({ levels }: { levels: readonly LevelWords[] }) {
  return (
    <ol className="mt-5 list-none divide-y divide-border overflow-hidden rounded-xl border border-border bg-card p-0">
      {levels.map((level) => {
        const line = LEVEL_LINES[level.id as LevelRow]
        const added = addedWords(level.id as LevelRow, line)
        return (
          <li key={level.id} data-level={level.id} className="grid gap-x-6 gap-y-1 p-5 sm:grid-cols-[6.5rem_minmax(0,1fr)]">
            <p className="text-lg font-bold tabular-nums text-ink">{dollars(level.price ?? 0)}</p>
            <div>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h3 className="text-lg font-bold text-ink">{level.name}</h3>
                {level.id === 'highSchool' && (
                  <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-sm font-semibold text-ink">Equips one school club</span>
                )}
              </div>
              {added === null ? (
                <p className="mt-1.5 text-base leading-relaxed text-muted-foreground">{line}</p>
              ) : (
                <>
                  <p aria-hidden="true" className="mt-1.5 text-base leading-relaxed text-muted-foreground"><span className="font-semibold text-ink">Adds:</span> {added}</p>
                  <p className="sr-only">{line}</p>
                </>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

/**
 * The phone's bar above the tab bar: the lowest price, and the button to the Contact page. It stands on the dock's
 * height (--bottom-chrome-h, unset where no dock is drawn), and from 768 pixels up, where the dock goes, so does the bar:
 * the band under the page header is the action there. A space of its own after the page keeps the last line clear of it.
 */
function LadderBar({ contact, count, from }: { contact: string; count: number; from: number }) {
  return (
    <>
      <div aria-hidden="true" className="h-16 md:hidden print:hidden [@media(max-height:500px)]:hidden" />
      <div
        data-slot="sponsor-bar"
        className="fixed inset-x-0 bottom-[var(--bottom-chrome-h,0px)] z-30 flex items-center justify-between gap-3 border-t border-border bg-background px-4 py-2 md:hidden print:hidden [@media(max-height:500px)]:hidden"
      >
        <p className="text-sm font-semibold text-ink">From {dollars(from)} · {NUMBER_WORDS[count] ?? count} levels</p>
        <Button asChild variant="do" className="min-h-11 shrink-0">
          <Link to={contact}>Contact LCA</Link>
        </Button>
      </div>
    </>
  )
}

const NUMBER_WORDS: Record<number, string> = { 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight' }

/** `packageUrl` is for a test or a fixture; the page reads the address from the site settings when it is left out. */
export function BecomeSponsorPage({ packageUrl }: { packageUrl?: string | null }) {
  usePageMeta('sponsor')
  const contact = `${navEntry('contact').href ?? '/contact'}?subject=sponsorship`
  const read = useSponsorPackage()
  const pdf = packageUrl === undefined ? read : packageUrl
  const levels = SPONSOR_LEVELS.filter((l) => l.id !== 'other')
  const ladder = FEATURES.sponsorLadder
  const lowest = ladderOrder(levels)
  return (
    <div>
      <PageHero photo="sponsor" title={PAGES.sponsor.name} trail={pageTrail('sponsor')} subtitle="Help more people in Louisiana find a game." />

      {ladder && (
        <div data-slot="sponsor-band" className="border-b border-border bg-card">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 sm:px-6 py-4">
            <p className="text-lg font-bold text-ink">Talk to us about sponsoring</p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Button asChild variant="do" size="lg" className={ACTION_SIZE}>
                <Link to={contact}>Contact LCA</Link>
              </Button>
              {pdf && (
                <Button asChild variant="outline" size="lg" className={ACTION_SIZE}>
                  <a href={pdf} target="_blank" rel="noopener noreferrer">
                    Package (PDF)
                    <ArrowUpRight aria-hidden="true" className="size-4" />
                    <span className="sr-only">, opens in a new tab</span>
                  </a>
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="mx-auto max-w-5xl space-y-14 px-4 sm:px-6 py-10">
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
                {/* On a phone the mark sits beside its title, to save height; from 640 pixels it stands above it. */}
                <div className="flex items-center gap-3 sm:block">
                  <Icon aria-hidden="true" className="size-6 shrink-0 text-ink" />
                  <h3 className="min-w-0 text-lg font-bold text-ink sm:mt-3">{title}</h3>
                </div>
                <p className="mt-2 text-base leading-relaxed text-muted-foreground sm:mt-1.5">{words}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="sponsor-levels">
          <h2 id="sponsor-levels" className="text-2xl font-bold text-ink">Choose your level</h2>
          {ladder ? (
            <Ladder levels={lowest} />
          ) : (
            <ul className="mt-5 grid list-none gap-4 p-0 md:grid-cols-2">
              {levels.map((level) => (
                <li key={level.id} data-level={level.id} className={CARD}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h3 className="text-lg font-bold text-ink">{level.name}</h3>
                    <p className="text-lg font-bold tabular-nums text-ink">{dollars(level.price ?? 0)}</p>
                  </div>
                  <p className="mt-2 text-base leading-relaxed text-muted-foreground">{LEVEL_LINES[level.id as LevelRow]}</p>
                </li>
              ))}
            </ul>
          )}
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
            <Button asChild variant="do" size="lg" className={ACTION_SIZE}>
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
      {ladder && <LadderBar contact={contact} count={lowest.length} from={lowest[0].price ?? 0} />}
    </div>
  )
}
