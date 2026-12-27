// @vitest-environment jsdom
//
// The USCF ID search box, src/areas/membership/components/UscfSearchInput.tsx,
// as the sign-up and profile pages draw it. This file holds:
//
// - its words name the organization "US Chess" in every state it can be in:
//   the name search and the ID box, a list of matches, one player chosen, no
//   match, and US Chess not answering (text, placeholders, labels and names).
//   The member number keeps its common name, "USCF ID" (decision 111), and
//   that is the only place the initials appear;
// - each box is named by a label of its own, and the ID box's placeholder is
//   an example, not its name;
// - "By ID" and "By name" are toggle buttons with aria-pressed, and the
//   chosen one carries an underline and a check as well as its colour.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import UscfSearchInput, { type UscfPlayerResult } from '@/areas/membership/components/UscfSearchInput'

const PLAYER_ONE: UscfPlayerResult = {
  uscfId: '12345678', fullName: 'Player One', firstName: 'Player', lastName: 'One', rating: 1500, ratingType: 'Regular',
  isProvisional: false, expirationDate: '2027-06-30', state: 'LA', status: 'Active',
}
const PLAYER_TWO: UscfPlayerResult = { ...PLAYER_ONE, uscfId: '23456789', fullName: 'Player Two', firstName: 'Player', lastName: 'Two', rating: null }

let answer: unknown = {}
const fetchMock = vi.fn(async () => new Response(JSON.stringify(answer), { status: 200 }))

beforeEach(() => {
  answer = {}
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** Every word a person or a screen reader meets: the text, and the placeholders, labels and titles. */
function seen(): string {
  const attributes = [...document.body.querySelectorAll('*')].flatMap((el) =>
    ['placeholder', 'aria-label', 'title', 'alt'].map((name) => el.getAttribute(name) ?? ''),
  )
  return [document.body.textContent ?? '', ...attributes].join('\n')
}

/** What is seen with each "USCF ID" taken out: the initials may name the member number and nothing else. */
function seenBesidesTheId(): string {
  return seen().replaceAll('US Chess ID', '')
}

function draw(initialUscfId?: string) {
  return render(<UscfSearchInput onSelect={() => {}} initialUscfId={initialUscfId} />)
}

async function searchByName(last: string) {
  fireEvent.change(screen.getByRole('textbox', { name: 'Last name' }), { target: { value: last } })
  fireEvent.click(screen.getByRole('button', { name: 'Search US Chess' }))
}

describe('the words say US Chess', () => {
  it('in the name search, the matches and one chosen', async () => {
    draw()
    expect(seenBesidesTheId()).not.toMatch(/USCF/i)
    expect(seen()).toMatch(/US Chess ID/)
    answer = { players: [PLAYER_ONE, PLAYER_TWO] }
    await searchByName('One')
    expect(await screen.findByText('2 matches. Select yours:')).toBeTruthy()
    expect(seenBesidesTheId()).not.toMatch(/USCF/i)
    fireEvent.click(screen.getByRole('button', { name: /Player One/ }))
    expect(await screen.findByRole('button', { name: 'Change' })).toBeTruthy()
    expect(seenBesidesTheId()).not.toMatch(/USCF/i)
  })

  it('when nothing matches', async () => {
    draw()
    answer = { players: [] }
    await searchByName('Nobody')
    expect(await screen.findByText(/No matching US Chess records found/)).toBeTruthy()
    expect(seenBesidesTheId()).not.toMatch(/USCF/i)
  })

  it('when US Chess does not answer', async () => {
    draw()
    answer = { upstreamUnavailable: true }
    await searchByName('One')
    expect(await screen.findByText('The US Chess lookup service is currently unavailable.')).toBeTruthy()
    expect(screen.getByText(/continue without a US Chess ID/)).toBeTruthy()
    expect(seenBesidesTheId()).not.toMatch(/USCF/i)
  })

  it('in the ID box, and once an ID is found', async () => {
    draw('12345678')
    expect(seenBesidesTheId()).not.toMatch(/USCF/i)
    answer = { player: PLAYER_ONE }
    expect(await screen.findByRole('button', { name: 'Change' }, { timeout: 3000 })).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledWith('/api/uscf/lookup?id=12345678')
    expect(seenBesidesTheId()).not.toMatch(/USCF/i)
  })
})

describe('each box is named', () => {
  it('the name boxes by their labels, with no placeholder standing for a name', () => {
    draw()
    const last = screen.getByRole('textbox', { name: 'Last name' })
    const first = screen.getByRole('textbox', { name: 'First name (optional)' })
    expect(last.getAttribute('placeholder')).toBeNull()
    expect(first.getAttribute('placeholder')).toBeNull()
  })

  it('the ID box by the words above it, with an example ID as its placeholder', () => {
    draw('')
    fireEvent.click(screen.getByRole('button', { name: 'By ID' }))
    const box = screen.getByRole('textbox', { name: 'US Chess ID (optional)' })
    expect(box.getAttribute('placeholder')).toBe('12345678')
  })
})

describe('"By ID" and "By name" show the chosen one by more than colour', () => {
  it('are pressed or not, and the pressed one is underlined and checked', () => {
    draw()
    const group = screen.getByRole('group', { name: 'Find a US Chess ID' })
    const byName = within(group).getByRole('button', { name: 'By name', pressed: true })
    const byId = within(group).getByRole('button', { name: 'By ID', pressed: false })
    expect(byName.className).toMatch(/\bunderline\b/)
    expect(byName.querySelector('svg')).not.toBeNull()
    expect(byId.className).not.toMatch(/\bunderline\b/)
    expect(byId.querySelector('svg')).toBeNull()
    fireEvent.click(byId)
    expect(byId.getAttribute('aria-pressed')).toBe('true')
    expect(byName.getAttribute('aria-pressed')).toBe('false')
    expect(byId.className).toMatch(/\bunderline\b/)
    expect(byId.querySelector('svg')).not.toBeNull()
  })

  it('are at least 44 pixels each way, as their classes give them', () => {
    draw()
    for (const name of ['By ID', 'By name']) {
      const button = screen.getByRole('button', { name })
      expect(button.className).toMatch(/\bmin-h-11\b/)
      expect(button.className).toMatch(/\bmin-w-11\b/)
    }
  })
})

describe('the name search starts from the name the form already holds', () => {
  it('fills both boxes, follows the form, and keeps what was typed into them', () => {
    const view = render(<UscfSearchInput onSelect={() => {}} />)
    const box = (name: RegExp | string) => screen.getByRole('textbox', { name }) as HTMLInputElement
    view.rerender(<UscfSearchInput onSelect={() => {}} suggestedFirstName="Robin" suggestedLastName="Fixture" />)
    expect([box('Last name').value, box(/First name/).value]).toEqual(['Fixture', 'Robin'])
    fireEvent.change(box('Last name'), { target: { value: 'Other' } })
    view.rerender(<UscfSearchInput onSelect={() => {}} suggestedFirstName="Sam" suggestedLastName="Sample" />)
    expect([box('Last name').value, box(/First name/).value]).toEqual(['Other', 'Sam'])
  })
})
