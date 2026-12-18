// The readers' clauses with ORG_NEWS_ON set: nothing is added to any of them, so the posts read as they did before the
// switch (the integration tests of the readers, posts.test.ts and the others beside it, read them so).
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../functions/utils/news/orgNews', () => ({ ORG_NEWS_ON: true }))
const { listablePostWhere, orgHeldWhere, orgNewsWhere, pagePostWhere } = await import('../../functions/utils/news/readers')

describe('the readers\' clauses with the switch on', () => {
  it('add nothing', () => {
    expect(orgNewsWhere()).toBe('')
    expect(orgNewsWhere('p')).toBe('')
    expect(orgHeldWhere()).toBe('')
    expect(listablePostWhere()).toBe("status = 'published' AND hidden_at IS NULL")
    expect(pagePostWhere('p')).toBe("p.status = 'published' AND p.hidden_at IS NULL AND (p.source = 'lca' OR p.promoted_at IS NOT NULL)")
  })
})
