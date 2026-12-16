// functions/utils/series/switch.ts
//
// The server half of the gpSeries switch (src/lib/features.ts): the functions
// cannot read the site's switches, so the endpoint reads this one. It is set
// in the same change as the site's, and test/unit/series-switch.test.ts holds
// the two together. Off, GET /api/series/:id/standings answers 404 as if the
// route were not there.
export const SERIES_ON = false
