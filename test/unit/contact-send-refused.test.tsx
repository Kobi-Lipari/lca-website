// @vitest-environment jsdom
//
// The Contact page (src/pages/ContactPage.tsx) when the server refuses a message, and when a field is longer than the
// server takes. A refusal the server makes in words for the sender (too many messages, the spam check, forms paused, a
// field it will not take) is shown in those words, not as a lost connection; a fault with no words for the sender, and
// a request that got no answer, still read "That message didn't send". A field of spaces alone, or longer than the
// limit both sides share (domain/format/messageLimits.ts), is said under the field and nothing is sent. Every name and
// address is made up.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MESSAGE_LIMITS } from '@domain/format/messageLimits'
import { MESSAGE_FIELDS_WORDS, messageFields } from '../../functions/utils/formLimits'

const submitContact = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/api')>()
  return { ...real, getBoardSeats: async () => [], submitContact }
})

const { ContactPage } = await import('@/pages/ContactPage')
const { ApiError } = await import('@/lib/http')
afterEach(() => { cleanup(); submitContact.mockReset() })

const SEND_FAILED = 'That message didn\u2019t send. Check your connection and try again.'

function fill(values: Partial<Record<'Name' | 'Email' | 'Subject' | 'Message', string>> = {}) {
  render(<MemoryRouter><ContactPage /></MemoryRouter>)
  const all = { Name: 'Pat', Email: 'pat@example.com', Subject: 'Hi', Message: 'Hello', ...values }
  for (const [label, value] of Object.entries(all)) fireEvent.change(screen.getByLabelText(label), { target: { value } })
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }))
}

describe('Contact, a message the server refuses', () => {
  it.each([
    [429, 'Too many messages from here. Try again in an hour.'],
    [429, 'Too many messages have been sent from this email address today. Try again tomorrow.'],
    [400, 'We could not confirm this message came from a person. Reload the page and try again.'],
    [503, 'Messages are paused for a short while. Try again later.'],
  ])('shows the server\'s own words for a %i', async (status, words) => {
    submitContact.mockRejectedValueOnce(new ApiError(words, status))
    fill()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(words))
    expect(screen.queryByText(SEND_FAILED)).toBeNull()
  })

  it.each([
    ['a fault on the server', new ApiError('Internal error', 500)],
    ['an answer that is not the site\'s own', new ApiError('Bad gateway', 503, { fromApi: false })],
    ['a refusal with no words', new ApiError('  ', 429)],
    ['no answer at all', new TypeError('Failed to fetch')],
  ])('still says the message did not send for %s', async (_what, error) => {
    submitContact.mockRejectedValueOnce(error)
    fill()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(SEND_FAILED))
  })
})

describe('Contact, a field the server would not take', () => {
  it('says a message that is too long under its field, with how long it is, and sends nothing', () => {
    fill({ Message: 'x'.repeat(MESSAGE_LIMITS.body + 12) })
    expect(screen.getAllByText('Keep the message to 10,000 characters or fewer. It has 10,012.')).toHaveLength(2)
    expect(submitContact).not.toHaveBeenCalled()
  })

  it('says a subject and a name that are too long', () => {
    fill({ Subject: 's'.repeat(MESSAGE_LIMITS.subject + 1), Name: 'n'.repeat(MESSAGE_LIMITS.name + 1) })
    expect(screen.getAllByText('Keep the subject to 200 characters or fewer. It has 201.')).toHaveLength(2)
    expect(screen.getAllByText('Keep your name to 200 characters or fewer.')).toHaveLength(2)
    expect(submitContact).not.toHaveBeenCalled()
  })

  it('counts a field of spaces alone as empty, as the server does', () => {
    fill({ Message: '   \n ', Subject: '  ' })
    expect(screen.getAllByText('Enter your message.')).toHaveLength(2)
    expect(screen.getAllByText('Enter a subject.')).toHaveLength(2)
    expect(submitContact).not.toHaveBeenCalled()
  })

  it('sends a message exactly at the limits, which the server takes', async () => {
    submitContact.mockResolvedValueOnce({ ticketId: 't', routedTo: null })
    const values = { Name: 'n'.repeat(MESSAGE_LIMITS.name), Subject: 's'.repeat(MESSAGE_LIMITS.subject), Message: 'x'.repeat(MESSAGE_LIMITS.body) }
    fill(values)
    await waitFor(() => expect(submitContact).toHaveBeenCalledTimes(1))
    expect(messageFields({ name: values.Name, email: 'pat@example.com', subject: values.Subject, body: values.Message })).not.toBeNull()
  })

  it('the server refuses what the page refuses, in the words it always has', () => {
    expect(messageFields({ name: 'Pat', email: 'pat@example.com', subject: 'Hi', body: 'x'.repeat(MESSAGE_LIMITS.body + 1) })).toBeNull()
    expect(messageFields({ name: 'Pat', email: 'pat@example.com', subject: '  ', body: 'Hello' })).toBeNull()
    expect(MESSAGE_FIELDS_WORDS).toBe('All fields are required, and each must be a reasonable length')
  })
})
