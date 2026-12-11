// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SeriesListEditor } from '@/areas/series/SeriesListPanel'
import { draftsToEntries, toDraft } from '@/areas/series/draftModel'
import type { SeriesEntry } from '@domain/series/list'

const entry: SeriesEntry = { id: 3, name: 'Sample Grand Prix', season: '2026-27', scoring: { placePoints: [10, 8, 6], participation: 1, bestOf: null, tieRule: 'share' }, events: ['t1'] }
const events = [{ id: 't1', name: 'Sample Fall Open', date: '2026-10-10' }, { id: 't2', name: 'Sample Winter Open', date: '2026-12-05' }]

afterEach(cleanup)

describe('draftsToEntries', () => {
  it('turns what the boxes hold into the list the server reads, keeping ids', () => {
    expect(draftsToEntries([toDraft(entry)])).toEqual({ error: null, list: [entry] })
  })
  it('says when the points are not numbers', () => {
    expect(draftsToEntries([{ ...toDraft(entry), points: '10, x' }]).error).toMatch(/write the points for each place as numbers/)
  })
  it('reads a blank best-of as every event and a typed one as a number', () => {
    expect(draftsToEntries([{ ...toDraft(entry), bestOf: '2' }]).list?.[0].scoring.bestOf).toBe(2)
    expect(draftsToEntries([{ ...toDraft(entry), bestOf: '' }]).list?.[0].scoring.bestOf).toBeNull()
  })
  it('says a blank points-for-playing box is wrong', () => {
    expect(draftsToEntries([{ ...toDraft(entry), participation: '' }]).error).toMatch(/points for playing/)
  })
})

describe('SeriesListEditor', () => {
  it('labels every field, saves the picked events and says it saved', async () => {
    const onSave = vi.fn(async (list: SeriesEntry[]) => list)
    render(<SeriesListEditor initial={[entry]} tournaments={events} onSave={onSave} />)
    for (const label of ['Name', 'Season', 'Points for first place, second place and so on', 'Points for playing', 'Best events counted', 'When players tie in an event']) {
      expect(screen.getByLabelText(label)).toBeTruthy()
    }
    fireEvent.click(screen.getByRole('checkbox', { name: /Sample Winter Open/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Save the series list' }))
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
    expect(onSave.mock.calls[0][0][0].events).toEqual(['t1', 't2'])
    expect((await screen.findByRole('status')).textContent).toBe('Saved. 1 series is on the site.')
  })
  it('does not call the server with a list the form can see is wrong, and says why', async () => {
    const onSave = vi.fn(async (list: SeriesEntry[]) => list)
    render(<SeriesListEditor initial={[entry]} tournaments={events} onSave={onSave} />)
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save the series list' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Series 1 needs a name.')
    expect(onSave).not.toHaveBeenCalled()
  })
  it('shows a server refusal in the alert', async () => {
    render(<SeriesListEditor initial={[entry]} tournaments={events} onSave={async () => { throw new Error('An event in the list could not be found. Pick events from the list.') }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Save the series list' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/could not be found/)
  })
  it('adds and removes a series, and keeps an event that is no longer in the picker', async () => {
    render(<SeriesListEditor initial={[{ ...entry, events: ['gone'] }]} tournaments={events} onSave={async (l) => l} />)
    expect(screen.getByRole('checkbox', { name: /Event gone \(not in the list below\)/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Add a series' }))
    expect(screen.getByRole('group', { name: 'Series 2' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Remove Sample Grand Prix' }))
    expect(screen.queryByRole('group', { name: 'Sample Grand Prix' })).toBeNull()
    expect(screen.getByText('Events that count (0 picked)')).toBeTruthy()
  })
  it('filters the picker by name without losing what is picked', async () => {
    render(<SeriesListEditor initial={[entry]} tournaments={events} onSave={async (l) => l} />)
    fireEvent.change(screen.getByLabelText(/Events that count/), { target: { value: 'winter' } })
    expect(screen.getByRole('checkbox', { name: /Sample Winter Open/ })).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: /Sample Fall Open/ })).toBeTruthy() // picked, so it stays
  })
})
