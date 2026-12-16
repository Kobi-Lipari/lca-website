// @vitest-environment jsdom
//
// Admin's "Names to check" panel (src/areas/admin/components/NameCheckPanel.tsx):
// its heading and Help, the counts, each name with why it needs a check and
// its guess in two labelled boxes, Confirm and Save sending the two parts,
// a name leaving the list once saved, a refusal said on its row, and Split
// them sending its requests in turn under one run id, from where the last
// stopped, with a progress line and the end in words. The server calls are
// stood in for; every name and address here is made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NameChecksResponse } from '@domain/contracts'

const api = vi.hoisted(() => ({ adminGetNameChecks: vi.fn(), adminSplitNames: vi.fn(), adminUpdateMemberName: vi.fn() }))
vi.mock('@/lib/api', () => ({
  adminGetNameChecks: api.adminGetNameChecks,
  adminSplitNames: api.adminSplitNames,
  adminUpdateMemberName: api.adminUpdateMemberName,
}))
const { ApiError } = await import('@/lib/http')
const { NameCheckPanel } = await import('@/areas/admin/components/NameCheckPanel')

const LIST: NameChecksResponse = {
  toCheck: 2,
  notSplit: 0,
  members: [
    { id: 'm-ava', fullName: 'AVA SAMPLE', firstName: 'Ava', lastName: 'Sample', email: 'ava@example.org', walkIn: false, doubts: ['allCapitals'] },
    { id: 'm-cy', fullName: 'Cy de la Testwood', firstName: 'Cy', lastName: 'de la Testwood', email: 'cy@example.org', walkIn: true, doubts: ['manyWords', 'particle'] },
  ],
}

beforeEach(() => {
  api.adminGetNameChecks.mockReset()
  api.adminSplitNames.mockReset()
  api.adminUpdateMemberName.mockReset()
  api.adminGetNameChecks.mockResolvedValue(LIST)
})
afterEach(() => {
  cleanup()
})

const rowOf = (fullName: string) => screen.getByRole('group', { name: fullName })

describe('the panel', () => {
  it('has its own heading, which takes the focus as it opens, and Help behind a button', async () => {
    render(<NameCheckPanel onClose={() => {}} />)
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Names to check' }))
    const help = screen.getByRole('button', { name: 'Help' })
    expect(help.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(help)
    expect(help.getAttribute('aria-expanded')).toBe('true')
    expect(document.body.textContent).toContain('Middle names go with the first name.')
    await screen.findByText('2 names to check.')
  })

  it('shows each name as stored, its address, why it needs a check, and its guess in two labelled boxes', async () => {
    render(<NameCheckPanel onClose={() => {}} />)
    const ava = await waitFor(() => rowOf('AVA SAMPLE'))
    expect(within(ava).getByText('ava@example.org')).toBeTruthy()
    expect(within(ava).getByText('Why: all capital letters.')).toBeTruthy()
    expect((within(ava).getByLabelText('First name') as HTMLInputElement).value).toBe('Ava')
    expect((within(ava).getByLabelText('Last name') as HTMLInputElement).value).toBe('Sample')
    const cy = rowOf('Cy de la Testwood')
    expect(within(cy).getByText('cy@example.org · Walk-in player')).toBeTruthy()
    expect(within(cy).getByText('Why: three or more words, a word like "de" or "van".')).toBeTruthy()
    // No split step while every name is split.
    expect(screen.queryByRole('button', { name: 'Split them' })).toBeNull()
  })

  it('confirms a guess as it is, and the name leaves the list', async () => {
    const saved = vi.fn()
    api.adminUpdateMemberName.mockResolvedValue({ id: 'm-ava', full_name: 'Ava Sample' })
    render(<NameCheckPanel onClose={() => {}} onSaved={saved} />)
    const ava = await waitFor(() => rowOf('AVA SAMPLE'))
    fireEvent.click(within(ava).getByRole('button', { name: 'Confirm the name of AVA SAMPLE' }))
    await screen.findByText('Saved: Ava Sample.')
    expect(api.adminUpdateMemberName).toHaveBeenCalledWith('m-ava', { firstName: 'Ava', lastName: 'Sample' })
    expect(saved).toHaveBeenCalledWith({ id: 'm-ava', full_name: 'Ava Sample' })
    expect(screen.queryByRole('group', { name: 'AVA SAMPLE' })).toBeNull()
    expect(screen.getByText('1 name to check.')).toBeTruthy()
  })

  it('saves a fixed guess, its button saying Save once a box changes', async () => {
    api.adminUpdateMemberName.mockResolvedValue({ id: 'm-cy', full_name: 'Cy de la Testwood' })
    render(<NameCheckPanel onClose={() => {}} />)
    const cy = await waitFor(() => rowOf('Cy de la Testwood'))
    fireEvent.change(within(cy).getByLabelText('First name'), { target: { value: ' Cy ' } })
    fireEvent.change(within(cy).getByLabelText('Last name'), { target: { value: 'De La Testwood' } })
    fireEvent.click(within(cy).getByRole('button', { name: 'Save the name of Cy de la Testwood' }))
    await waitFor(() => expect(api.adminUpdateMemberName).toHaveBeenCalledWith('m-cy', { firstName: 'Cy', lastName: 'De La Testwood' }))
  })

  it('refuses two empty boxes on the row, and says a refusal from the server there too', async () => {
    api.adminUpdateMemberName.mockRejectedValue(new ApiError('Name must be 100 characters or fewer', 400))
    render(<NameCheckPanel onClose={() => {}} />)
    const ava = await waitFor(() => rowOf('AVA SAMPLE'))
    fireEvent.change(within(ava).getByLabelText('First name'), { target: { value: ' ' } })
    fireEvent.change(within(ava).getByLabelText('Last name'), { target: { value: '' } })
    fireEvent.click(within(ava).getByRole('button', { name: 'Save the name of AVA SAMPLE' }))
    expect(within(ava).getByRole('alert').textContent).toBe('Enter a first or last name.')
    expect(api.adminUpdateMemberName).not.toHaveBeenCalled()
    fireEvent.change(within(ava).getByLabelText('First name'), { target: { value: 'Ava' } })
    fireEvent.click(within(ava).getByRole('button', { name: 'Save the name of AVA SAMPLE' }))
    await waitFor(() => expect(within(ava).getByRole('alert').textContent).toBe('Name must be 100 characters or fewer.'))
    expect(rowOf('AVA SAMPLE')).toBeTruthy()
  })
})

describe('Split them', () => {
  it('sends its requests in turn under one run id, from where the last stopped, and says the end in words', async () => {
    api.adminGetNameChecks.mockResolvedValueOnce({ toCheck: 0, notSplit: 450, members: [] })
    api.adminGetNameChecks.mockResolvedValue({ toCheck: 0, notSplit: 0, members: [] })
    api.adminSplitNames
      .mockResolvedValueOnce({ sure: 190, toCheck: 10, next: 'id-200' })
      .mockResolvedValueOnce({ sure: 180, toCheck: 20, next: 'id-400' })
      .mockResolvedValueOnce({ sure: 45, toCheck: 5, next: null })
    const split = vi.fn()
    render(<NameCheckPanel onClose={() => {}} onSplit={split} />)
    expect(await screen.findByText('450 names are not split into a first and last name yet.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Split them' }))
    await screen.findByText('Done. 415 split for sure, 35 to check.')
    const calls = api.adminSplitNames.mock.calls.map(([body]) => body as { runId: string; after?: string })
    expect(calls.map((c) => c.after)).toEqual([undefined, 'id-200', 'id-400'])
    expect(new Set(calls.map((c) => c.runId)).size).toBe(1)
    expect(split).toHaveBeenCalledTimes(1)
    expect(screen.getByText('No names to check.')).toBeTruthy()
  })

  it('says where a run stopped when a request fails', async () => {
    api.adminGetNameChecks.mockResolvedValue({ toCheck: 0, notSplit: 300, members: [] })
    api.adminSplitNames
      .mockResolvedValueOnce({ sure: 200, toCheck: 0, next: 'id-200' })
      .mockRejectedValueOnce(new ApiError('Something went wrong', 500))
    render(<NameCheckPanel onClose={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Split them' }))
    await screen.findByText('Something went wrong. Stopped. 200 split for sure, 0 to check. Choose Split them again to go on.')
  })
})
