// The two switches of the home page's header and footer (build spec 5.1 and 5.10): both exist, are booleans and are declared off (homeV2, which ships on, brings them on with it),
// and neither has a server half, so no constant in functions/ has to be held equal to either.
import { describe, expect, it } from 'vitest'
import { DECLARED_SWITCHES, FEATURES } from '@/lib/features'

const HOME_MASTHEAD = ['mastheadTucked', 'footerColophon'] as const

describe('the masthead and footer switches', () => {
  it.each(HOME_MASTHEAD)('%s exists, is a boolean, is declared off and comes on with homeV2', (key) => {
    expect(Object.hasOwn(FEATURES, key)).toBe(true)
    expect(typeof FEATURES[key]).toBe('boolean')
    expect(DECLARED_SWITCHES[key]).toBe(false)
    expect(FEATURES[key]).toBe(FEATURES.homeV2)
  })
})
