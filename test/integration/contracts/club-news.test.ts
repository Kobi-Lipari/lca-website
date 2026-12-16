// test/integration/contracts/club-news.test.ts
// PATCH /api/admin/clubs/[id]/news/[newsId] keeps its contract
// (domain/contracts/clubs.ts): a club's rep changes the last day one of the
// club's posts shows on the public lists (migration 0110), to a chosen day
// and back to the default, through the real handler, and a refusal keeps the
// error body's. The site's setClubNewsActiveUntil in src/areas/clubs/api.ts
// sends { activeUntil }. Every name and word here is made up.
import { describe, expect, it, beforeEach } from 'vitest'
import { contracts, errorBodySchema } from '../../../domain/contracts'
import { addNewsDays } from '../../../domain/news/activeWindow'
import { onRequestPost as newsPost } from '../../../functions/api/admin/clubs/[id]/news'
import { onRequestPatch as newsPatch } from '../../../functions/api/admin/clubs/[id]/news/[newsId]'
import { louisianaToday } from '../../../functions/utils/news/dates'
import { seedClub, seedMember } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

beforeEach(resetHarness)

const contract = contracts['admin/clubs/[id]/news/[newsId]'].PATCH

describe('PATCH /api/admin/clubs/[id]/news/[newsId]', () => {
  it('answers the post with its new last day and whether it still shows, for a chosen day and for the default', async () => {
    const clubId = await seedClub({ name: 'Example Chess Club' })
    const rep = await seedMember({ role: 'club_rep', clubId })
    const made = await invoke(newsPost, {
      method: 'POST', as: rep, params: { id: clubId }, body: { title: 'Example club night', newsDate: louisianaToday(), excerpt: 'Example words.' },
    })
    const { news } = await made.json<{ news: { id: string } }>()

    for (const activeUntil of [addNewsDays(louisianaToday(), 60), null, '']) {
      const body = { activeUntil }
      expect(contract.request.safeParse(body).success).toBe(true)
      const res = await invoke(newsPatch, { method: 'PATCH', as: rep, params: { id: clubId, newsId: news.id }, body })
      expect(res.status).toBe(200)
      const answer = await expectContract(res, contract.response)
      expect(answer.news.expired).toBe(false)
    }
  })

  it('keeps the error body on a day that is not a date', async () => {
    const clubId = await seedClub({ name: 'Example Chess Club' })
    const rep = await seedMember({ role: 'club_rep', clubId })
    const res = await invoke(newsPatch, { method: 'PATCH', as: rep, params: { id: clubId, newsId: 'example-missing' }, body: { activeUntil: 'soon' } })
    expect(res.status).toBe(400)
    await expectContract(res, errorBodySchema)
  })
})
