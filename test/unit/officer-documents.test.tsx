// @vitest-environment jsdom
//
// Adding a document says what is missing while Save is off, and the note about the download button is for bylaws alone.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), getGovernanceDocuments: async () => [] }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: { ...real.FEATURES, governanceTidy: true } }
})

const { GovernanceDocuments } = await import('@/areas/governance/components/GovernanceDocuments')

afterEach(cleanup)

async function add(category: 'minutes' | 'bylaws') {
  render(<GovernanceDocuments category={category} title="Sample list" isAdmin />)
  fireEvent.click(await screen.findByRole('button', { name: /Add document/ }))
}

describe('adding a document', () => {
  it('says what is missing while Save is off', async () => {
    await add('minutes')
    expect(screen.getByText('To save, add a title and the text.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'December minutes' } })
    expect(screen.getByText('To save, add the text.')).toBeTruthy()
  })

  it('mentions the download button for bylaws only', async () => {
    await add('minutes')
    expect(screen.queryByText(/download button/)).toBeNull()
    cleanup()
    await add('bylaws')
    expect(screen.getByText(/download button/)).toBeTruthy()
  })
})
