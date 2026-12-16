// The player's state the rating report writes (D_STATE), as picked from the
// US Chess lookup's answer: two capital letters from stateRep, else from
// jurisdiction, else nothing.
import { describe, expect, it } from 'vitest'
import { uscfStateOf } from '../../functions/utils/uscf'

describe('the state picked from a US Chess member record', () => {
  it('takes stateRep when it is a two-letter code', () => {
    expect(uscfStateOf({ stateRep: 'LA', jurisdiction: 'TX' })).toBe('LA')
  })

  it('falls back to jurisdiction when stateRep is missing', () => {
    expect(uscfStateOf({ jurisdiction: 'MS' })).toBe('MS')
    expect(uscfStateOf({ stateRep: '', jurisdiction: 'MS' })).toBe('MS')
  })

  it('falls back to jurisdiction when stateRep is not a two-letter code', () => {
    expect(uscfStateOf({ stateRep: 'LOU', jurisdiction: 'LA' })).toBe('LA')
    expect(uscfStateOf({ stateRep: 'Louisiana', jurisdiction: 'AL' })).toBe('AL')
    expect(uscfStateOf({ stateRep: 'L1', jurisdiction: 'AL' })).toBe('AL')
  })

  it('writes a lower-case code in capitals, and trims spaces', () => {
    expect(uscfStateOf({ stateRep: 'la' })).toBe('LA')
    expect(uscfStateOf({ stateRep: ' tx ' })).toBe('TX')
    expect(uscfStateOf({ jurisdiction: 'ms' })).toBe('MS')
  })

  it('gives null when neither is a two-letter code', () => {
    expect(uscfStateOf({ stateRep: 'USA', jurisdiction: 'ABC' })).toBeNull()
    expect(uscfStateOf({ stateRep: 'L', jurisdiction: '' })).toBeNull()
  })

  it('gives null when both are missing or not text', () => {
    expect(uscfStateOf({})).toBeNull()
    expect(uscfStateOf({ stateRep: 22, jurisdiction: null })).toBeNull()
    expect(uscfStateOf(null)).toBeNull()
    expect(uscfStateOf(undefined)).toBeNull()
  })
})
