// @vitest-environment jsdom
//
// "New post" opens an empty editor and saves nothing until the person saves. Every word is made up.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const api = vi.hoisted(() => ({ adminGetPosts: vi.fn(), adminCreatePost: vi.fn(), adminUpdatePost: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
vi.mock('@/areas/governance', () => ({ RichTextEditor: () => null }))
vi.mock('@/areas/admin/components/NewsMirrorPanel', () => ({ NewsMirrorPanel: () => null }))

const { PostsPanel } = await import('@/areas/admin/components/PostsPanel')

const post = (over: Record<string, unknown>) => ({ id: 'p-new', slug: 'p-new', title: 'Untitled announcement', summary: '', body_html: '', image_url: null, link_url: null, link_label: null, status: 'draft', pinned: 0, published_at: null, active_until: null, expired: false, ...over })

beforeEach(() => {
  api.adminGetPosts.mockReset().mockResolvedValue([])
  api.adminCreatePost.mockReset().mockResolvedValue(post({}))
  api.adminUpdatePost.mockReset().mockImplementation(async (_id: string, body: { title: string }) => post({ title: body.title }))
})
afterEach(cleanup)

async function open() {
  const auth = { user: { id: 'me' }, member: { id: 'me', role: 'lca_admin' }, role: 'lca_admin', loading: false } as unknown as AuthContextValue
  render(<AuthContext.Provider value={auth}><PostsPanel /></AuthContext.Provider>)
  fireEvent.click(await screen.findByRole('button', { name: 'New post' }))
  return await screen.findByLabelText('Title') as HTMLInputElement
}

describe('a new News post', () => {
  it('saves nothing when it is opened and left', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: '← All posts' }))
    await screen.findByText('No posts yet.')
    expect(api.adminCreatePost).not.toHaveBeenCalled()
  })

  it('is saved when the person saves, once however often', async () => {
    const title = await open()
    fireEvent.change(title, { target: { value: 'Club night' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await screen.findByText('Saved.')
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Club night moved' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(api.adminUpdatePost).toHaveBeenCalledTimes(2))
    expect(api.adminCreatePost).toHaveBeenCalledTimes(1)
    expect(api.adminCreatePost).toHaveBeenCalledWith({ title: 'Club night' })
  })
})
