// The association's own news posts show to the public only while the site's orgNews switch and the server's
// ORG_NEWS_ON are on, turned on in the same change: the posts a page lists, the address of each, search, the RSS feed and
// the link preview all read ORG_NEWS_ON, and the News page and the home page's news band read orgNews. Held equal here.
import { describe, expect, it } from 'vitest'
import { FEATURES } from '../../src/lib/features'
import { ORG_NEWS_ON } from '../../functions/utils/news/orgNews'
import { listablePostWhere, orgHeldWhere, orgNewsWhere, pagePostWhere } from '../../functions/utils/news/readers'

describe('ORG_NEWS_ON and orgNews', () => {
  it('are equal', () => {
    expect(ORG_NEWS_ON).toBe(FEATURES.orgNews)
  })
  it('both start off', () => {
    expect(ORG_NEWS_ON).toBe(false)
    expect(FEATURES.orgNews).toBe(false)
  })
})

describe('the readers\' clauses with the switch off', () => {
  it('leave out a post written on the site, from every reader, with or without a table alias', () => {
    expect(orgNewsWhere()).toBe(" AND source <> 'lca'")
    expect(orgNewsWhere('p')).toBe(" AND p.source <> 'lca'")
    expect(listablePostWhere()).toBe("status = 'published' AND hidden_at IS NULL AND source <> 'lca'")
    expect(pagePostWhere('p')).toContain("p.source <> 'lca'")
    expect(pagePostWhere()).toContain("(source = 'lca' OR promoted_at IS NOT NULL)")
  })
  it('add a post written on the site to what has no page', () => {
    expect(orgHeldWhere()).toBe(" OR source = 'lca'")
  })
})
