// @vitest-environment jsdom
//
// test/unit/result-report-components.test.tsx
// Report your result's sheet, the card's reported states and the director's queue (WS07): the sheet sends the result
// of the tapped choice from the player's side and shows a failure in words; the states read as the brief words them;
// the queue marks a disagreement in words and confirms the reported result.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ReportResultSheet } from '@/areas/live/components/ReportResultSheet'
import { ReportStatus } from '@/areas/live/components/ReportStatus'
import { ReportedResultsQueue } from '@/areas/live/components/ReportedResultsQueue'
import type { GameReportResponse, QueuedReport } from '../../domain/contracts/resultReports'

afterEach(cleanup)

describe('ReportResultSheet', () => {
  it('names the opponent, promises the TD confirms, and sends Black\'s win as 0-1', async () => {
    const send = vi.fn().mockResolvedValue(undefined)
    render(<ReportResultSheet side="black" opponentName="Player Two" onSend={send} />)
    expect(screen.getByText(/Player Two/)).toBeTruthy()
    expect(screen.getByText('Your TD confirms every result.')).toBeTruthy()
    const button = screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    fireEvent.click(screen.getByRole('radio', { name: /I won/ }))
    fireEvent.click(button)
    expect(send).toHaveBeenCalledWith('0-1')
  })

  it('shows the failure in words and keeps the choice', async () => {
    const send = vi.fn().mockRejectedValue(new Error('Your TD has already confirmed this result.'))
    render(<ReportResultSheet side="white" opponentName="Player Two" onSend={send} />)
    fireEvent.click(screen.getByRole('radio', { name: /Draw/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/already confirmed/)
    expect((screen.getByRole('radio', { name: /Draw/ }) as HTMLInputElement).checked).toBe(true)
  })
})

const base: GameReportResponse = { gameId: 'g', side: 'white', confirmed: false, result: null, reports: [] }

describe('ReportStatus', () => {
  it('draws nothing before a report', () => {
    const { container } = render(<ReportStatus report={base} opponentName="Player Two" />)
    expect(container.textContent).toBe('')
  })

  it('reads Reported, awaiting TD and what the player reported', () => {
    render(<ReportStatus report={{ ...base, reports: [{ result: '1/2-1/2', status: 'open', reportedAt: 'x', mine: true }] }} opponentName="Player Two" />)
    expect(screen.getByText('Reported, awaiting TD')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('You reported: ½-½ · Waiting for the TD')
  })

  it('shows the opponent\'s report with That\'s right and Report something else', async () => {
    const agree = vi.fn()
    const change = vi.fn()
    render(<ReportStatus report={{ ...base, side: 'black', reports: [{ result: '1-0', status: 'open', reportedAt: 'x', mine: false }] }} opponentName="Player One" onAgree={agree} onChange={change} />)
    fireEvent.click(screen.getByRole('button', { name: 'That\'s right' }))
    expect(agree).toHaveBeenCalledWith('1-0')
    fireEvent.click(screen.getByRole('button', { name: 'Report something else' }))
    expect(change).toHaveBeenCalled()
  })

  it('reads Confirmed by TD for both players once confirmed', () => {
    render(<ReportStatus report={{ ...base, confirmed: true, result: '0-1' }} opponentName="Player Two" />)
    expect(screen.getByRole('status').textContent).toContain('Confirmed by TD')
  })
})

const queued: QueuedReport = { id: 1, gameId: 'g1', round: 2, board: 4, section: 'Open', whiteName: 'Player One', blackName: 'Player Two', reporterName: 'Player One', reporterSide: 'white', result: '1-0', reportedAt: 'x', disagrees: true }

describe('ReportedResultsQueue', () => {
  it('says when it is empty', () => {
    render(<ReportedResultsQueue reports={[]} onConfirm={vi.fn()} />)
    expect(screen.getByText('No reported results.')).toBeTruthy()
  })

  it('marks a disagreement in words and confirms the reported result', async () => {
    const confirm = vi.fn().mockResolvedValue(undefined)
    render(<ReportedResultsQueue reports={[queued]} onConfirm={confirm} />)
    expect(screen.getByText('Players disagree')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm 1-0 for board 4, Open' }))
    await waitFor(() => expect(confirm).toHaveBeenCalledWith('g1', '1-0'))
  })

  it('shows a failed confirm beside its report', async () => {
    render(<ReportedResultsQueue reports={[queued]} onConfirm={vi.fn().mockRejectedValue(new Error('Game not found'))} />)
    fireEvent.click(screen.getByRole('button', { name: /Confirm 1-0/ }))
    expect((await screen.findByRole('alert')).textContent).toBe('Game not found')
  })
})
