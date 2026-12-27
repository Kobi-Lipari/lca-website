// @vitest-environment jsdom
//
// The plain-language pass: time controls spelled out, the glossary's words and links, and a rating system in words.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { spellTimeControl } from '@domain/format'
import { ratingWords } from '@/areas/events/ratingWords'

const { RUN_BY_LCA } = await import('@/lib/eventRowWords')
const { GlossaryLink, GLOSSARY_ENTRIES } = await import('@/areas/glossary')
const { GlossaryPage } = await import('@/pages/GlossaryPage')

afterEach(() => cleanup())

describe('spellTimeControl', () => {
  it.each([
    ['G/60+30', '60 minutes each, plus 30 seconds a move'],
    ['G/90;d5', '90 minutes each, with a 5 second delay'],
    ['G/30+5', '30 minutes each, plus 5 seconds a move'],
    ['G/60', '60 minutes each'],
    ['G/1+1', '1 minute each, plus 1 second a move'],
  ])('writes %s as %s', (raw, words) => expect(spellTimeControl(raw)).toBe(words))

  it('gives back what it cannot read, and nothing for nothing', () => {
    expect(spellTimeControl('40/90, SD/30;d5')).toBe('40/90, SD/30;d5')
    expect(spellTimeControl(null)).toBe('')
  })
})

describe('ratingWords', () => {
  it('says a bare kind as rated and leaves other text alone', () => {
    expect(ratingWords('Dual')).toBe('Dual rated')
    expect(ratingWords('US Chess regular')).toBe('US Chess regular')
  })
})

describe('the glossary', () => {
  it('defines who runs a tournament in the words the lists use', () => {
    const terms = GLOSSARY_ENTRIES.map((e) => e.term)
    expect(terms).toContain('Outside organizer')
    expect(terms).toContain(RUN_BY_LCA)
    for (const gone of ['Partner event', 'External']) expect(terms).not.toContain(gone)
  })

  it('defines the seventeen words, each once, with an address of its own', () => {
    expect(GLOSSARY_ENTRIES.map((e) => e.term)).toEqual(['US Chess', 'US Chess ID', 'Rating', 'Rated', 'Unrated', 'Sanctioned', 'Dual rated', 'Classical', 'Time control', 'Section', 'Bye', 'Outside organizer', 'Run by LCA', 'Round', 'Swiss', 'Quad', 'Affiliate'])
    expect(new Set(GLOSSARY_ENTRIES.map((e) => e.id)).size).toBe(17)
  })

  it('explains the words a newcomer meets first', () => {
    const plain = (term: string) => GLOSSARY_ENTRIES.find((e) => e.term === term)?.plain ?? ''
    expect(plain('US Chess')).toContain('national chess organization')
    expect(plain('US Chess ID')).toContain('number')
    expect(plain('Rating')).toContain('number')
    expect(plain('Affiliate')).toContain('US Chess')
    expect(plain('Classical')).toContain('an hour')
    expect(plain('Dual rated')).toContain('“Dual”')
  })

  it('draws the page with one entry per word', () => {
    render(<MemoryRouter><GlossaryPage /></MemoryRouter>)
    expect(screen.getAllByRole('term')).toHaveLength(17)
  })

  it('links a word to its meaning', () => {
    render(<MemoryRouter><GlossaryLink id="swiss">Swiss</GlossaryLink></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'Swiss' }).getAttribute('href')).toBe('/glossary#swiss')
  })
})
