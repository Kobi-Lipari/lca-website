// functions/utils/news/orgNews.ts
//
// The server half of the orgNews switch: one constant and its comment, and nothing else. The functions cannot read
// src/lib/features.ts, so the switch there that changes what the server answers has its constant here, set in the same
// change that turns the switch on. test/unit/org-news-switch.test.ts holds the two equal.
//
// Each reader imports the constant through functions/utils/news/readers.ts and reads it inside the function, at each
// call, never copied into a variable of its own module, so a test can turn it on through a getter on the mocked module.

/**
 * Set: the association's own news posts (the ones it writes on the site, in Admin under News posts) show to the public:
 * on the News page and the home page's news band, at /news/<post>, in search, in the RSS feed and in the link preview.
 * Unset, none of them does: a post's own address answers as a missing page, and what the News page shows is the
 * association's social posts. Admin, where the posts are written and edited, is the same either way. Turned on with
 * orgNews in src/lib/features.ts, in the same change; test/unit/org-news-switch.test.ts holds the two equal.
 */
export const ORG_NEWS_ON = false
