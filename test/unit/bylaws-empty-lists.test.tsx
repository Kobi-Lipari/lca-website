// @vitest-environment jsdom
//
// The Bylaws page with no rules documents and no recorded changes: neither is drawn, nor linked from the contents.
import './holdLookOff'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const docs = vi.hoisted(() => ({ fail: false }))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getGovernanceDocuments: async () => {
    if (docs.fail) throw new Error('no answer')
    return []
  },
}))

const { BylawsReader } = await import('@/areas/governance/components/BylawsReader')

afterEach(() => { cleanup(); docs.fail = false })

const show = (isAdmin: boolean) => render(<MemoryRouter><BylawsReader isAdmin={isAdmin} /></MemoryRouter>)
const rulesList = () => document.getElementById('rules')

describe('empty lists on the Bylaws page', () => {
  it('leaves out the empty rules list and change log, and their contents links', async () => {
    show(false)
    await waitFor(() => expect(screen.queryByText('No changes are recorded yet.')).toBeNull())
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Rules and policies' })).toBeNull())
    expect(screen.queryByRole('link', { name: 'Change log' })).toBeNull()
    expect(rulesList()?.hidden ?? true).toBe(true)
    expect(screen.getByRole('link', { name: 'Tournament rules' })).toBeTruthy()
  })

  it('keeps the rules list for an admin, to add to it', async () => {
    show(true)
    await waitFor(() => expect(rulesList()?.hidden).toBe(false))
    expect(screen.getByRole('link', { name: 'Rules and policies' })).toBeTruthy()
  })

  it('still says so when a list cannot be read', async () => {
    docs.fail = true
    show(false)
    await waitFor(() => expect(screen.getAllByText(/could not be loaded/i).length).toBeGreaterThan(0))
    expect(screen.getByRole('link', { name: 'Change log' })).toBeTruthy()
  })
})
