// @vitest-environment jsdom
import './holdLookOff'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { MembersTable } from '@/areas/admin/components/MembersTable'
import type { ApiAdminMember } from '@/lib/api'

afterEach(cleanup)

const member = { id: 'm1', full_name: 'Dana Test', email: '', uscf_id: null, membership_status: 'active', membership_expiry: null } as unknown as ApiAdminMember

describe('the lookup for a viewer sent no addresses', () => {
  it('draws no Email column and offers no search by email', () => {
    render(<MemoryRouter><MembersTable members={[member]} lookup noEmail /></MemoryRouter>)
    expect(screen.queryByRole('columnheader', { name: 'Email' })).toBeNull()
    expect(screen.getAllByRole('cell')).toHaveLength(3)
    expect(screen.getByRole('searchbox').getAttribute('aria-label')).toBe('Search members by name or US Chess ID')
  })
})
