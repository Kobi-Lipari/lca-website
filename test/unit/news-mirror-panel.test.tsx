// @vitest-environment jsdom
//
// Content › News's part for the LCA Facebook page's posts (WS10): each mirrored
// post with what it is now, Promote to story with a headline and a category,
// Hide and Put back for LCA admins, nothing to press for anyone else, and the
// whole part absent when there is no mirrored post. The server is a stand-in.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ adminGetNews: vi.fn(), adminPromoteNews: vi.fn(), adminSetNewsHidden: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
const { NewsMirrorPanel } = await import('@/areas/admin/components/NewsMirrorPanel')

const row = (over: Record<string, unknown>) => ({
  id: 'p', slug: 's', title: 'A post', summary: '', image_url: null, category: null, source: 'facebook', state: 'facebook', status: 'published',
  pinned: 0, pinned_until: null, published_at: '2026-10-05', facebook_url: 'https://www.facebook.com/example/posts/1', ...over,
})

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
  api.adminGetNews.mockResolvedValue([
    row({ id: 'a', title: 'Open tonight!', state: 'facebook' }),
    row({ id: 'b', title: 'Promoted already', state: 'story' }),
    row({ id: 'c', title: 'Taken down', state: 'hidden' }),
    row({ id: 'd', title: 'Written here', source: 'lca', state: 'story' }),
  ])
  api.adminPromoteNews.mockResolvedValue(row({ id: 'a', state: 'story' }))
  api.adminSetNewsHidden.mockResolvedValue(row({ id: 'a', state: 'hidden' }))
})
afterEach(cleanup)

describe('the panel', () => {
  it('lists the mirrored posts only, each with its state, and a weekday date', async () => {
    render(<NewsMirrorPanel canEdit />)
    expect(await screen.findByRole('heading', { name: 'From our Facebook page' })).toBeTruthy()
    const items = screen.getAllByRole('listitem')
    expect(items.map((li) => li.textContent?.match(/Facebook post|Story|Hidden/)?.[0])).toEqual(['Facebook post', 'Story', 'Hidden'])
    expect(screen.queryByText('Written here')).toBeNull()
    expect(screen.getAllByText('Mon, Oct 5, 2026')).toHaveLength(3)
  })

  it('offers each post only the actions that fit its state', async () => {
    render(<NewsMirrorPanel canEdit />)
    await screen.findByRole('heading', { name: 'From our Facebook page' })
    const [facebook, story, hidden] = screen.getAllByRole('listitem')
    expect(within(facebook).getAllByRole('button').map((b) => b.textContent)).toEqual(['Promote to story', 'Hide'])
    expect(within(story).getAllByRole('button').map((b) => b.textContent)).toEqual(['Hide'])
    expect(within(hidden).getAllByRole('button').map((b) => b.textContent)).toEqual(['Put back'])
  })

  it('has no button for someone who cannot change it, and draws nothing with no mirrored post', async () => {
    const { unmount } = render(<NewsMirrorPanel canEdit={false} />)
    await screen.findByRole('heading', { name: 'From our Facebook page' })
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    unmount()
    api.adminGetNews.mockResolvedValue([row({ id: 'd', source: 'lca', state: 'story' })])
    const { container } = render(<NewsMirrorPanel canEdit />)
    await waitFor(() => expect(api.adminGetNews).toHaveBeenCalledTimes(2))
    expect(container.textContent).toBe('')
  })

  it('promotes with a headline and a category, then reads the list again', async () => {
    render(<NewsMirrorPanel canEdit />)
    fireEvent.click(await screen.findByRole('button', { name: 'Promote to story' }))
    const form = screen.getByRole('form', { name: 'Promote to story' })
    const headline = within(form).getByLabelText('Headline') as HTMLInputElement
    expect(headline.value).toBe('Open tonight!')
    fireEvent.change(headline, { target: { value: 'The Fall Open is tonight' } })
    fireEvent.change(within(form).getByLabelText('Category'), { target: { value: 'results' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Promote to story' }))
    await waitFor(() => expect(api.adminPromoteNews).toHaveBeenCalledWith('a', { title: 'The Fall Open is tonight', category: 'results' }))
    await waitFor(() => expect(api.adminGetNews).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('form', { name: 'Promote to story' })).toBeNull()
  })

  it('will not promote with an empty headline, and Cancel closes the form', async () => {
    render(<NewsMirrorPanel canEdit />)
    fireEvent.click(await screen.findByRole('button', { name: 'Promote to story' }))
    const form = screen.getByRole('form', { name: 'Promote to story' })
    fireEvent.change(within(form).getByLabelText('Headline'), { target: { value: '   ' } })
    expect((within(form).getByRole('button', { name: 'Promote to story' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(within(form).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('form', { name: 'Promote to story' })).toBeNull()
    expect(api.adminPromoteNews).not.toHaveBeenCalled()
  })

  it('hides and puts back, and says in words when the server refuses', async () => {
    render(<NewsMirrorPanel canEdit />)
    const [facebook, , hidden] = await screen.findAllByRole('listitem')
    fireEvent.click(within(facebook).getByRole('button', { name: 'Hide' }))
    await waitFor(() => expect(api.adminSetNewsHidden).toHaveBeenCalledWith('a', true))
    fireEvent.click(within(hidden).getByRole('button', { name: 'Put back' }))
    await waitFor(() => expect(api.adminSetNewsHidden).toHaveBeenCalledWith('c', false))
    api.adminSetNewsHidden.mockRejectedValue(new Error('Only LCA admins can do that.'))
    fireEvent.click(within((await screen.findAllByRole('listitem'))[0]).getByRole('button', { name: 'Hide' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Only LCA admins can do that.')
  })
})
