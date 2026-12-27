// @vitest-environment jsdom
//
// Older members and anyone on a small or short screen: 44 pixel targets, words of 14 pixels or more where they must
// be read, standings headings with full names and a plain key, a chosen membership card that shows in dark mode, and
// no bar stuck over a very short screen. These read the classes.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { StandingsTable } from '@/areas/live/components/StandingsTable'

const read = (path: string) => readFileSync(join(__dirname, '../..', path), 'utf8')
afterEach(cleanup)

describe('targets at least 44 pixels', () => {
  it.each([
    ['src/components/layout/SiteFooter.tsx', "folds ? 'min-h-11 text-[15px]' : 'min-h-11 text-[14.5px]'"],
    ['src/components/layout/SiteFooter.tsx', "folds ? 'h-12 px-4 text-[0.9375rem] font-semibold' : 'h-11 px-4 text-sm font-semibold'"],
    ['src/areas/events/components/discovery/Rail.tsx', "const LINK = 'inline-flex min-h-11 items-center"],
    ['src/components/PageSeal.tsx', 'inline-flex min-h-11 min-w-11 items-center'],
    ['src/components/SocialFeed.tsx', 'flex min-h-11 items-center gap-0.5 text-sm'],
    ['src/pages/ContactPage.tsx', 'inline-flex min-h-11 items-center text-ink underline'],
  ])('%s', (file, classes) => expect(read(file)).toContain(classes))
})

describe('words of 14 pixels or more', () => {
  it.each([
    ['src/components/AppearanceControl.tsx', 'text-[13px]'],
    ['src/components/layout/SiteFooter.tsx', 'text-[13.5px]'],
    ['src/components/layout/SiteFooter.tsx', 'text-xs font-semibold uppercase'],
    ['src/pages/BoardPage.tsx', '<p className="text-[11px] font-semibold uppercase'],
    ['src/pages/ContactPage.tsx', '<p className="text-xs text-muted-foreground">'],
  ])('%s holds no %s', (file, small) => expect(read(file)).not.toContain(small))
})

describe('standings headings', () => {
  it('carry full names for a screen reader and a plain key', () => {
    const player = { member_id: 'a', full_name: 'Sample Player', section: 'Open', place: 1, score: 1, wins: 1, draws: 0, losses: 0, rating: 1200, tiebreaks: { modifiedMedian: 1, solkoff: 1, cumulative: 1, oppCumulative: 1 } }
    render(<StandingsTable standings={[player as never]} sectionName="Open" />)
    for (const name of ['Points', 'Wins, draws and losses', 'Modified Median', 'Solkoff', 'Cumulative', "Opponents' Cumulative"]) {
      expect(screen.getByRole('columnheader', { name })).toBeTruthy()
    }
    expect(screen.getByText(/Pts: points · W-D-L: wins, draws and losses · MM: Modified Median/)).toBeTruthy()
  })
})

describe('dark mode and short screens', () => {
  it('marks the chosen membership card clearly in dark mode', () => {
    expect(read('src/pages/MembershipPage.tsx')).toContain('dark:ring-[3px] dark:ring-lca-gold')
  })

  it.each([
    'src/areas/governance/components/ContentsRail.tsx',
    'src/areas/clubs/components/SectionNav.tsx',
    'src/areas/events/components/discovery/ListView.tsx',
    'src/pages/BecomeSponsorPage.tsx',
  ])('%s drops its stuck bar on a very short screen', (file) => expect(read(file)).toContain('[@media(max-height:500px)]:'))
})
