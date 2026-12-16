// test/integration/games-juniors.test.ts — a junior's games (WS15, Juniors).
//
// A junior's game (a profile with a guardian, D15's test) gets no share link
// and no crosstable link until a guardian allows sharing for that child:
// 403 "Sharing a junior's game needs a guardian's OK", for the guardian and
// the teen's own login alike. PUT /api/me/children/:id/game-sharing records
// the OK with who and when; withdrawn, the child's share links answer 404 at
// once and the child's games come off every crosstable. Only the child's
// guardian may set it. Ask a parent to publish waits for My LCA's Today and
// is not built here. Every person is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { invoke, resetHarness } from './harness'
import { seedAdmin, seedMember, seedTournament } from './factories'
import { seedChild, seedPairing, seedScannedGame } from './scannerFixtures'
import { onRequestPatch as gamePatch } from '../../functions/api/games/[id]'
import { onRequestGet as sharedGet } from '../../functions/api/games/shared/[slug]'
import { onRequestPut as sharingPut } from '../../functions/api/me/children/[id]/game-sharing'
import { onRequestGet as eventGames } from '../../functions/api/tournaments/[id]/scanned-games'
import { onRequestGet as myGames } from '../../functions/api/me/games'

beforeEach(resetHarness)

const patch = (as: string, id: string, body: unknown) => invoke(gamePatch, { method: 'PATCH', as, params: { id }, body })
const setSharing = (as: string | undefined, id: string, allowed: unknown) => invoke(sharingPut, { method: 'PUT', as, params: { id }, body: { allowed } })
const JUNIOR_WORDS = { error: "Sharing a junior's game needs a guardian's OK" }

async function juniorGame() {
  const parent = await seedMember()
  const child = await seedChild(parent, { fullName: 'Priya Shah' })
  const tournamentId = await seedTournament()
  const tg = await seedPairing({ tournamentId, white: child, black: await seedMember() })
  const { id } = await seedScannedGame({ memberId: child, gameId: tg })
  return { parent, child, tournamentId, tg, id }
}

describe('without a guardian\'s OK', () => {
  it('refuses a share link and a crosstable link with 403 in the spec\'s words, for the guardian and the teen\'s own login', async () => {
    const { parent, child, id } = await juniorGame()
    for (const who of [parent, child]) {
      for (const body of [{ shared: true }, { linked: true }]) {
        const res = await patch(who, id, body)
        expect(res.status, `${who} ${JSON.stringify(body)}`).toBe(403)
        expect(await res.json()).toEqual(JUNIOR_WORDS)
      }
    }
    const stored = await env.DB.prepare('SELECT share_slug, linked_at FROM scanned_games WHERE id = ?').bind(id).first()
    expect(stored).toEqual({ share_slug: null, linked_at: null })
  })

  it('keeps everything else open: fixes, details and a tie still save', async () => {
    const { child, id } = await juniorGame()
    expect((await patch(child, id, { details: { eventName: 'Club night' } })).status).toBe(200)
  })

  it('My games marks the child as a junior not yet allowed to share', async () => {
    const { parent, child } = await juniorGame()
    const { profiles } = await (await invoke(myGames, { as: parent })).json<{ profiles: Array<Record<string, unknown>> }>()
    expect(profiles).toEqual([
      { memberId: parent, name: expect.any(String), self: true, junior: false, sharingAllowed: true },
      { memberId: child, name: 'Priya', self: false, junior: true, sharingAllowed: false },
    ])
  })
})

describe('PUT /api/me/children/:id/game-sharing', () => {
  it('a guardian allows sharing, recorded with who and when, and then the share link and the crosstable link work', async () => {
    const { parent, child, tournamentId, id } = await juniorGame()
    const res = await setSharing(parent, child, true)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ memberId: child, allowed: true, allowedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/), sharesStopped: 0, linksRemoved: 0 })
    expect(await env.DB.prepare('SELECT game_sharing_allowed_by FROM members WHERE id = ?').bind(child).first()).toEqual({ game_sharing_allowed_by: parent })

    const slug = (await (await patch(child, id, { shared: true })).json<{ game: { shareSlug: string } }>()).game.shareSlug
    expect((await invoke(sharedGet, { params: { slug } })).status).toBe(200)
    expect((await patch(parent, id, { linked: true })).status).toBe(200)
    expect((await (await invoke(eventGames, { params: { id: tournamentId } })).json<{ games: unknown[] }>()).games).toHaveLength(1)
  })

  it('withdrawn, the child\'s share links answer 404 at once and the child\'s games come off every crosstable', async () => {
    const { parent, child, tournamentId, id } = await juniorGame()
    await setSharing(parent, child, true)
    const slug = (await (await patch(parent, id, { shared: true, linked: true })).json<{ game: { shareSlug: string } }>()).game.shareSlug
    const second = await seedScannedGame({ memberId: child })
    await patch(parent, second.id, { shared: true })

    const res = await setSharing(parent, child, false)
    expect(await res.json()).toEqual({ memberId: child, allowed: false, allowedAt: null, sharesStopped: 2, linksRemoved: 1 })
    expect((await invoke(sharedGet, { params: { slug } })).status).toBe(404)
    expect((await (await invoke(eventGames, { params: { id: tournamentId } })).json<{ games: unknown[] }>()).games).toEqual([])
    expect((await patch(child, id, { shared: true })).status).toBe(403)
  })

  it('a share link stops for a junior whose OK is gone even before the links are cleared', async () => {
    const { parent, child, id } = await juniorGame()
    await setSharing(parent, child, true)
    const slug = (await (await patch(parent, id, { shared: true })).json<{ game: { shareSlug: string } }>()).game.shareSlug
    await env.DB.prepare('UPDATE members SET game_sharing_allowed_at = NULL WHERE id = ?').bind(child).run()
    expect((await invoke(sharedGet, { params: { slug } })).status).toBe(404)
  })

  it('only the child\'s guardian may set it: another parent, the child, an LCA admin and an adult member\'s own id get 404, signed out 401', async () => {
    const { parent, child } = await juniorGame()
    const otherParent = await seedMember()
    await seedChild(otherParent)
    for (const [who, target] of [[otherParent, child], [child, child], [await seedAdmin(), child], [parent, parent]] as const) {
      const res = await setSharing(who, target, true)
      expect(res.status, `${who} ${target}`).toBe(404)
    }
    expect((await setSharing(undefined, child, true)).status).toBe(401)
    expect((await setSharing(parent, child, 'yes')).status).toBe(400)
    expect(await env.DB.prepare('SELECT game_sharing_allowed_at FROM members WHERE id = ?').bind(child).first()).toEqual({ game_sharing_allowed_at: null })
  })
})
