// @vitest-environment jsdom
//
// The Admin menu and guide lead to minutes, documents and card payments; the members guide names no invitation; the
// home's Latest changes are plain sentences. Every name is made up.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ADMIN_GUIDE, GUIDE_PATH } from '@/areas/admin/adminGuide'
import { homeGroups, homePath, type HomeSection } from '@/areas/admin/adminGroups'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/areas/admin/components/AutomationHealth', () => ({ AutomationHealth: () => null }))

const { AdminHome } = await import('@/areas/admin/components/AdminHome')

afterEach(cleanup)

describe('the Admin menu', () => {
  const ids = (payments: boolean) => (homeGroups as (...a: unknown[]) => ReturnType<typeof homeGroups>)('Email', true, false, false, false, false, false, payments).flatMap((g) => g.items.map((i) => i.id as string))
  const path = (id: string) => homePath(id as HomeSection)

  it('has minutes and documents, both leading to the part of the Records page where they are managed', () => {
    expect(ids(false)).toEqual(expect.arrayContaining(['minutes', 'documents']))
    expect(path('minutes')).toBe('/about/records#manage')
    expect(path('documents')).toBe('/about/records#manage')
    expect((GUIDE_PATH as Record<string, string>).minutes).toBe('/about/records#manage')
    expect((GUIDE_PATH as Record<string, string>).documents).toBe('/about/records#manage')
  })

  it('has Card payments to check for who may open it', () => {
    expect(ids(true)).toContain('payments')
    expect(ids(false)).not.toContain('payments')
    expect(path('payments')).toBe('/admin/payments')
  })

  it('says nothing about inviting in the members guide', () => {
    expect(Object.values(ADMIN_GUIDE.members).join(' ')).not.toMatch(/invite/i)
  })
})

describe('Latest changes on the Admin home', () => {
  it('is in plain sentences', () => {
    const entry = (id: string, action: string, target: string | null) => ({ id, actor_id: 'a', actor_email: 'pat@example.org', actor_label: 'Pat Example', action, target_member_id: null, target_label: target, detail: null, created_at: '2026-12-20 12:00:00' })
    render(
      <MemoryRouter>
        <AdminHome state={{ queue: null, automations: null, error: null, reload: async () => {} }} canMark={false} viewOnly={false}
          audit={[entry('1', 'role_change', 'Sam Example <sam@example.org>'), entry('2', 'document_add', 'December minutes'), entry('3', 'something_new', null)]} />
      </MemoryRouter>,
    )
    expect(screen.getByText('Pat Example changed a role: Sam Example.')).toBeTruthy()
    expect(screen.getByText('Pat Example added a document: December minutes.')).toBeTruthy()
    expect(screen.getByText('Pat Example made a change: something new.')).toBeTruthy()
  })
})
