// test/unit/registration-byes.test.ts
// The bye rules every way of entering a tournament shares
// (functions/utils/registration/byes.ts).
import { describe, expect, it } from 'vitest'
import { checkByeRequest } from '../../functions/utils/registration/byes'

describe('checkByeRequest', () => {
  it('nothing sent is no byes', () => {
    expect(checkByeRequest(undefined, 4)).toEqual({ ok: true, byeRounds: [] })
    expect(checkByeRequest(null, 4)).toEqual({ ok: true, byeRounds: [] })
    expect(checkByeRequest([], 4)).toEqual({ ok: true, byeRounds: [] })
  })

  it('keeps a round asked for twice once, in order, and counts it once against the limit', () => {
    expect(checkByeRequest([3, 1, 3], 4)).toEqual({ ok: true, byeRounds: [1, 3] })
    expect(checkByeRequest([1, 1, 2], 3)).toEqual({ ok: true, byeRounds: [1, 2] })
  })

  it('refuses anything but a list of whole numbers', () => {
    for (const bad of ['2', 2, {}, [1.5], ['2'], [null], [Number.NaN]]) {
      expect(checkByeRequest(bad, 4), JSON.stringify(bad)).toEqual({ ok: false, problem: 'malformed' })
    }
  })

  it('allows at most one less than the number of rounds', () => {
    expect(checkByeRequest([1, 2, 3], 4)).toEqual({ ok: true, byeRounds: [1, 2, 3] })
    expect(checkByeRequest([1, 2, 3, 4], 4)).toEqual({ ok: false, problem: 'too-many', maxByes: 3 })
    expect(checkByeRequest([1], 1)).toEqual({ ok: false, problem: 'too-many', maxByes: 0 })
  })

  it('allows only rounds the event has', () => {
    expect(checkByeRequest([0], 4)).toEqual({ ok: false, problem: 'no-such-round', round: 0 })
    expect(checkByeRequest([5], 4)).toEqual({ ok: false, problem: 'no-such-round', round: 5 })
    expect(checkByeRequest([-1, 2], 4)).toEqual({ ok: false, problem: 'no-such-round', round: -1 })
  })
})
