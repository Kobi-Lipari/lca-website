// The three US Chess upload files, written in the 2C format: the event,
// section and player tables with every value left-justified and
// space-filled, the round cells, the settings the director keeps on the
// event and the problems that stop the files being made. Every name, event
// and ID here is made up.
import { describe, expect, it } from 'vitest'
import {
  PROGRAM_NAME, buildUploadFiles, defaultSettings, ratingSystemFor, readDbf, readDbfRaw, roundCell, settingsProblems,
  uploadWarnings, uschessName, writeDbf, zipFiles, type UploadSettings,
} from '../../src/areas/events/uschessUpload'
import type { ApiRatingReport, ApiRatingReportPlayer } from '../../src/lib/api'

const report: ApiRatingReport = {
  tournament: { name: 'Sample Winter Open', startDate: '2026-10-17', endDate: '2026-10-18', location: 'Kenner, LA', rounds: 3, timeControl: 'G/90;d5' },
  sections: [{
    name: 'Open',
    timeControl: null,
    gradeMin: null,
    gradeMax: null,
    players: [
      { pairingNum: 1, name: 'Plàyer Óne', uscfId: '12345678', state: 'LA', preRating: 1900, score: 2.5, rounds: [
        { round: 1, code: 'W', opponentPairingNum: 3, color: 'W' },
        { round: 2, code: 'D', opponentPairingNum: 2, color: 'B' },
        { round: 3, code: 'B', opponentPairingNum: null, color: null },
      ] },
      { pairingNum: 2, name: 'Player Two Jr.', uscfId: '23456789', state: 'TX', preRating: 1500, score: 1.5, rounds: [
        { round: 1, code: 'H', opponentPairingNum: null, color: null },
        { round: 2, code: 'D', opponentPairingNum: 1, color: 'W' },
        { round: 3, code: 'X', opponentPairingNum: 3, color: null },
      ] },
      { pairingNum: 3, name: 'Player Three', uscfId: '34567890', state: null, preRating: null, score: 0, rounds: [
        { round: 1, code: 'L', opponentPairingNum: 1, color: 'B' },
        { round: 2, code: 'U', opponentPairingNum: null, color: null },
        { round: 3, code: 'F', opponentPairingNum: 2, color: null },
      ] },
    ],
  }],
  validationErrors: [],
  warnings: [],
  upload: { settings: null, suggested: { chiefTdId: '87654321', chiefTdName: 'Sample Director', assistantTdId: '', otherTdIds: '', city: 'Kenner', state: 'LA', zip: '70065' } },
}

const withSettings = (saved: unknown): ApiRatingReport => ({ ...report, upload: { ...report.upload!, settings: saved } })

/** A report of one section with two players who drew every round, `rounds` long. */
function longReport(rounds: number): ApiRatingReport {
  const player = (pairingNum: number, opp: number): ApiRatingReportPlayer => ({
    pairingNum, name: `Player ${pairingNum}`, uscfId: `1000000${pairingNum}`, state: null, preRating: 1200, score: rounds / 2,
    rounds: Array.from({ length: rounds }, (_, r) => ({ round: r + 1, code: 'D' as const, opponentPairingNum: opp, color: (r % 2 === 0) === (pairingNum === 1) ? 'W' as const : 'B' as const })),
  })
  return { ...report, tournament: { ...report.tournament, rounds }, sections: [{ ...report.sections[0], players: [player(1, 2), player(2, 1)] }] }
}

const settings: UploadSettings = { ...defaultSettings(report), affiliateId: 'A6012345', otherTdIds: '11112222, 33334444' }
const TODAY = new Date(2026, 9, 20)

describe('dBase writer', () => {
  it('writes a file that reads back field for field', () => {
    const bytes = writeDbf(
      [{ name: 'A', type: 'C', length: 5 }, { name: 'N', type: 'N', length: 4 }, { name: 'D', type: 'D', length: 8 }],
      [{ A: 'hello world', N: 42, D: '2026-10-17' }, { A: 'é', N: null, D: '' }],
    )
    expect(bytes[0]).toBe(0x03)
    expect(bytes[bytes.length - 1]).toBe(0x1a)
    const back = readDbf(bytes)
    expect(back.fields.map((f) => f.name)).toEqual(['A', 'N', 'D'])
    expect(back.rows).toEqual([{ A: 'hello', N: '42', D: '20261017' }, { A: 'e', N: '', D: '' }])
    expect(readDbfRaw(bytes).rows[1]).toEqual({ A: 'e    ', N: '    ', D: '        ' })
  })

  it('takes the header date from the date it is given', () => {
    const bytes = writeDbf([{ name: 'A', type: 'C', length: 1 }], [{ A: 'x' }], TODAY)
    expect([bytes[1], bytes[2], bytes[3]]).toEqual([126, 10, 20])
  })
})

describe('the event file (THEXPORT)', () => {
  const files = buildUploadFiles(report, settings, TODAY)

  it('starts with H_FORMAT 2C and the program, and has no field the 2C format dropped', () => {
    const h = readDbf(files.thexport)
    expect(h.fields.map((f) => f.name)).toEqual([
      'H_FORMAT', 'H_PROGRAM', 'H_EVENT_ID', 'H_NAME', 'H_TOT_SECT', 'H_BEG_DATE', 'H_END_DATE', 'H_AFF_ID', 'H_CITY',
      'H_STATE', 'H_ZIPCODE', 'H_COUNTRY', 'H_SENDCROS', 'H_CTD_ID', 'H_ATD_ID', 'H_OTHER_TD',
    ])
    expect(h.fields.map((f) => f.name)).not.toContain('H_RECVD')
    expect(h.fields.map((f) => f.name)).not.toContain('H_SCHOLAST')
    expect(PROGRAM_NAME.length).toBeLessThanOrEqual(10)
    expect(h.rows).toHaveLength(1)
    expect(h.rows[0]).toMatchObject({
      H_FORMAT: '2C', H_PROGRAM: PROGRAM_NAME, H_NAME: 'Sample Winter Open', H_TOT_SECT: '1', H_BEG_DATE: '20261017',
      H_END_DATE: '20261018', H_AFF_ID: 'A6012345', H_COUNTRY: 'USA', H_SENDCROS: 'N', H_CTD_ID: '87654321',
      H_ATD_ID: '', H_OTHER_TD: '11112222,33334444',
    })
  })

  it('writes H_TOT_SECT left-justified', () => {
    expect(readDbfRaw(files.thexport).rows[0].H_TOT_SECT).toBe('1 ')
  })
})

describe('the section file (TSEXPORT)', () => {
  const files = buildUploadFiles(report, settings, TODAY)

  it('puts S_TIMECTL right after S_R_SYSTEM, and S_SCH_LVL, S_GR_PRIX and S_GP_PTS right after S_END_DATE', () => {
    const names = readDbf(files.tsexport).fields.map((f) => f.name)
    expect(names.indexOf('S_TIMECTL')).toBe(names.indexOf('S_R_SYSTEM') + 1)
    const end = names.indexOf('S_END_DATE')
    expect(names.slice(end + 1, end + 4)).toEqual(['S_SCH_LVL', 'S_GR_PRIX', 'S_GP_PTS'])
    expect(names).not.toContain('S_TIME_CTL')
    expect(names).not.toContain('S_SENDCROS')
  })

  it('fills each section in, left-justified', () => {
    const s = readDbf(files.tsexport)
    expect(s.rows[0]).toMatchObject({
      S_SEC_NUM: '1', S_SEC_NAME: 'Open', S_R_SYSTEM: 'R', S_TIMECTL: 'G/90;d5', S_TOT_RNDS: '3', S_LST_PAIR: '3',
      S_SCH_LVL: 'N', S_GR_PRIX: 'N', S_GP_PTS: '0',
    })
    const raw = readDbfRaw(files.tsexport).rows[0]
    expect(raw.S_SEC_NUM).toBe('1 ')
    expect(raw.S_GP_PTS).toBe('0  ')
    expect(raw.S_TOT_RNDS).toBe('3 ')
    expect(raw.S_LST_PAIR).toBe('3   ')
  })

  it('writes the time control and players set for the section, and derives the rating system from it', () => {
    const s = readDbf(buildUploadFiles(report, { ...settings, sections: { Open: { timeControl: 'game in 25, 5 second delay', players: 'P' } } }, TODAY).tsexport)
    expect(s.rows[0]).toMatchObject({ S_TIMECTL: 'G/25;d5', S_R_SYSTEM: 'D', S_SCH_LVL: 'P' })
  })
})

describe('the player file (TDEXPORT)', () => {
  const files = buildUploadFiles(report, settings, TODAY)
  const d = readDbf(files.tdexport)
  const raw = readDbfRaw(files.tdexport)

  it('has no D_REC_SEQ and one round field per round', () => {
    expect(d.fields.map((f) => f.name)).not.toContain('D_REC_SEQ')
    expect(d.fields.filter((f) => f.name.startsWith('D_RND'))).toHaveLength(3)
  })

  it('writes players the way US Chess lists them, with left-justified numbers', () => {
    expect(d.rows[0]).toMatchObject({ D_MEM_ID: '12345678', D_NAME: 'ONE, PLAYER', D_RATING: '1900' })
    expect(d.rows[1].D_NAME).toBe('TWO JR, PLAYER')
    expect(raw.rows[0].D_SEC_NUM).toBe('1 ')
    expect(raw.rows[0].D_PAIR_NUM).toBe('1   ')
    expect(raw.rows[2].D_RATING).toBe('0   ')
  })

  it('writes a played round as result, opponent and color, and every other round with opponent 0 and no color', () => {
    expect(raw.rows[0]).toMatchObject({ D_RND01: 'W   3W ', D_RND02: 'D   2B ', D_RND03: 'B   0  ' })
    expect(raw.rows[1]).toMatchObject({ D_RND01: 'H   0  ', D_RND02: 'D   1W ', D_RND03: 'X   0  ' })
    expect(raw.rows[2]).toMatchObject({ D_RND01: 'L   1B ', D_RND02: 'U   0  ', D_RND03: 'F   0  ' })
    for (const row of raw.rows) {
      for (const [name, value] of Object.entries(row)) {
        if (!name.startsWith('D_RND') || 'WLD'.includes(value[0])) continue
        expect(value.slice(1), `${name} ${value}`).toBe('   0  ')
      }
    }
  })

  it('writes each player\'s own state, and leaves it blank when there is none', () => {
    expect(raw.rows.map((r) => r.D_STATE)).toEqual(['LA', 'TX', '  '])
    // Never the event's state from the settings.
    const elsewhere = readDbfRaw(buildUploadFiles(report, { ...settings, state: 'MS' }, TODAY).tdexport)
    expect(elsewhere.rows.map((r) => r.D_STATE)).toEqual(['LA', 'TX', '  '])
  })

  it('writes a two-digit pairing number left-justified', () => {
    const big: ApiRatingReport = { ...report, sections: [{ ...report.sections[0], players: [{ ...report.sections[0].players[0], pairingNum: 12 }] }] }
    expect(readDbfRaw(buildUploadFiles(big, settings, TODAY).tdexport).rows[0].D_PAIR_NUM).toBe('12  ')
  })

  it('writes a round with no entry as unplayed', () => {
    const short: ApiRatingReport = { ...report, sections: [{ ...report.sections[0], players: [{ ...report.sections[0].players[0], rounds: [] }] }] }
    expect(readDbfRaw(buildUploadFiles(short, settings, TODAY).tdexport).rows[0].D_RND02).toBe('U   0  ')
  })
})

describe('no numeric field anywhere', () => {
  it('every field of the three files is C or D', () => {
    const files = buildUploadFiles(report, settings, TODAY)
    for (const bytes of [files.thexport, files.tsexport, files.tdexport]) {
      for (const f of readDbf(bytes).fields) expect(['C', 'D'], f.name).toContain(f.type)
    }
  })
})

describe('rounds past 20', () => {
  it('writes 25 rounds, to D_RND25', () => {
    const long = longReport(25)
    const s: UploadSettings = { ...defaultSettings(long), affiliateId: 'A6012345' }
    expect(settingsProblems(s, long)).toEqual([])
    const d = readDbfRaw(buildUploadFiles(long, s, TODAY).tdexport)
    expect(d.fields.at(-1)?.name).toBe('D_RND25')
    expect(d.rows[0].D_RND25).toBe('D   2W ')
    expect(readDbf(buildUploadFiles(long, s, TODAY).tsexport).rows[0].S_TOT_RNDS).toBe('25')
  })

  it('33 rounds is a problem that stops the files, never cut short', () => {
    const long = longReport(33)
    const s: UploadSettings = { ...defaultSettings(long), affiliateId: 'A6012345' }
    expect(settingsProblems(s, long)).toEqual(['This event has 33 rounds. US Chess takes at most 32 rounds in one upload.'])
    expect(() => buildUploadFiles(long, s, TODAY)).toThrow('at most 32 rounds')
  })
})

describe('the same inputs give the same bytes', () => {
  it('two builds on the same date are identical, and the zip of them too', () => {
    const a = buildUploadFiles(report, settings, new Date(2026, 9, 20))
    const b = buildUploadFiles(report, settings, new Date(2026, 9, 20))
    expect(b).toEqual(a)
    const zip = (f: typeof a) => zipFiles([
      { name: 'THEXPORT.DBF', data: f.thexport }, { name: 'TSEXPORT.DBF', data: f.tsexport }, { name: 'TDEXPORT.DBF', data: f.tdexport },
    ])
    expect(zip(b)).toEqual(zip(a))
  })
})

describe('the settings', () => {
  it('fills in sensible defaults and checks what is missing', () => {
    expect(defaultSettings(report)).toMatchObject({
      chiefTdId: '87654321', city: 'Kenner', state: 'LA', zip: '70065', otherTdIds: '',
      sections: { Open: { timeControl: 'G/90;d5', players: 'N' } },
    })
    expect(settingsProblems(defaultSettings(report), report)).toEqual(['Affiliate ID: a letter and 7 digits, like A1234567.'])
    expect(settingsProblems(settings, report)).toEqual([])
  })

  it('takes a section\'s own time control before the event\'s, and makes a grade-limited section scholastic', () => {
    const own: ApiRatingReport = { ...report, sections: [{ ...report.sections[0], timeControl: 'G/30+5', gradeMax: 5 }] }
    expect(defaultSettings(own).sections.Open).toEqual({ timeControl: 'G/30+5', players: 'S' })
  })

  it('keeps an unreadable time control as typed, and says so', () => {
    const odd: ApiRatingReport = { ...report, tournament: { ...report.tournament, timeControl: 'Slow' } }
    const s = { ...defaultSettings(odd), affiliateId: 'A6012345' }
    expect(s.sections.Open.timeControl).toBe('Slow')
    expect(settingsProblems(s, odd)).toEqual([
      'Open: the time control "Slow" cannot be read. Write it like G/90;d5 (90 minutes each, with a 5 second delay) or G/60+30 (60 minutes each, plus 30 seconds a move).',
    ])
    expect(settingsProblems({ ...s, sections: { Open: { timeControl: ' ', players: 'N' } } }, odd)).toEqual([
      'Open: the time control is blank. Write it like G/90;d5 (90 minutes each, with a 5 second delay).',
    ])
  })

  it('checks every ID and the place', () => {
    const bad: UploadSettings = {
      ...settings, affiliateId: '12', chiefTdId: '123', assistantTdId: '99', otherTdIds: '11112222, 3333', city: ' ', state: 'Louisiana', zip: '',
    }
    expect(settingsProblems(bad, report)).toEqual([
      'Affiliate ID: a letter and 7 digits, like A1234567.',
      "Chief TD's US Chess ID: 8 digits.",
      "Assistant TD's US Chess ID: 8 digits, or leave it blank.",
      "Other assistant TDs' US Chess IDs: 8 digits each, separated by commas, or leave it blank.",
      'City: fill it in.',
      'State: two letters, like LA.',
      'ZIP: 5 digits, like 70065.',
    ])
    expect(settingsProblems({ ...settings, otherTdIds: '11112222;33334444' }, report)).toHaveLength(1)
  })

  it('loads settings saved before the 2C format without errors', () => {
    const old = {
      affiliateId: 'A6012345', chiefTdId: '87654321', assistantTdId: '', city: 'Kenner', state: 'LA', zip: '70065',
      scholastic: true, sections: { Open: { ratingSystem: 'Q', sendCrosstable: 'T' } },
    }
    const s = defaultSettings(withSettings(old))
    expect(s).toEqual({
      affiliateId: 'A6012345', chiefTdId: '87654321', assistantTdId: '', otherTdIds: '', city: 'Kenner', state: 'LA', zip: '70065',
      sections: { Open: { timeControl: 'G/90;d5', players: 'S' } },
    })
    expect(settingsProblems(s, report)).toEqual([])
    expect(() => buildUploadFiles(report, s, TODAY)).not.toThrow()
    expect(defaultSettings(withSettings({ ...old, scholastic: false })).sections.Open.players).toBe('N')
  })

  it('loads settings of the wrong shape as if none were saved', () => {
    for (const saved of ['text', 42, [1, 2], { sections: 'none', city: 7 }]) {
      expect(defaultSettings(withSettings(saved))).toMatchObject({ affiliateId: '', city: 'Kenner', sections: { Open: { timeControl: 'G/90;d5', players: 'N' } } })
    }
  })

  it('keeps what the director saved for a section', () => {
    const saved = { ...settings, sections: { Open: { timeControl: 'G/60+30', players: 'J' } } }
    expect(defaultSettings(withSettings(saved)).sections.Open).toEqual({ timeControl: 'G/60+30', players: 'J' })
  })
})

describe('warnings', () => {
  it('passes the server\'s warnings on, and adds names the files shorten', () => {
    const long: ApiRatingReport = {
      ...report,
      tournament: { ...report.tournament, name: 'Sample Winter Open and Scholastic Festival' },
      sections: [{ ...report.sections[0], name: 'Open Section for Every Rating Level' }],
      warnings: ['The event ends on Sun, Oct 18, 2026. US Chess rates it only after it ends, but a trial upload now is fine.'],
    }
    expect(uploadWarnings(long)).toEqual([
      'The event ends on Sun, Oct 18, 2026. US Chess rates it only after it ends, but a trial upload now is fine.',
      'The event name is longer than 35 characters, so the files shorten it to "Sample Winter Open and Scholastic F".',
      'The section name "Open Section for Every Rating Level" is longer than 30 characters, so the files shorten it to "Open Section for Every Rating".',
    ])
    expect(uploadWarnings(report)).toEqual([])
  })
})

describe('the helpers', () => {
  it('writes rounds as result, opponent and color', () => {
    expect(roundCell('W', 12, 'B')).toBe('W  12B ')
    expect(roundCell('H', null, null)).toBe('H   0  ')
  })

  it('reads the rating system from the time control', () => {
    expect(ratingSystemFor('G/90;d5')).toBe('R')
    expect(ratingSystemFor('G/45;d5')).toBe('D')
    expect(ratingSystemFor('G/30+10')).toBe('D')
    expect(ratingSystemFor('G/15+5')).toBe('Q')
    expect(ratingSystemFor('G/5+2')).toBe('B')
    expect(ratingSystemFor('40/90, SD/30;d5')).toBe('R')
    expect(ratingSystemFor('Game in 60, 5 second delay')).toBe('D')
    expect(ratingSystemFor('G/60;d0')).toBe('D')
  })

  it('names players the way US Chess lists them', () => {
    expect(uschessName('Sample Ann Player')).toBe('PLAYER, SAMPLE ANN')
    expect(uschessName('Mononym')).toBe('MONONYM')
  })

  it('zips the three files into one download', () => {
    const files = buildUploadFiles(report, settings, TODAY)
    const zip = zipFiles([{ name: 'THEXPORT.DBF', data: files.thexport }])
    expect([zip[0], zip[1], zip[2], zip[3]]).toEqual([0x50, 0x4b, 0x03, 0x04])
  })
})
