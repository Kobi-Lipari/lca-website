// @vitest-environment jsdom
//
// One way to show form errors on Contact: a summary that links to each field, words under each field, the focus on the
// first, nothing sent while a field is wrong, and the same message sent once the fields are right.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const submitContact = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/api')>()
  return { ...real, getBoardSeats: async () => [], submitContact }
})

const { ContactPage } = await import('@/pages/ContactPage')
afterEach(() => { cleanup(); submitContact.mockReset() })

const draw = () => render(<MemoryRouter><ContactPage /></MemoryRouter>)

describe('Contact, a form that fails', () => {
  it('says each problem under its field and in a summary, moves the focus to the first, and sends nothing', () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }))
    expect(submitContact).not.toHaveBeenCalled()
    expect(document.querySelector('[data-slot="error-summary"]')!.textContent).toContain('There are 4 things to change')
    for (const words of ['Enter your name.', 'Enter your email address.', 'Enter a subject.', 'Enter your message.']) {
      expect(screen.getAllByText(words)).toHaveLength(2) // the summary's link and the words under the field
    }
    expect(document.activeElement).toBe(screen.getByLabelText('Name'))
    expect(screen.getByLabelText('Name').getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByLabelText('Name').getAttribute('aria-describedby')).toBe('name-error')
  })

  it('moves the focus to a field from its line in the summary, and clears a field\'s words as it is typed in', () => {
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }))
    fireEvent.click(screen.getAllByText('Enter a subject.')[0])
    expect(document.activeElement).toBe(screen.getByLabelText('Subject'))
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Hello' } })
    expect(screen.queryByText('Enter a subject.')).toBeNull()
  })

  it('keeps the browser\'s email rule, now in words', () => {
    draw()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'not-an-address' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }))
    expect(screen.getAllByText('Enter an email address like name@example.com.')).toHaveLength(2)
  })

  it('sends exactly what it sent before once the fields are right, and says a failed send above the button', async () => {
    submitContact.mockRejectedValueOnce(new Error('down'))
    draw()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Pat' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'pat@example.com' } })
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Hi' } })
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Hello' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('That message didn’t send.'))
    expect(submitContact).toHaveBeenCalledWith({ name: 'Pat', email: 'pat@example.com', subject: 'Hi', body: 'Hello', seatRef: '' })
  })
})
