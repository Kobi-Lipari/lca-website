// The one Email page's two switches go on together (src/lib/features.ts): the Email row of Your tools sends a person to
// /admin/mail, whose Requests tab shows only while mailAsk is on as well. test/unit/features.test.ts holds each one on.
import { describe, expect, it } from 'vitest'
import { FEATURES } from '@/lib/features'

describe('the one Email page\'s switches', () => {
  it('are on together, with mailAsk on', () => {
    expect([FEATURES.mailOnePage, FEATURES.mailRequestsTab, FEATURES.mailAsk]).toEqual([true, true, true])
  })
})
