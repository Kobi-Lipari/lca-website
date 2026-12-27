// @vitest-environment jsdom
//
// Small words and small targets on pages people read on a phone: the pairings column headings, the link to add a
// US Chess ID, the bar of the event page on a short screen, and what an event with no entries says.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EventSubNav } from '@/areas/events/components/event/EventHeader'
import { spotsWords } from '@/areas/events/registerWords'
import { BoardTable } from '@/areas/live/components/BoardTable'
import { PlaceTable } from '@/areas/live/components/PlaceTable'
import { UsChessMembershipDetail } from '@/areas/membership/components/UsChessMembership'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))

afterEach(cleanup)

describe('small text and targets', () => {
  it('draws the pairings and standings column headings in 14 pixel words', () => {
    render(<MemoryRouter><BoardTable name="Open" games={[]} started={false} people={new Set()} /><PlaceTable name="Open" rows={[]} people={new Set()} tiebreaks={false} /></MemoryRouter>)
    for (const heading of screen.getAllByRole('columnheader')) expect(heading.className).toContain('text-sm')
  })

  it('gives the link to add a US Chess ID a full height target', () => {
    render(<MemoryRouter><UsChessMembershipDetail uscfId={null} expiration={null} /></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'Add your US Chess ID' }).className).toContain('min-h-11')
  })

  it('lets the event page bar scroll away on a short screen', () => {
    render(<MemoryRouter><EventSubNav items={[{ id: 'overview', label: 'Overview' }]} /></MemoryRouter>)
    expect(screen.getByRole('navigation', { name: 'On this page' }).className).toContain('[@media(max-height:500px)]:static')
  })

  it('says an event with no entries in words, not as a bare 0', () => {
    expect(spotsWords(0, null)).toBe('No players registered yet')
    expect(spotsWords(0, 40)).toBe('0 of 40 spots filled')
  })
})
