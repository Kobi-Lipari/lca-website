// @vitest-environment jsdom
//
// Small things on the public pages, each held by its own case. Every name
// here is made up.
import { cleanup, render, renderHook, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { EventRow } from '@/components/EventRow'
import { honourName } from '@/components/home/bandsData'
import { eventPageLink } from '@/components/home/eventWords'
import { formatWords } from '@/areas/events/components/discovery/eventsView'
import { HouseholdOptimizer } from '@/areas/membership/components/HouseholdOptimizer'
import { withArticleHeadings } from '@/areas/governance/articleHeadings'
import { usePageMeta } from '@/hooks/usePageTitle'
import { PAGES } from '@/lib/pageNames'
import { tileEntry } from '@/lib/nav'
import { weekendDaysWords } from '@domain/events/weekendCard'
import { clubDescription } from '@domain/clubs/description'
import type { UnifiedTournament } from '@/areas/events/clearinghouse'

afterEach(cleanup)

describe('an event row on a wide phone', () => {
  it('keeps its action under the words until 600 px', () => {
    render(<MemoryRouter><EventRow name="Sample Open" start="2027-01-09" lca={false} meta={[]} action={{ href: 'https://example.org', external: true, label: 'Register' }} /></MemoryRouter>)
    const action = screen.getByRole('link', { name: /Register/ }).parentElement as HTMLElement
    expect(action.className).toContain('max-[599px]:row-start-2')
    expect(action.className).toContain('min-[600px]:self-center')
  })
})

describe('the weekend card', () => {
  it('names the Friday to Sunday its list covers', () => {
    expect(weekendDaysWords({ fri: '2027-01-01', sat: '2027-01-02', sun: '2027-01-03' })).toBe('Jan 1 to 3')
    expect(weekendDaysWords({ fri: '2026-07-31', sat: '2026-08-01', sun: '2026-08-02' })).toBe('Jul 31 to Aug 2')
  })
})

describe('the home page\'s event links', () => {
  const event = (over: Partial<UnifiedTournament>) => ({ id: 'x-1', source: 'clearinghouse', link: 'https://example.org', organizer: 'Sample Club', ...over }) as UnifiedTournament

  it('open this site\'s own page, an outside event\'s too', () => {
    expect(eventPageLink(event({}))).toEqual({ href: '/tournaments/p/x-1', external: false })
    expect(eventPageLink(event({ source: 'lca', id: 't1' }))).toEqual({ href: '/tournaments/t1', external: false })
  })
})

describe('a champion\'s title', () => {
  it('stands before the name', () => {
    expect(honourName({ champion: 'Avery Sample', notes: 'FIDE Master' })).toBe('FM Avery Sample')
    expect(honourName({ champion: 'Avery Sample', notes: null })).toBe('Avery Sample')
  })
})

describe('an event\'s format', () => {
  it('says a type once', () => {
    expect(formatWords({ type: 'classical', rating_system: 'Classical' })).toBe('Classical')
    expect(formatWords({ type: 'classical', rating_system: 'Dual' })).toBe('Classical · Dual rated')
    expect(formatWords({ type: 'classical', rating_system: null })).toBe('Classical')
  })
})

describe('the phone menu\'s About LCA tile', () => {
  it('opens the About page', () => {
    expect(tileEntry('about').href).toBe(PAGES.about.path)
  })
})

describe('the home page\'s tab title', () => {
  it('is the association\'s name alone, as the server sends it', () => {
    renderHook(() => usePageMeta('home'))
    expect(document.title).toBe('Louisiana Chess Association')
  })
})

describe('a club\'s description with no About', () => {
  it('names the town before the meeting line', () => {
    expect(clubDescription(null, 'Tuesdays from 5 PM', 'Sampleton', 'North Louisiana')).toBe('Chess club in Sampleton, Louisiana. Tuesdays from 5 PM')
  })
})

describe('the champions page\'s description', () => {
  it('promises only what the page shows', () => {
    expect(PAGES.champions.description).not.toContain('coming up')
  })
})

describe('the household question', () => {
  it('shows that it opens', () => {
    render(<HouseholdOptimizer />)
    const summary = screen.getByText('Not sure? Answer two questions').closest('summary') as HTMLElement
    expect(within(summary).getByText('+').getAttribute('aria-hidden')).toBe('true')
  })
})

describe('the bylaws\' articles', () => {
  const saved = '<h2>Article I: Name and Purpose<br><br></h2><p>1. Words.<br><br></p><p>Article II: Membership<br><br></p><p>1. Article II of another paper is named here.</p><p>Article IV: By-Laws, Rules, and Directives</p>'

  it('are each a heading, with an address, and are listed', () => {
    const { html, articles } = withArticleHeadings(saved)
    const box = document.createElement('div')
    box.innerHTML = html
    expect([...box.querySelectorAll('h3')].map((h) => [h.id, h.textContent])).toEqual([
      ['article-i', 'Article I: Name and Purpose'],
      ['article-ii', 'Article II: Membership'],
      ['article-iv', 'Article IV: By-Laws, Rules, and Directives'],
    ])
    expect(box.querySelectorAll('p')).toHaveLength(2)
    expect(articles.map((a) => a.id)).toEqual(['article-i', 'article-ii', 'article-iv'])
  })
})
