// The Facebook mirror writes only while the new News page is on (WS10): the server
// constant that lets the sync write rows and the site's newNews switch are turned
// on in the same change, so today's News page and GET /api/posts, which list every
// published row and link each to a page of its own, never list a Facebook post.
import { describe, expect, it } from 'vitest'
import { FEATURES } from '../../src/lib/features'
import { NEWS_MIRROR_ON } from '../../functions/utils/news/mirror'

describe('NEWS_MIRROR_ON and newNews', () => {
  it('are equal', () => {
    expect(NEWS_MIRROR_ON).toBe(FEATURES.newNews)
  })
  it('both ship on, since the new News page was switched on', () => {
    expect(NEWS_MIRROR_ON).toBe(true)
    expect(FEATURES.newNews).toBe(true)
  })
})
