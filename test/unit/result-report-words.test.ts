// test/unit/result-report-words.test.ts
// The words and the side arithmetic of result reports (WS07): what a player's tap means in each colour, the half as ½,
// and no em or en dash anywhere in the words.
import { describe, expect, it } from 'vitest'
import { REPORT_WORDS, resultFor, resultText, resultWords } from '../../src/areas/live/reportWords'

describe('result report words', () => {
  it('turns a tap into the result from the player\'s own side', () => {
    expect(resultFor('white', 'won')).toBe('1-0')
    expect(resultFor('white', 'lost')).toBe('0-1')
    expect(resultFor('black', 'won')).toBe('0-1')
    expect(resultFor('black', 'lost')).toBe('1-0')
    expect(resultFor('white', 'draw')).toBe('1/2-1/2')
    expect(resultFor('black', 'draw')).toBe('1/2-1/2')
  })

  it('writes the half as ½ and reads a result from a side', () => {
    expect(resultText('1/2-1/2')).toBe('½-½')
    expect(resultText('1-0')).toBe('1-0')
    expect(resultWords('white', '1-0')).toBe('a win')
    expect(resultWords('black', '1-0')).toBe('a loss')
    expect(resultWords('black', '1/2-1/2')).toBe('a draw')
  })

  it('holds no em or en dash', () => {
    for (const words of Object.values(REPORT_WORDS)) expect(words).not.toMatch(/[–—]/)
  })
})
