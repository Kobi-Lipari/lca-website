// @vitest-environment jsdom
//
// "Ask LCA to announce this" on a tournament's manage page (src/areas/clubs/components/AnnounceAskPanel.tsx) with
// the one Email page on (mailOnePage): the asker writes in the page's asker's view, so the panel shows the request's
// state and a link there, with no editor of its own. mailAsk and mailOnePage are set through a mocked FEATURES in this
// file only; fetch is stubbed. Every name, date and word here is made up.
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WHY_NOT } from '@domain/mail/announceRequests'

const flags = vi.hoisted(() => ({ mailAsk: true, mailOnePage: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (typeof key === 'string' && key in flags ? flags[key as keyof typeof flags] : Reflect.get(target, key)),
    }),
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok-example' } } }) } },
}))

const { AnnounceAskPanel } = await import('@/areas/clubs/components/AnnounceAskPanel')
const { askPageWords, askWords } = await import('@/areas/clubs/announceAskWords')

const DRAFT = { subject: 'Example Fall Open, Sat, Jan 9, 2027', bodyHtml: '<h2>The event</h2><p></p>' }
function read(over: Record<string, unknown> = {}) {
  return {
    mode: 'event', eventKind: 'tournament', eventId: 't1', state: 'none', request: null, sentCount: null, sentAt: null, sent: null,
    closedReason: null, canAsk: true, whyNot: null, draft: DRAFT, event: null, ...over,
  }
}
const askedRead = read({
  state: 'asked', canAsk: false, whyNot: WHY_NOT.open, draft: null,
  request: { id: 'req-1', version: 2, subject: 'Example Fall Open is coming', bodyHtml: '<p>Words.</p>', askedAt: '2026-12-03 18:00:00' },
})

let answerBody: unknown = read()
beforeEach(() => {
  flags.mailAsk = true
  flags.mailOnePage = true
  answerBody = read()
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(answerBody), { status: 200 })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)) })
async function open(viewOnly = false) {
  render(
    <MemoryRouter>
      <AnnounceAskPanel eventId="t1" eventName="Example Fall Open" viewOnly={viewOnly} />
    </MemoryRouter>,
  )
  await settle()
}

describe('the panel with the one Email page on', () => {
  it('none, askable: the state line and a link to the asker\'s view, with no editor of its own', async () => {
    await open()
    expect(screen.queryByLabelText('Subject')).toBeNull()
    expect(screen.queryByRole('button', { name: askWords.ask })).toBeNull()
    expect(screen.getByRole('link', { name: askPageWords.panelAskLink }).getAttribute('href')).toBe('/admin/tournaments/t1/announce')
  })

  it('asked: the asked line and a link to open it there, with no Save or Withdraw here', async () => {
    answerBody = askedRead
    await open()
    expect(screen.getAllByRole('status')[0].textContent).toMatch(/^Asked on /)
    expect(screen.queryByRole('button', { name: askWords.save })).toBeNull()
    expect(screen.queryByRole('button', { name: askWords.withdraw })).toBeNull()
    expect(screen.getByRole('link', { name: askPageWords.panelOpenLink }).getAttribute('href')).toBe('/admin/tournaments/t1/announce')
  })

  it('an LCA Observer still sees the state line only, and no link', async () => {
    answerBody = askedRead
    await open(true)
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('an event that may not be asked for keeps the panel\'s own line, with no link', async () => {
    answerBody = read({ canAsk: false, whyNot: WHY_NOT.hidden, draft: null })
    await open()
    expect(screen.getByText(WHY_NOT.hidden)).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('with the switch off, the panel keeps its own editor', async () => {
    flags.mailOnePage = false
    await open()
    expect(screen.getByRole('button', { name: askWords.ask })).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
  })
})
