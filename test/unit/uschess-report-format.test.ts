// The US Chess 2C upload format in one place: the three field tables, the
// result letters and how each round is written, the scholastic levels and
// the time control shorthand.
import { describe, expect, it } from 'vitest'
import {
  HEADER_FIELDS, MAX_ROUNDS, REPORT_FORMAT, RESULT_CODES, SCHOLASTIC_LEVELS, SECTION_FIELDS,
  detailFields, isRatable, isScholasticLevel, roundCell, roundFieldName, uschessTimeControl,
  type ResultCode,
} from '../../domain/uschess/reportFormat'

describe('the 2C field tables', () => {
  it('lists the event fields in the order the format gives them, with no numeric field', () => {
    expect(REPORT_FORMAT).toBe('2C')
    expect(HEADER_FIELDS.map((f) => `${f.name} ${f.type}${f.length}`)).toEqual([
      'H_FORMAT C5', 'H_PROGRAM C10', 'H_EVENT_ID C12', 'H_NAME C35', 'H_TOT_SECT C2', 'H_BEG_DATE D8',
      'H_END_DATE D8', 'H_AFF_ID C8', 'H_CITY C21', 'H_STATE C2', 'H_ZIPCODE C10', 'H_COUNTRY C21',
      'H_SENDCROS C1', 'H_CTD_ID C8', 'H_ATD_ID C8', 'H_OTHER_TD C255',
    ])
  })

  it('lists the section fields, without the FIDE ones', () => {
    expect(SECTION_FIELDS.map((f) => `${f.name} ${f.type}${f.length}`)).toEqual([
      'S_EVENT_ID C12', 'S_SEC_NUM C2', 'S_SEC_NAME C30', 'S_R_SYSTEM C1', 'S_TIMECTL C40', 'S_CTD_ID C8',
      'S_ATD_ID C8', 'S_TRN_TYPE C1', 'S_TOT_RNDS C2', 'S_LST_PAIR C4', 'S_BEG_DATE D8', 'S_END_DATE D8',
      'S_SCH_LVL C1', 'S_GR_PRIX C1', 'S_GP_PTS C3',
    ])
    expect(SECTION_FIELDS.some((f) => f.name.startsWith('S_F'))).toBe(false)
  })

  it('lists the player fields with one round field per round, up to 32', () => {
    expect(detailFields(2).map((f) => `${f.name} ${f.type}${f.length}`)).toEqual([
      'D_EVENT_ID C12', 'D_SEC_NUM C2', 'D_PAIR_NUM C4', 'D_MEM_ID C8', 'D_NAME C30', 'D_STATE C2',
      'D_RATING C4', 'D_RND01 C7', 'D_RND02 C7',
    ])
    expect(MAX_ROUNDS).toBe(32)
    expect(detailFields(MAX_ROUNDS).at(-1)?.name).toBe('D_RND32')
    expect(roundFieldName(25)).toBe('D_RND25')
  })

  it('has only character and date fields, and names fit dBase', () => {
    for (const f of [...HEADER_FIELDS, ...SECTION_FIELDS, ...detailFields(MAX_ROUNDS)]) {
      expect(['C', 'D']).toContain(f.type)
      expect(f.name.length).toBeLessThanOrEqual(10)
      if (f.type === 'D') expect(f.length).toBe(8)
    }
  })
})

describe('result letters and round cells', () => {
  it('W, a win, names the opponent and the color', () => {
    expect(isRatable('W')).toBe(true)
    expect(roundCell('W', 12, 'B')).toBe('W  12B ')
    expect(roundCell('W', 3, null)).toBe('W   3  ')
  })

  it('D, a draw, names the opponent and the color', () => {
    expect(isRatable('D')).toBe(true)
    expect(roundCell('D', 1002, 'W')).toBe('D1002W ')
  })

  it('L, a loss, names the opponent and the color', () => {
    expect(isRatable('L')).toBe(true)
    expect(roundCell('L', 15, 'W')).toBe('L  15W ')
  })

  const unrated: Array<[ResultCode, string]> = [
    ['X', 'Win by forfeit'], ['Z', 'Draw by forfeit'], ['F', 'Loss by forfeit'],
    ['B', 'Full point bye'], ['H', 'Half point bye'], ['U', 'Not played, no points'],
  ]
  for (const [code, meaning] of unrated) {
    it(`${code}, ${meaning.toLowerCase()}, always names opponent 0 and no color`, () => {
      expect(RESULT_CODES[code].meaning).toBe(meaning)
      expect(isRatable(code)).toBe(false)
      expect(roundCell(code, 7, 'W')).toBe(`${code}   0  `)
      expect(roundCell(code, null, null)).toBe(`${code}   0  `)
    })
  }

  it('every cell is 7 characters', () => {
    for (const code of Object.keys(RESULT_CODES) as ResultCode[]) {
      expect(roundCell(code, 9999, 'B')).toHaveLength(7)
    }
  })
})

describe('scholastic levels', () => {
  it('are N, S, P and J with plain labels', () => {
    expect(SCHOLASTIC_LEVELS.map((l) => [l.code, l.label])).toEqual([
      ['N', 'Non-scholastic'],
      ['S', 'Scholastic'],
      ['P', 'JTP primary (Pre-K to grade 3)'],
      ['J', 'JTP K-12 in school'],
    ])
    expect(isScholasticLevel('P')).toBe(true)
    expect(isScholasticLevel('Y')).toBe(false)
    expect(isScholasticLevel(undefined)).toBe(false)
  })
})

describe('time control shorthand', () => {
  const cases: Array<[string, string | null]> = [
    ['G/90;d5', 'G/90;d5'],
    ['G/60+30', 'G/60+30'],
    ['40/90, SD/30;d5', '40/90, SD/30;d5'],
    ['Game in 60, 5 second delay', 'G/60;d5'],
    ['G/60', 'G/60;d0'],
    ['g/30 d5', 'G/30;d5'],
    ['G/30; D5', 'G/30;d5'],
    ['G/45 d/5', 'G/45;d5'],
    ['G/90+30i', 'G/90+30'],
    ['G/90 inc 30', 'G/90+30'],
    ['G/90 + 30 seconds per move', 'G/90+30'],
    ['Game/45', 'G/45;d0'],
    ['G45', 'G/45;d0'],
    ['90+30', 'G/90+30'],
    ['90 minutes plus 30 second increment', 'G/90+30'],
    ['Game in 90 minutes with a 30 second increment', 'G/90+30'],
    ['Game in 25 minutes, 5 second delay', 'G/25;d5'],
    ['G/60 delay 5', 'G/60;d5'],
    ['G/5;d0', 'G/5;d0'],
    ['G/5+0', 'G/5;d0'],
    ['G/5+3', 'G/5+3'],
    ['G/30 no delay', 'G/30;d0'],
    ['SD/30', 'G/30;d0'],
    ['40/90, SD/30', '40/90, SD/30;d0'],
    ['40/120 SD/30 d5', '40/120, SD/30;d5'],
    ['40/90+30, SD/30+30', '40/90, SD/30+30'],
    ['  G/120;d5  ', 'G/120;d5'],
    ['', null],
    ['TBD', null],
    ['Swiss, 5 rounds', null],
    ['G/0', null],
    ['G/90;d5+30', null],
    ['G/60 with delay', null],
  ]
  for (const [text, want] of cases) {
    it(`${JSON.stringify(text)} is ${want === null ? 'unreadable' : want}`, () => {
      expect(uschessTimeControl(text)).toBe(want)
    })
  }

  it('null and undefined are unreadable', () => {
    expect(uschessTimeControl(null)).toBeNull()
    expect(uschessTimeControl(undefined)).toBeNull()
  })

  it('fits the 40-character field', () => {
    expect(uschessTimeControl('40/120, SD/60;d5')!.length).toBeLessThanOrEqual(40)
  })
})
