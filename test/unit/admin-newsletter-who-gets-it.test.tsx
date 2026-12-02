// @vitest-environment jsdom
//
// Who gets the newsletter, chosen apart from the Send (decision 86): the count card's "Add people" and the line under
// its total (CountCard.tsx), and the "Who gets it" window (WhoGetsIt.tsx), drawn alone. The window holds the list's
// line, the tick box for past members, the extra addresses for someone who may add them, the number as read and one
// "Done"; it never sends.

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CountCard } from '@/areas/admin/newsletter/CountCard'
import { addedLine } from '@/areas/admin/newsletter/countLine'
import { SheetSendRow, type FocusCarry } from '@/areas/admin/newsletter/FootBar'
import { WhoGetsIt } from '@/areas/admin/newsletter/WhoGetsIt'

let root: HTMLElement
let opener: HTMLButtonElement

beforeEach(() => {
  root = document.createElement('div')
  root.id = 'root'
  opener = document.createElement('button')
  opener.textContent = 'Add people'
  root.appendChild(opener)
  document.body.appendChild(root)
})
afterEach(() => {
  cleanup()
  root.remove()
})

describe('the count card with people to add', () => {
  it('draws no "Add people" when it is not given a way to add', () => {
    const { container } = render(<CountCard count={149} />)
    expect(within(container).queryByRole('button', { name: 'Add people' })).toBeNull()
  })

  it('draws an outlined "Add people" of 44 pixels and more, with its plus hidden, that opens the window', () => {
    const onAdd = vi.fn()
    const { container } = render(<CountCard count={149} add={{ onAdd, line: null }} />)
    const button = within(container).getByRole('button', { name: 'Add people' })
    expect(button.className.split(' ')).toEqual(expect.arrayContaining(['min-h-12', 'md:min-h-11', 'border', 'border-muted-foreground', 'bg-background']))
    expect(button.className).not.toContain('bg-brand-gold')
    expect(button.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    fireEvent.click(button)
    expect(onAdd).toHaveBeenCalledTimes(1)
  })

  it('reads the chosen total and, under it, what was added', () => {
    render(<CountCard count={212} add={{ onAdd: vi.fn(), line: '149 on the list, plus past members and 2 extra addresses' }} />)
    const card = document.querySelector('[data-slot="count-card"]')!
    // Since decision 87 the total is drawn as the number alone, its whole sentence kept for a screen reader.
    expect(card.querySelector('[data-slot="count-number"]')?.textContent).toBe('212')
    expect(heard(screen.getByRole('status'))).toBe('212 people will get it')
    expect(card.textContent).toContain('149 on the list, plus past members and 2 extra addresses')
  })

  it('draws no line of what was added, and no room for one, when nothing was', () => {
    render(<CountCard count={149} add={{ onAdd: vi.fn(), line: null }} />)
    const card = document.querySelector<HTMLElement>('[data-slot="count-card"]')!
    expect(card.querySelector('[data-slot="count-added"]')).toBeNull()
    expect(card.children).toHaveLength(1)
    expect(card.textContent).not.toContain('on the list, plus')
  })

  it('says what was added in a short line, or nothing when nothing was', () => {
    expect(addedLine(149, { alsoEnded: false, extraEmails: [] })).toBeNull()
    expect(addedLine(149, { alsoEnded: true, extraEmails: [] })).toBe('149 on the list, plus past members')
    expect(addedLine(149, { alsoEnded: false, extraEmails: ['sam@example.com'] })).toBe('149 on the list, plus 1 extra address')
    expect(addedLine(1250, { alsoEnded: true, extraEmails: ['sam@example.com', 'lee@example.com'] })).toBe('1,250 on the list, plus past members and 2 extra addresses')
  })
})

/** What is drawn for the eye: the text with the visually hidden parts left out. */
function seen(element: Element): string {
  const copy = element.cloneNode(true) as Element
  for (const hidden of copy.querySelectorAll('.sr-only')) hidden.remove()
  return copy.textContent ?? ''
}

/** What a screen reader is given: the text with the parts hidden from it left out. */
function heard(element: Element): string {
  const copy = element.cloneNode(true) as Element
  for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove()
  return copy.textContent ?? ''
}

const NO_CARRY: FocusCarry = { hold: () => () => {}, find: () => null }

// Decision 87: with "Add people" drawn and a number to show, the card's first row is the people sign and the number on
// the left and "Add people" on the right, on one line; the whole sentence stays what a screen reader hears.
describe('the count card on one row', () => {
  it('shows the number alone, in bold, beside "Add people" on a row that does not wrap', () => {
    const { container } = render(<CountCard count={149} add={{ onAdd: vi.fn(), line: null }} />)
    expect(within(container).getAllByRole('button', { name: 'Add people' })).toHaveLength(1)
    const row = container.querySelector<HTMLElement>('[data-slot="count-row"]')!
    expect(seen(row)).toBe('149Add people')
    expect(row.className.split(' ')).toEqual(expect.arrayContaining(['flex', 'items-center', 'justify-between']))
    expect(row.className).not.toContain('flex-wrap')
    expect(row.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    const number = row.querySelector<HTMLElement>('[data-slot="count-number"]')!
    expect(number.textContent).toBe('149')
    expect(number.className.split(' ')).toEqual(expect.arrayContaining(['font-bold', 'min-w-0', 'truncate']))
    // The number gives way before the button does.
    expect(within(row).getByRole('button', { name: 'Add people' }).className.split(' ')).toEqual(expect.arrayContaining(['flex-none', 'whitespace-nowrap']))
  })

  it('keeps the whole sentence for a screen reader and on hover, the number hidden from it', () => {
    render(<CountCard count={149} add={{ onAdd: vi.fn(), line: null }} />)
    const status = screen.getByRole('status')
    expect(heard(status)).toBe('149 people will get it')
    expect(seen(status)).toBe('149')
    expect(status.querySelector('.sr-only')?.textContent).toBe('149 people will get it')
    const number = status.querySelector<HTMLElement>('[data-slot="count-number"]')!
    expect(number.getAttribute('aria-hidden')).toBe('true')
    expect(number.getAttribute('title')).toBe('149 people will get it')
  })

  it('says one person and a large number in the same way', () => {
    render(<CountCard count={1} add={{ onAdd: vi.fn(), line: null }} />)
    expect(screen.getByRole('status').querySelector('[data-slot="count-number"]')?.getAttribute('title')).toBe('1 person will get it')
    expect(heard(screen.getByRole('status'))).toBe('1 person will get it')
    cleanup()
    render(<CountCard count={1250} add={{ onAdd: vi.fn(), line: null }} />)
    expect(screen.getByRole('status').querySelector('[data-slot="count-number"]')?.textContent).toBe('1,250')
    expect(heard(screen.getByRole('status'))).toBe('1,250 people will get it')
  })

  it('shows the short line of what was added under the row only once something was', () => {
    render(<CountCard count={212} add={{ onAdd: vi.fn(), line: '149 on the list, plus past members and 2 extra addresses' }} />)
    const card = document.querySelector<HTMLElement>('[data-slot="count-card"]')!
    expect(seen(card.querySelector('[data-slot="count-row"]')!)).toBe('212Add people')
    expect(card.querySelector('[data-slot="count-added"]')?.textContent).toBe('149 on the list, plus past members and 2 extra addresses')
  })

  it('keeps the words in full while the number is read and when it could not be read, "Add people" beside them', () => {
    const reading = render(<CountCard count={null} add={{ onAdd: vi.fn(), line: null }} />)
    expect(screen.getByRole('status').textContent).toBe('Counting the people who will get it')
    expect(document.querySelector('[data-slot="count-number"]')).toBeNull()
    expect(within(reading.container).getByRole('button', { name: 'Add people' })).toBeTruthy()
    cleanup()
    const failed = render(<CountCard count="failed" add={{ onAdd: vi.fn(), line: null }} />)
    expect(screen.getByRole('status').textContent).toBe('The number of people who will get it could not be read.')
    expect(document.querySelector('[data-slot="count-number"]')).toBeNull()
    expect(within(failed.container).getByRole('button', { name: 'Add people' })).toBeTruthy()
  })

  it('keeps one status in every state, so a screen reader hears each new count', () => {
    const add = { onAdd: vi.fn(), line: null }
    const { rerender } = render(<CountCard count={null} add={add} />)
    const status = screen.getByRole('status')
    expect(heard(status)).toBe('Counting the people who will get it')
    rerender(<CountCard count={149} add={add} />)
    expect(screen.getByRole('status')).toBe(status)
    expect(heard(status)).toBe('149 people will get it')
    expect(seen(status)).toBe('149')
    rerender(<CountCard count={212} add={{ onAdd: add.onAdd, line: '149 on the list, plus past members' }} />)
    expect(screen.getByRole('status')).toBe(status)
    expect(heard(status)).toBe('212 people will get it')
    rerender(<CountCard count="failed" add={add} />)
    expect(screen.getByRole('status')).toBe(status)
    expect(heard(status)).toBe('The number of people who will get it could not be read.')
  })

  it('with the switch off draws the sentence as before, with no number of its own and no button', () => {
    render(<CountCard count={149} />)
    const card = document.querySelector<HTMLElement>('[data-slot="count-card"]')!
    expect(card.textContent).toBe('149 people will get it')
    expect(seen(card)).toBe('149 people will get it')
    expect(screen.getByRole('status').textContent).toBe('149 people will get it')
    expect(card.querySelector('[data-slot="count-number"]')).toBeNull()
    expect(card.querySelector('button')).toBeNull()
  })

  it("on the phone's email sheet follows the same rule", () => {
    const sheet = (count: number | null | 'failed', line: string | null = null) =>
      render(<SheetSendRow send={{ state: 'ready' }} count={count} testing={false} onTest={vi.fn()} onSend={vi.fn()} onStop={vi.fn()} carry={NO_CARRY} add={{ onAdd: vi.fn(), line }} review />)
    sheet(212)
    let part = document.querySelector<HTMLElement>('[data-slot="sheet-add"]')!
    const row = part.querySelector<HTMLElement>('[data-slot="count-row"]')!
    expect(seen(row)).toBe('212Add people')
    expect(row.className).not.toContain('flex-wrap')
    expect(heard(row)).toBe('212 people will get itAdd people')
    expect(row.querySelector('[data-slot="count-number"]')?.getAttribute('title')).toBe('212 people will get it')
    expect(part.querySelector('[data-slot="count-added"]')).toBeNull()
    cleanup()
    sheet(212, '149 on the list, plus past members')
    part = document.querySelector<HTMLElement>('[data-slot="sheet-add"]')!
    expect(part.querySelector('[data-slot="count-added"]')?.textContent).toBe('149 on the list, plus past members')
    cleanup()
    sheet(null)
    part = document.querySelector<HTMLElement>('[data-slot="sheet-add"]')!
    expect(seen(part)).toBe('Counting the people who will get itAdd people')
    expect(part.querySelector('[data-slot="count-number"]')).toBeNull()
    cleanup()
    sheet('failed')
    part = document.querySelector<HTMLElement>('[data-slot="sheet-add"]')!
    expect(seen(part)).toBe('The number of people who will get it could not be read.Add people')
  })

  it("on the phone's email sheet with the switch off draws no count line", () => {
    render(<SheetSendRow send={{ state: 'ready' }} count={149} testing={false} onTest={vi.fn()} onSend={vi.fn()} onStop={vi.fn()} carry={NO_CARRY} />)
    expect(document.querySelector('[data-slot="sheet-add"]')).toBeNull()
  })
})

describe('the "Who gets it" window', () => {
  function open(props: Partial<Parameters<typeof WhoGetsIt>[0]> = {}) {
    const onChange = vi.fn()
    const onDone = vi.fn()
    const drawn = render(
      <WhoGetsIt
        open
        choice={{ alsoEnded: false, extraEmails: [] }}
        listCount={149}
        total={149}
        reading={false}
        extras
        onChange={onChange}
        onDone={onDone}
        returnTo={() => opener}
        {...props}
      />,
      { container: document.body.appendChild(document.createElement('div')) },
    )
    return { onChange, onDone, ...drawn }
  }

  it('is a dialog titled "Who gets it" with the list\'s line, both controls, the number and one "Done", and no Send', () => {
    open()
    const window = screen.getByRole('dialog', { name: 'Who gets it' })
    expect(window.textContent).toContain('The LCA newsletter list: 149 people')
    expect(within(window).getByRole('checkbox', { name: 'Also send to past members' })).toBeTruthy()
    expect(within(window).getByLabelText('Extra addresses')).toBeTruthy()
    expect(within(window).getByText('149 people will get it')).toBeTruthy()
    const names = within(window).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)
    expect(names.filter((n) => /send/i.test(n ?? ''))).toEqual([])
    expect(within(window).getByRole('button', { name: 'Done' })).toBeTruthy()
  })

  it('for someone who may not add addresses, holds the tick box alone', () => {
    open({ extras: false })
    expect(screen.getByRole('checkbox', { name: 'Also send to past members' })).toBeTruthy()
    expect(screen.queryByLabelText('Extra addresses')).toBeNull()
  })

  it('reports each change of the choice, and draws the choice it is given', () => {
    const { onChange } = open({ choice: { alsoEnded: true, extraEmails: ['sam@example.com'] } })
    const box = screen.getByRole('checkbox', { name: 'Also send to past members' }) as HTMLInputElement
    expect(box.checked).toBe(true)
    expect(screen.getByRole('button', { name: 'Remove sam@example.com' })).toBeTruthy()
    fireEvent.click(box)
    expect(onChange).toHaveBeenLastCalledWith({ alsoEnded: false, extraEmails: ['sam@example.com'] })
  })

  it('says the number once, politely, and Done waits while it is read', () => {
    const { onDone } = open({ reading: true, total: null })
    const done = screen.getByRole('button', { name: 'Counting...' })
    expect(done.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(done)
    expect(onDone).not.toHaveBeenCalled()
    const live = document.querySelectorAll('[aria-live="polite"]')
    expect(live).toHaveLength(1)
    expect(live[0].textContent).toBe('Counting...')
  })

  it('shows why the number could not be read, in words, and Done waits', () => {
    const { onDone } = open({ error: 'The number of people could not be read. Nothing was sent.', total: null })
    expect(screen.getByRole('alert').textContent).toBe('The number of people could not be read. Nothing was sent.')
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(onDone).not.toHaveBeenCalled()
  })

  it('Done and Escape each close it keeping the choice', () => {
    const { onDone, onChange } = open({ choice: { alsoEnded: true, extraEmails: [] }, total: 221 })
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(onDone).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onDone).toHaveBeenCalledTimes(2)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('asks for Add before Done when addresses are typed but not added', () => {
    const { onDone } = open()
    fireEvent.change(screen.getByLabelText('Extra addresses'), { target: { value: 'sam@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(onDone).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toBe('Press Add to add the addresses typed, or clear the box.')
  })

  it('keeps itself open on Escape or a press outside while addresses are typed but not added, and says why', () => {
    const { onDone } = open()
    fireEvent.change(screen.getByLabelText('Extra addresses'), { target: { value: 'sam@example.com' } })
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    fireEvent.pointerDown(document.querySelector('[data-slot="who-scrim"]') as HTMLElement)
    expect(onDone).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'Who gets it' })).toBeTruthy()
    expect((screen.getByLabelText('Extra addresses') as HTMLTextAreaElement).value).toBe('sam@example.com')
    expect(screen.getByRole('alert').textContent).toBe('Press Add to add the addresses typed, or clear the box.')
  })

  it('takes the focus in as it opens and gives it back to "Add people" as it closes', async () => {
    const { rerender } = open()
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true)
    expect(root.hasAttribute('inert')).toBe(true)
    act(() => {
      rerender(
        <WhoGetsIt open={false} choice={{ alsoEnded: false, extraEmails: [] }} listCount={149} total={149} reading={false} extras onChange={vi.fn()} onDone={vi.fn()} returnTo={() => opener} />,
      )
    })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(root.hasAttribute('inert')).toBe(false)
    // The dialog gives the focus back a moment after it closes, as Send's question does.
    await waitFor(() => expect(document.activeElement).toBe(opener))
  })
})
