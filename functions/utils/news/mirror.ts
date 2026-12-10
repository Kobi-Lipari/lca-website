// functions/utils/news/mirror.ts
//
// Whether the Facebook mirror writes. Today's News page and GET /api/posts
// list every published row and link each to a page of its own, so a mirrored
// row must not exist until the new News page is on. This constant is set to
// true in the same change that turns newNews on (src/lib/features.ts), and
// test/unit/news-mirror-switch.test.ts holds the two equal.

export const NEWS_MIRROR_ON = false
