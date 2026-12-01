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
    expect(within(card as HTMLElement).getByText('212 people will get it')).toBeTruthy()
    expect(card.textContent).toContain('149 on the list, plus past members and 2 extra addresses')
  })

  it('says what was added in a short line, or nothing when nothing was', () => {
    expect(addedLine(149, { alsoEnded: false, extraEmails: [] })).toBeNull()
    expect(addedLine(149, { alsoEnded: true, extraEmails: [] })).toBe('149 on the list, plus past members')
    expect(addedLine(149, { alsoEnded: false, extraEmails: ['sam@example.com'] })).toBe('149 on the list, plus 1 extra address')
    expect(addedLine(1250, { alsoEnded: true, extraEmails: ['sam@example.com', 'lee@example.com'] })).toBe('1,250 on the list, plus past members and 2 extra addresses')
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
