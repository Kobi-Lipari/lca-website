// @vitest-environment jsdom
//
// The plain-language pass: time controls spelled out, the glossary's words and its switch, and a rating system in words.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { spellTimeControl } from '@domain/format'
import { ratingWords } from '@/areas/events/ratingWords'

const flags = vi.hoisted(() => ({ glossary: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, get glossary() { return flags.glossary } } }
})

const { GlossaryLink, GLOSSARY_ENTRIES } = await import('@/areas/glossary')
const { GlossaryPage } = await import('@/pages/GlossaryPage')

afterEach(() => { cleanup(); flags.glossary = false })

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
  it('defines the thirteen words, each once, with an address of its own', () => {
    expect(GLOSSARY_ENTRIES.map((e) => e.term)).toEqual(['Rated', 'Unrated', 'Sanctioned', 'Dual rated', 'Time control', 'Section', 'Bye', 'Partner event', 'LCA hosted', 'External', 'Round', 'Swiss', 'Quad'])
    expect(new Set(GLOSSARY_ENTRIES.map((e) => e.id)).size).toBe(13)
  })

  it('draws the page with one entry per word', () => {
    render(<MemoryRouter><GlossaryPage /></MemoryRouter>)
    expect(screen.getAllByRole('term')).toHaveLength(13)
  })

  it('leaves a word as plain text with the switch off, and links it to its meaning with it on', () => {
    render(<MemoryRouter><GlossaryLink id="swiss">Swiss</GlossaryLink></MemoryRouter>)
    expect(screen.queryByRole('link')).toBeNull()
    cleanup()
    flags.glossary = true
    render(<MemoryRouter><GlossaryLink id="swiss">Swiss</GlossaryLink></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'Swiss' }).getAttribute('href')).toBe('/glossary#swiss')
  })
})
