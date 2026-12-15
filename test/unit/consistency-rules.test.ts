// test/unit/consistency-rules.test.ts
//
// Source rules for the words a visitor reads, so a page cannot slip back
// into a second spelling (the review's items on names, titles and formats):
//
// - every public page sets its tab title and meta description from its entry
//   in src/lib/pageNames.ts, with no title of its own;
// - the page's heading and its breadcrumb come from the same entry;
// - no "USCF" in visible copy, no "K-12" or "kindergarten to" in prose, no
//   "Technical support" for Website help;
// - the home page and /membership list the same tiers in the same order;
// - an event date is written by formatEventDate, never a local formatter.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PAGES, type PageKey } from '@/lib/pageNames'
import { TIER_CARDS } from '@/areas/membership/components/tierCopy'

const ROOT = join(__dirname, '..', '..')
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8')

/** The files of a folder, deep, as paths from the repository's root. */
function files(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = join(dir, name)
    return statSync(join(ROOT, path)).isDirectory() ? files(path) : [path]
  })
}

/** Source with its comments taken out, so a rule reads the code and the words, not the notes. */
function code(file: string): string {
  return read(file)
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')
}

/** The pages that set a title from their entry, and the entry each uses. */
const PAGE_FILES: ReadonlyArray<[string, PageKey]> = [
  ['src/pages/TournamentsPage.tsx', 'tournaments'],
  ['src/areas/events/components/discovery/EventsDiscovery.tsx', 'tournaments'],
  ['src/pages/ClubsPage.tsx', 'clubs'],
  ['src/pages/ClubsIndexPage.tsx', 'clubs'],
  ['src/pages/ChampionsPage.tsx', 'champions'],
  ['src/pages/AboutChampionsPage.tsx', 'champions'],
  ['src/pages/MembershipPage.tsx', 'membership'],
  ['src/pages/NewMembershipPage.tsx', 'membership'],
  ['src/pages/AboutPage.tsx', 'about'],
  ['src/pages/BoardPage.tsx', 'board'],
  ['src/pages/BylawsPage.tsx', 'bylaws'],
  ['src/pages/MinutesPage.tsx', 'minutes'],
  ['src/pages/AnnualMeetingPage.tsx', 'annualMeeting'],
  ['src/pages/ScholasticPage.tsx', 'scholastic'],
  ['src/pages/NewsPage.tsx', 'news'],
  ['src/pages/NewsFeedPage.tsx', 'news'],
  ['src/pages/ContactPage.tsx', 'contact'],
  ['src/pages/SupportPage.tsx', 'support'],
  ['src/pages/SearchPage.tsx', 'search'],
  ['src/pages/LoginPage.tsx', 'login'],
  ['src/pages/RegisterPage.tsx', 'register'],
  ['src/pages/ForgotPasswordPage.tsx', 'forgotPassword'],
  ['src/pages/RunTournamentPage.tsx', 'runTournament'],
  ['src/areas/scanner/components/NewScanner.tsx', 'scanner'],
  ['src/areas/scanner/legacy/TodayScanner.tsx', 'scanner'],
  ['src/pages/HomePage.tsx', 'home'],
]

describe('every public page takes its tab title and description from pageNames', () => {
  for (const [file, key] of PAGE_FILES) {
    it(`${file} calls usePageMeta('${key}')`, () => {
      const source = code(file)
      expect(source).toMatch(new RegExp(`usePageMeta\\('${key}'`))
      expect(source, 'no title of its own').not.toMatch(/usePageTitle\(\s*['"`]/)
    })
  }

  it('leaves no public page with a middle dot or a hyphen between its name and the site in a title', () => {
    for (const file of [...files('src/pages'), ...files('src/areas/clubs/components')]) {
      if (!/\.tsx?$/.test(file)) continue
      expect(code(file), file).not.toMatch(/\$\{SITE_NAME\}`[^`]*·|· \$\{SITE_NAME\}|' · Louisiana Chess Association/)
    }
  })

  it('draws the heading and the breadcrumb of the About group from the page\'s entry', () => {
    for (const [file, key] of [['src/pages/BoardPage.tsx', 'board'], ['src/pages/BylawsPage.tsx', 'bylaws'], ['src/pages/MinutesPage.tsx', 'minutes'], ['src/pages/ChampionsPage.tsx', 'champions'], ['src/pages/AboutPage.tsx', 'about']] as const) {
      const source = code(file)
      expect(source, file).toContain(`page="${key}"`)
      expect(source, file).toContain(`title={PAGES.${key === 'champions' ? 'champions' : key}.name}`)
    }
  })

  it('keeps the page names the pages use in step with the table', () => {
    expect(PAGES.board.name).toBe('Board and regions')
    expect(PAGES.support.name).toBe('Website help')
  })
})

describe('the breadcrumb is built by pageTrail on every section page', () => {
  it('has no hand-written Home trail on the public pages named above', () => {
    for (const [file] of PAGE_FILES) {
      if (file === 'src/pages/HomePage.tsx') continue
      expect(code(file), file).not.toMatch(/\{ label: 'Home', to: '\/' \}/)
    }
  })

  it('has no hand-written Home trail in the governance layout or the club directory', () => {
    for (const file of ['src/areas/governance/components/GovLayout.tsx', 'src/areas/clubs/components/ClubDirectory.tsx', 'src/areas/clubs/components/DirectoryLoading.tsx']) {
      expect(code(file), file).not.toMatch(/\{ label: 'Home', to: '\/' \}/)
    }
  })
})

/** Files whose words a visitor does not read as copy: exports for the US Chess report, old records, and the one place that rewrites the old letters. */
const USCF_ALLOWED = new Set([
  'src/areas/workspace/reportCsv.ts',
  'src/areas/workspace/eventFile.ts',
  'src/areas/events/components/discovery/eventsView.ts',
])

describe('"US Chess", never "USCF", in what a visitor reads', () => {
  it('has no "USCF" in a string or in the words of any page or component', () => {
    const found: string[] = []
    for (const file of [...files('src'), ...files('domain')]) {
      if (!/\.(ts|tsx)$/.test(file) || USCF_ALLOWED.has(file)) continue
      for (const line of code(file).split('\n')) {
        // Words: inside quotes, or JSX text; an identifier such as setUscfPlayer has no capitals run of four.
        if (/(['"`][^'"`\n]*\bUSCF\b[^'"`\n]*['"`])|(>[^<>{}\n]*\bUSCF\b[^<>{}\n]*<)/.test(line)) found.push(`${file}: ${line.trim()}`)
      }
    }
    expect(found).toEqual([])
  })
})

describe('one way to say the grades and Website help', () => {
  it('says "kindergarten through grade 12", never "kindergarten to", "K-12 students" or "12th grade"', () => {
    const found: string[] = []
    for (const file of [...files('src'), ...files('domain')]) {
      if (!/\.(ts|tsx)$/.test(file)) continue
      const text = code(file)
      for (const bad of [/kindergarten to\b/i, /\bK-12 (students|players|rated|educators)/, /through 12th grade/i, /to 12th grade/i]) {
        if (bad.test(text)) found.push(`${file}: ${bad}`)
      }
    }
    expect(found).toEqual([])
  })

  it('has no "Technical support" label and no "Support" label for the support page', () => {
    expect(code('src/pages/ContactPage.tsx')).not.toMatch(/Technical support/)
    expect(code('src/components/layout/Footer.tsx')).not.toMatch(/label: 'Support'/)
    expect(code('src/components/layout/Navbar.tsx')).not.toMatch(/label: 'Support'/)
  })
})

describe('the tiers on the home page and on /membership', () => {
  const NAMES = TIER_CARDS.map((tier) => tier.name)

  it('are Adult, Scholastic, Senior, Family on the tier cards', () => {
    expect(NAMES).toEqual(['Adult', 'Scholastic', 'Senior', 'Family'])
  })

  it('are in the same order, with the same names, on the home page\'s membership band', () => {
    const band = code('src/components/home/MembershipBand.tsx')
    const order = [...band.matchAll(/name: '(Adult|Scholastic|Senior|Family)'/g)].map((m) => m[1])
    expect(order.slice(0, 4)).toEqual(NAMES)
    expect(order.slice(4, 8)).toEqual(NAMES)
  })

  it('are in the same order on the /membership page', () => {
    const page = code('src/pages/MembershipPage.tsx')
    const order = [...page.matchAll(/short: '(Adult|Scholastic|Senior|Family)'/g)].map((m) => m[1])
    expect(order).toEqual(NAMES)
  })

  it('write the age range the one way on every tier', () => {
    expect(TIER_CARDS.find((tier) => tier.name === 'Scholastic')?.who).toBe('Kindergarten through grade 12')
    expect(code('src/components/home/MembershipBand.tsx')).toContain("who: 'Kindergarten through grade 12'")
  })
})

describe('event dates are written by formatEventDate', () => {
  const PUBLIC = [
    'src/pages/HomePage.tsx', 'src/pages/TournamentsPage.tsx', 'src/pages/ScholasticPage.tsx', 'src/pages/NewsPage.tsx', 'src/pages/ClubDetailPage.tsx',
    'src/components/home/WeekendCard.tsx', 'src/components/home/NewsBand.tsx', 'src/components/home/ScholasticCard.tsx', 'src/components/home/eventWords.ts',
    'src/areas/events/components/discovery/TableView.tsx', 'src/areas/events/components/discovery/eventsView.ts', 'src/areas/events/components/LatestList.tsx',
    'src/areas/events/components/ParentQuestions.tsx', 'src/areas/events/components/FromTheClubs.tsx', 'src/areas/events/components/ChampionHeadlines.tsx',
    'src/areas/clubs/components/ClubEventsList.tsx', 'src/areas/clubs/components/ClubWaitingEvents.tsx', 'src/areas/clubs/clubPageRows.ts',
    'src/components/SocialFeed.tsx', 'src/components/FacebookFeed.tsx', 'src/lib/posts.ts',
  ]

  it('has no formatDate call and no local date formatter in the public pages and rows', () => {
    for (const file of PUBLIC) {
      const text = code(file)
      expect(text, file).not.toMatch(/\bformatDate\(/)
      if (file !== 'src/lib/posts.ts') expect(text, file).not.toMatch(/toLocaleDateString/)
    }
  })

  it('writes the club\'s "Last checked" month with the short month name', () => {
    expect(code('functions/utils/clubs/authorLine.ts')).toContain('checkMonthWords')
  })
})
