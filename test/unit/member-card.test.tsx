// @vitest-environment jsdom
//
// The digital membership card (WS13, eventDayCard): the facts it draws come
// from the member the signed-in person already holds and nothing else (no
// email, phone, rating or id of the account), the US Chess number sits under
// the label "US Chess ID", the status is a word as well as a plate, and the
// card keeps one shape whether or not every line has data.
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { MemberCard } from '@/areas/membership/components/MemberCard'
import { cardFacts } from '@/areas/membership/memberCardModel'

afterEach(cleanup)

const base = { full_name: 'Maya Fontenot', membership_status: 'active', membership_expiry: '2027-03-14', uscf_id: '30188264' }

describe('cardFacts', () => {
  it('an active member: name, "Valid through" with the weekday and year, and the US Chess ID', () => {
    expect(cardFacts(base)).toEqual({ name: 'Maya Fontenot', state: 'active', status: 'Active', through: 'Valid through Sun, Mar 14, 2027', usChessId: '30188264' })
  })

  it('an expired member says Ended with the date, never "Valid through"', () => {
    const facts = cardFacts({ ...base, membership_status: 'expired', membership_expiry: '2026-10-26' })
    expect(facts).toMatchObject({ state: 'ended', status: 'Expired', through: 'Ended Mon, Oct 26, 2026' })
  })

  it('no membership, no end date and no US Chess ID read as such', () => {
    expect(cardFacts({ ...base, membership_status: 'none', membership_expiry: null, uscf_id: null })).toEqual({
      name: 'Maya Fontenot', state: 'none', status: 'No membership', through: null, usChessId: null,
    })
    expect(cardFacts({ ...base, membership_expiry: null })?.through).toBeNull()
    expect(cardFacts({ ...base, uscf_id: '  ' })?.usChessId).toBeNull()
  })

  it('a missing name reads LCA member, and no member gives no card', () => {
    expect(cardFacts({ ...base, full_name: '' })?.name).toBe('LCA member')
    expect(cardFacts(null)).toBeNull()
    expect(cardFacts(undefined)).toBeNull()
  })

  it('carries nothing beyond the five facts, whatever else the member holds', () => {
    const rich = { ...base, email: 'maya@example.com', phone: '555-0100', id: 'member-1', uscf_expiration: '2027-01-01', rating: 1912 }
    const facts = cardFacts(rich)
    expect(Object.keys(facts ?? {}).sort()).toEqual(['name', 'state', 'status', 'through', 'usChessId'])
    expect(JSON.stringify(facts)).not.toMatch(/example\.com|555-0100|member-1|1912|2027-01-01/)
  })
})

describe('MemberCard', () => {
  it('draws the name, the status word, the end date and the US Chess ID under its label', () => {
    render(<MemberCard facts={cardFacts(base)!} />)
    const card = document.querySelector('[data-slot="member-card"]') as HTMLElement
    expect((card).textContent).toContain('Maya Fontenot')
    expect((card).textContent).toContain('Active')
    expect((card).textContent).toContain('Valid through Sun, Mar 14, 2027')
    const label = screen.getByText('US Chess ID')
    expect(label.tagName).toBe('DT')
    expect((label.nextElementSibling as HTMLElement).textContent).toBe('30188264')
    expect(card.textContent).not.toMatch(/USCF/)
  })

  it('names the association in words and draws no picture or QR until the signed token exists', () => {
    const { container } = render(<MemberCard facts={cardFacts(base)!} />)
    expect(screen.getByText('Louisiana Chess Association')).toBeTruthy()
    expect(container.querySelector('svg, canvas, img')).toBeNull()
  })

  it('keeps every line drawn when there is nothing to put in it', () => {
    render(<MemberCard facts={cardFacts({ ...base, membership_status: 'none', membership_expiry: null, uscf_id: null })!} />)
    expect(screen.getByText('No membership')).toBeTruthy()
    expect(screen.getByText('No membership on this account')).toBeTruthy()
    expect(screen.getByText('US Chess ID')).toBeTruthy()
    expect(screen.getByText('Not on this account')).toBeTruthy()
  })

  it('calls its holder an LCA member only while the membership is active', () => {
    const { rerender } = render(<MemberCard facts={cardFacts(base)!} />)
    expect(screen.getByText('LCA member')).toBeTruthy()
    for (const membership_status of ['none', 'expired']) {
      rerender(<MemberCard facts={cardFacts({ ...base, membership_status })!} />)
      expect(screen.queryByText('LCA member')).toBeNull()
      expect(screen.getByText('Not a current LCA member')).toBeTruthy()
    }
  })

  it('uses only the site\'s colour tokens, so the plate is the same navy in light and dark', () => {
    const { container } = render(<MemberCard facts={cardFacts(base)!} />)
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}|bg-white|text-white/i)
    expect(container.firstElementChild?.classList.contains('bg-brand-navy')).toBe(true)
  })
})
