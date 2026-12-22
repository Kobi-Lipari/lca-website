// @vitest-environment jsdom
//
// The admin News posts panel with the orgNews switch off, as the site ships it, and on. Off, the association's own posts are
// not shown on the public site, and Admin says so at the top of the list and in a post's editor, and leaves out what points at
// the public page: View, Share to Facebook and the shown address. Everything that writes a post is the same either way. On, the
// panel is as it was. Every post here is made up.
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const state = vi.hoisted(() => ({ orgNews: false }))
// adminHome is held off here: the cases read the panel's own line under its title, which the new admin frame replaces with the guide's
// first sentence (test/unit/admin-home-page.test.tsx draws that), and the note about the association's posts, which the frame does not touch.
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: new Proxy({ ...real.DECLARED_SWITCHES }, { get: (target, name) => (name === 'orgNews' ? state.orgNews : name === 'adminHome' ? false : Reflect.get(target, name)) }) }
})
const api = vi.hoisted(() => ({ adminGetPosts: vi.fn(), adminGetPost: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { PostsPanel } = await import('@/areas/admin/components/PostsPanel')

const POST = { id: 'fx-post-pinned', slug: 'fixture-pinned', title: 'Fixture pinned notice', summary: 'Club night moves to Thursday.', body_html: '<p>Words.</p>', image_url: null, link_url: null, link_label: null, status: 'published', pinned: 1, published_at: '2026-10-01 18:00:00', active_until: null, expired: false }
const as = (role: string) => ({ user: { id: 'fx-m-p1' }, member: { id: 'fx-m-p1', role }, session: null, role, loading: false }) as unknown as AuthContextValue
const NOTE = 'Posts written here are not shown on the public site right now. You can still write, edit and publish them.'

beforeEach(() => {
  state.orgNews = false
  api.adminGetPosts.mockReset()
  api.adminGetPost.mockReset()
  api.adminGetPosts.mockResolvedValue([POST])
  api.adminGetPost.mockResolvedValue(POST)
})
afterEach(cleanup)

async function openEditor() {
  render(<AuthContext.Provider value={as('admin')}><PostsPanel /></AuthContext.Provider>)
  const row = await screen.findByText('Fixture pinned notice')
  row.click()
  return screen.findByRole('button', { name: 'Unpublish' })
}

describe('with orgNews off', () => {
  it('says at the top of the list that the posts are not shown, and still offers New post', async () => {
    render(<AuthContext.Provider value={as('admin')}><PostsPanel /></AuthContext.Provider>)
    expect(await screen.findByText(NOTE)).toBeTruthy()
    expect(screen.getByRole('button', { name: /New post/ })).toBeTruthy()
    expect(screen.queryByText(/you can share to Facebook/)).toBeNull()
  })

  it('leaves out View, Share to Facebook and the shown address in a post\'s editor, and says why, keeping every writing control', async () => {
    await openEditor()
    expect(screen.getByText(NOTE)).toBeTruthy()
    expect(screen.queryByRole('link', { name: /View/ })).toBeNull()
    expect(screen.queryByRole('link', { name: /Share to Facebook/ })).toBeNull()
    expect(screen.queryByText(/Link:/)).toBeNull()
    for (const name of ['Save changes', 'Unpublish', 'Delete']) expect(screen.getByRole('button', { name: new RegExp(name) }), name).toBeTruthy()
  })
})

describe('with orgNews on', () => {
  beforeEach(() => { state.orgNews = true })

  it('has no note and keeps the list\'s words', async () => {
    render(<AuthContext.Provider value={as('admin')}><PostsPanel /></AuthContext.Provider>)
    await screen.findByText('Fixture pinned notice')
    expect(screen.queryByText(NOTE)).toBeNull()
    expect(screen.getByText(/Each post has its own page you can share to Facebook/)).toBeTruthy()
  })

  it('keeps View, Share to Facebook and the shown address in a post\'s editor', async () => {
    await openEditor()
    expect(screen.queryByText(NOTE)).toBeNull()
    expect(screen.getByRole('link', { name: /View/ }).getAttribute('href')).toBe('/news/fixture-pinned')
    expect(screen.getByRole('link', { name: /Share to Facebook/ }).getAttribute('href')).toContain('sharer.php')
    expect(screen.getByText(/Link:/)).toBeTruthy()
  })
})
