// @vitest-environment jsdom
//
// The page's question before a newsletter goes to the list (SendQuestion.tsx, the build note's 5.6), drawn alone: its
// name and words by the count, the focus on "Not now" as it opens, Escape as "Not now", a press outside doing nothing,
// the site's root inert while it is open, the focus back where it came from, and "Sending..." while the send is posted.

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SendQuestion } from '@/areas/admin/newsletter/SendQuestion'

let root: HTMLElement
let opener: HTMLButtonElement

beforeEach(() => {
  root = document.createElement('div')
  root.id = 'root'
  opener = document.createElement('button')
  opener.textContent = 'Send to 155 people'
  root.appendChild(opener)
  document.body.appendChild(root)
})
afterEach(() => {
  cleanup()
  root.remove()
})

function ask(props: Partial<Parameters<typeof SendQuestion>[0]> = {}) {
  const onAnswer = vi.fn()
  const drawn = render(
    <SendQuestion asking={{ willGet: 155, subject: 'Sample subject' }} posting={false} onAnswer={onAnswer} returnTo={() => opener} {...props} />,
    { container: document.body.appendChild(document.createElement('div')) },
  )
  return { onAnswer, ...drawn }
}

describe('the question before a newsletter is sent', () => {
  it('is an alert dialog named by the count, with the subject and that it cannot be taken back', () => {
    ask()
    const question = screen.getByRole('alertdialog', { name: 'Send to 155 people?' })
    expect(question.getAttribute('aria-modal')).toBe('true')
    expect(question.textContent).toContain('“Sample subject” goes to the LCA newsletter list.')
    expect(question.textContent).toContain('A sent newsletter cannot be taken back.')
    const words = screen.getByText(/goes to the LCA newsletter list/)
    expect(words.className).toContain('[overflow-wrap:anywhere]')
    for (const button of [screen.getByRole('button', { name: 'Not now' }), screen.getByRole('button', { name: 'Send' })]) {
      expect(button.className).toContain('min-h-11')
      // 48 pixels on a phone, 44 from 768 pixels up.
      expect(button.className.split(' ')).toEqual(expect.arrayContaining(['min-h-12', 'md:min-h-11']))
    }
  })

  it('says "person" for one', () => {
    ask({ asking: { willGet: 1, subject: 'Sample subject' } })
    expect(screen.getByRole('alertdialog', { name: 'Send to 1 person?' })).not.toBeNull()
  })

  it('takes the focus to "Not now", keeps the root inert while open, and Escape is "Not now"', () => {
    const { onAnswer } = ask()
    expect(document.activeElement?.textContent).toBe('Not now')
    expect(root.hasAttribute('inert')).toBe(true)
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Escape' })
    expect(onAnswer).toHaveBeenCalledWith(false)
  })

  it('answers Send with true, and a press outside does nothing', () => {
    const { onAnswer } = ask()
    fireEvent.pointerDown(document.querySelector('[data-slot="send-scrim"]') as HTMLElement)
    expect(onAnswer).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(onAnswer).toHaveBeenCalledWith(true)
  })

  it('while posting reads "Sending...", both answers not available and Escape doing nothing', () => {
    const { onAnswer } = ask({ posting: true })
    const send = screen.getByRole('button', { name: 'Sending...' })
    expect(send.getAttribute('aria-disabled')).toBe('true')
    const notNow = screen.getByRole('button', { name: 'Not now' })
    expect(notNow.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(send)
    fireEvent.click(notNow)
    fireEvent.keyDown(notNow, { key: 'Escape' })
    expect(onAnswer).not.toHaveBeenCalled()
  })

  it('draws neither widening control unless asked to', () => {
    ask()
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.queryByLabelText('Extra addresses')).toBeNull()
  })

  describe('widened (decision 85)', () => {
    function widened(props: Partial<NonNullable<Parameters<typeof SendQuestion>[0]['widen']>> = {}) {
      const onChange = vi.fn()
      const drawn = ask({ widen: { reading: false, extras: true, onChange, ...props } })
      return { onChange, ...drawn }
    }

    it('for someone who may not add addresses, draws the tick box alone', () => {
      widened({ extras: false })
      expect(screen.getByRole('checkbox', { name: 'Also send to past members' })).toBeTruthy()
      expect(screen.queryByLabelText('Extra addresses')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Add' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Send' }).getAttribute('aria-disabled')).toBeNull()
    })

    it('has a labelled tick box, off, that reports the choice on each change', () => {
      const { onChange } = widened()
      const box = screen.getByRole('checkbox', { name: 'Also send to past members' }) as HTMLInputElement
      expect(box.checked).toBe(false)
      // Decision 86: past members are every account whose membership is not active now, said in a hint tied to the box.
      const hint = document.getElementById(box.getAttribute('aria-describedby') ?? '')
      expect(hint?.textContent).toBe('Everyone with an account here whose membership is not active now.')
      fireEvent.click(box)
      expect(onChange).toHaveBeenLastCalledWith({ alsoEnded: true, extraEmails: [] })
    })

    it('takes pasted addresses split by commas, spaces or new lines, once each, lower-cased, each removable', () => {
      const { onChange } = widened()
      const field = screen.getByLabelText('Extra addresses')
      fireEvent.change(field, { target: { value: 'Sam@Example.com, lee@example.com\nsam@example.com  pat@example.com' } })
      fireEvent.click(screen.getByRole('button', { name: 'Add' }))
      expect(onChange).toHaveBeenLastCalledWith({ alsoEnded: false, extraEmails: ['sam@example.com', 'lee@example.com', 'pat@example.com'] })
      fireEvent.click(screen.getByRole('button', { name: 'Remove lee@example.com' }))
      expect(onChange).toHaveBeenLastCalledWith({ alsoEnded: false, extraEmails: ['sam@example.com', 'pat@example.com'] })
    })

    it('refuses a text with no address at all with Group email\'s words, beside the box and said aloud, adding nothing', () => {
      const { onChange } = widened()
      const field = screen.getByLabelText('Extra addresses')
      fireEvent.change(field, { target: { value: 'not-an-address' } })
      fireEvent.click(screen.getByRole('button', { name: 'Add' }))
      expect(onChange).not.toHaveBeenCalled()
      const error = screen.getByRole('alert')
      expect(error.textContent).toBe('Not a valid email address: not-an-address')
      expect(field.getAttribute('aria-describedby')).toContain(error.id)
    })

    it('adds the addresses of a pasted column and leaves out a heading and a cell that is no address, saying so', () => {
      const { onChange } = widened()
      const field = screen.getByLabelText('Extra addresses') as HTMLTextAreaElement
      fireEvent.change(field, { target: { value: 'Email address\r\nsam@example.com\r\n\r\nSee the sheet\r\nlee@example.com\r\n' } })
      fireEvent.click(screen.getByRole('button', { name: 'Add' }))
      expect(onChange).toHaveBeenLastCalledWith({ alsoEnded: false, extraEmails: ['sam@example.com', 'lee@example.com'] })
      expect(screen.getByRole('alert').textContent).toBe('Added the addresses. Left out what is not an email address: email, address, see and 2 more')
      expect(field.value).toBe('')
    })

    it('adds a pasted column at once, says how many, leaves the box empty, and lists them in a box that scrolls', () => {
      const { onChange } = widened()
      const field = screen.getByLabelText('Extra addresses') as HTMLTextAreaElement
      fireEvent.paste(field, { clipboardData: { getData: () => 'Email address\nsam@example.com\nlee@example.com\n' } })
      expect(onChange).toHaveBeenLastCalledWith({ alsoEnded: false, extraEmails: ['sam@example.com', 'lee@example.com'] })
      expect(field.value).toBe('')
      expect(screen.getByRole('status').textContent).toBe('Added 2 addresses.')
      const region = screen.getByRole('region', { name: 'Extra addresses added, scrolls' })
      expect(region.className).toContain('overflow-y-auto')
      expect(region.getAttribute('tabindex')).toBe('0')
    })

    it('takes "Name <address>" as a mail program copies it: the address without its brackets, the names not counted as mistakes', () => {
      const { onChange } = widened()
      const field = screen.getByLabelText('Extra addresses') as HTMLTextAreaElement
      fireEvent.paste(field, { clipboardData: { getData: () => 'Sam Sample <Sam@example.com>; "Lee Sample" <lee@example.com>,' } })
      expect(onChange).toHaveBeenLastCalledWith({ alsoEnded: false, extraEmails: ['sam@example.com', 'lee@example.com'] })
      expect(screen.getByRole('status').textContent).toBe('Added 2 addresses.')
      expect(screen.queryByRole('alert')).toBeNull()
      expect(screen.getByRole('button', { name: 'Remove sam@example.com' })).toBeTruthy()
    })

    it('says so when every address given is added already, in place of "Added 0 addresses"', () => {
      widened()
      const field = screen.getByLabelText('Extra addresses') as HTMLTextAreaElement
      fireEvent.change(field, { target: { value: 'sam@example.com' } })
      fireEvent.click(screen.getByRole('button', { name: 'Add' }))
      fireEvent.change(field, { target: { value: 'SAM@example.com' } })
      fireEvent.click(screen.getByRole('button', { name: 'Add' }))
      expect(screen.getByRole('status').textContent).toBe('Those addresses are already added.')
    })

    it('leaves out an address at the site\'s own domain and says why, since list email never goes there', () => {
      const { onChange } = widened()
      const field = screen.getByLabelText('Extra addresses') as HTMLTextAreaElement
      fireEvent.change(field, { target: { value: 'president@louisianachess.org sam@example.com' } })
      fireEvent.click(screen.getByRole('button', { name: 'Add' }))
      expect(onChange).toHaveBeenLastCalledWith({ alsoEnded: false, extraEmails: ['sam@example.com'] })
      expect(screen.getByRole('alert').textContent).toBe('Left out, because list email cannot go to an @louisianachess.org address: president@louisianachess.org')
      fireEvent.change(field, { target: { value: 'info@louisianachess.org' } })
      fireEvent.click(screen.getByRole('button', { name: 'Add' }))
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(screen.getByRole('alert').textContent).toBe('Left out, because list email cannot go to an @louisianachess.org address: info@louisianachess.org')
    })

    it('keeps a refused paste in the box so it can be mended', () => {
      const { onChange } = widened()
      const field = screen.getByLabelText('Extra addresses') as HTMLTextAreaElement
      fireEvent.paste(field, { clipboardData: { getData: () => 'no address here' } })
      expect(onChange).not.toHaveBeenCalled()
      expect(screen.getByRole('alert').textContent).toBe('Not a valid email address: no, address, here')
    })

    it('takes 1,000 and refuses 1,001, the number written with a comma', () => {
      const { onChange } = widened()
      expect(screen.getByText(/then press Add\. At most 1,000\./)).not.toBeNull()
      const thousand = Array.from({ length: 1000 }, (_, i) => `person${i}@example.com`)
      const field = screen.getByLabelText('Extra addresses')
      fireEvent.change(field, { target: { value: thousand.join('\n') } })
      fireEvent.click(screen.getByRole('button', { name: 'Add' }))
      expect(onChange).toHaveBeenLastCalledWith({ alsoEnded: false, extraEmails: thousand })
      expect(screen.queryByRole('alert')).toBeNull()
      onChange.mockClear()
      fireEvent.change(field, { target: { value: 'person1000@example.com' } })
      fireEvent.click(screen.getByRole('button', { name: 'Add' }))
      expect(onChange).not.toHaveBeenCalled()
      expect(screen.getByRole('alert').textContent).toBe('At most 1,000 typed-in addresses per email')
    })

    it('holds Send while the count is read again, and says so', () => {
      const { onAnswer } = widened({ reading: true })
      const send = screen.getByRole('button', { name: 'Counting...' })
      expect(send.getAttribute('aria-disabled')).toBe('true')
      fireEvent.click(send)
      expect(onAnswer).not.toHaveBeenCalled()
    })

    it('shows the count error the page passes, beside the choice', () => {
      widened({ error: 'The count could not be read. Try again in a moment.' })
      expect(screen.getByRole('alert').textContent).toBe('The count could not be read. Try again in a moment.')
      expect(screen.getByRole('button', { name: 'Send' }).getAttribute('aria-disabled')).toBe('true')
    })

    it('offers Count again beside a count error, which reads the count for the same choice', () => {
      const { onChange } = widened({ error: 'The count could not be read.' })
      fireEvent.click(screen.getByRole('button', { name: 'Count again' }))
      expect(onChange).toHaveBeenLastCalledWith({ alsoEnded: false, extraEmails: [] })
    })

    it('holds Send while addresses are typed but not added, and says to press Add', () => {
      const { onAnswer } = widened()
      fireEvent.change(screen.getByLabelText('Extra addresses'), { target: { value: 'sam@example.com' } })
      const send = screen.getByRole('button', { name: 'Send' })
      expect(send.getAttribute('aria-disabled')).toBe('true')
      fireEvent.click(send)
      expect(onAnswer).not.toHaveBeenCalled()
      expect(screen.getByRole('alert').textContent).toBe('Press Add to add the addresses typed, or clear the box.')
      fireEvent.change(screen.getByLabelText('Extra addresses'), { target: { value: '' } })
      expect(screen.queryByRole('alert')).toBeNull()
      fireEvent.click(send)
      expect(onAnswer).toHaveBeenCalledWith(true)
    })

    it('moves the focus to the next address as one is removed, then the previous, then the box', () => {
      widened()
      const field = screen.getByLabelText('Extra addresses')
      fireEvent.change(field, { target: { value: 'sam@example.com lee@example.com pat@example.com' } })
      fireEvent.click(screen.getByRole('button', { name: 'Add' }))
      fireEvent.click(screen.getByRole('button', { name: 'Remove lee@example.com' }))
      expect(document.activeElement?.getAttribute('aria-label')).toBe('Remove pat@example.com')
      fireEvent.click(screen.getByRole('button', { name: 'Remove pat@example.com' }))
      expect(document.activeElement?.getAttribute('aria-label')).toBe('Remove sam@example.com')
      fireEvent.click(screen.getByRole('button', { name: 'Remove sam@example.com' }))
      expect(document.activeElement).toBe(field)
    })

    it('says the new number aloud, politely, as the count is read', () => {
      const { rerender } = widened({ reading: true })
      const live = document.querySelector('[data-slot="send-question"] [aria-live="polite"]') as HTMLElement
      expect(live.textContent).toBe('Counting...')
      rerender(
        <SendQuestion asking={{ willGet: 212, subject: 'Sample subject' }} posting={false} onAnswer={vi.fn()} returnTo={() => opener} widen={{ reading: false, extras: true, onChange: vi.fn() }} />,
      )
      expect(live.textContent).toBe('Send to 212 people')
    })

    it('asked again after Not now, starts with the tick box off, no address added and the box empty', () => {
      const { rerender } = widened()
      fireEvent.click(screen.getByRole('checkbox'))
      fireEvent.change(screen.getByLabelText('Extra addresses'), { target: { value: 'sam@example.com' } })
      fireEvent.click(screen.getByRole('button', { name: 'Add' }))
      fireEvent.change(screen.getByLabelText('Extra addresses'), { target: { value: 'lee@example.com' } })
      const props = { posting: false, onAnswer: vi.fn(), returnTo: () => opener, widen: { reading: false, extras: true, onChange: vi.fn() } }
      rerender(<SendQuestion asking={null} {...props} />)
      rerender(<SendQuestion asking={{ willGet: 155, subject: 'Sample subject' }} {...props} />)
      expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false)
      expect(screen.queryByRole('button', { name: 'Remove sam@example.com' })).toBeNull()
      expect((screen.getByLabelText('Extra addresses') as HTMLTextAreaElement).value).toBe('')
      expect(screen.getByRole('alertdialog', { name: 'Send to 155 people?' }).textContent).toContain('goes to the LCA newsletter list. A sent')
    })

    it('names what a widened send adds in short sentences, and asks to press Add in the hint', () => {
      widened()
      expect(screen.getByText(/then press Add\. At most 1,000\./)).not.toBeNull()
      fireEvent.click(screen.getByRole('checkbox'))
      expect(screen.getByRole('alertdialog').textContent).toContain(
        '“Sample subject” goes to the LCA newsletter list and also to past members. Each person gets it once. Anyone who chose out or cannot get mail is left out. A sent newsletter cannot be taken back.',
      )
    })
  })

  it('gives the focus back to the opener and lets the root go as it closes', async () => {
    const { rerender, onAnswer } = ask()
    act(() => {
      rerender(<SendQuestion asking={null} posting={false} onAnswer={onAnswer} returnTo={() => opener} />)
    })
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(root.hasAttribute('inert')).toBe(false)
    // The dialog gives the focus back a moment after it closes, as the chooser's question does.
    await waitFor(() => expect(document.activeElement).toBe(opener))
  })
})
