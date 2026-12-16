// test/unit/scanner-words.test.ts
//
// The new scanner's words about what is kept (WS15, "The words, with
// scanner2 on", and acceptance criterion 21). From scanner2 on a photo is
// kept for 30 days beside its game, so:
// - the photo line is the brief's sentence, word for word, and it is on the
//   page and in the How it works rail;
// - no file the new scanner draws says a photo is never stored, or is read
//   once;
// - today's page keeps its own line while scanner2 is off, since nothing
//   changes there until the switch.
// Read from the source files; nothing is drawn.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CAPTURE_WORDS, HOW_IT_WORKS, NOTHING_LEAVES, PHOTO_LINE, pagesLine, scansLeftLine } from '@/areas/scanner/captureWords'

const ROOT = join(__dirname, '../..')
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8')

/** Every file the new scanner's page draws from, with the page that chooses it. */
const NEW_SCANNER_FILES = [
  'src/pages/ScannerPage.tsx',
  'src/areas/scanner/components/NewScanner.tsx',
  'src/areas/scanner/components/CaptureStep.tsx',
  'src/areas/scanner/components/CornerCheck.tsx',
  'src/areas/scanner/components/CaptureStates.tsx',
  'src/areas/scanner/components/JobCard.tsx',
  'src/areas/scanner/components/PageStrip.tsx',
  'src/areas/scanner/captureWords.ts',
  'src/areas/scanner/capture.ts',
  'src/areas/scanner/jobPolling.ts',
  'src/areas/scanner/useCaptureDevice.ts',
  'src/areas/scanner/objectUrls.ts',
  'src/areas/scanner/api.ts',
]

describe('the photo line', () => {
  it('is the brief\'s sentence, word for word', () => {
    expect(PHOTO_LINE).toBe(
      'Nothing leaves your phone until you tap Scan this sheet. Your game is saved where only you can see it, and the photo is kept for 30 days beside it, then deleted.',
    )
    expect(PHOTO_LINE.startsWith(NOTHING_LEAVES)).toBe(true)
  })

  it('is on the page and in the How it works rail', () => {
    const states = read('src/areas/scanner/components/CaptureStates.tsx')
    const rail = states.slice(states.indexOf('export function HowItWorksRail'))
    expect(rail).toContain('{PHOTO_LINE}')
    // The signed-out rules and the empty capture carry it too, and Scan this sheet has its first sentence beside it.
    expect(states.slice(states.indexOf('export function ScanRules'), states.indexOf('export function SignedOutExplainer'))).toContain('{PHOTO_LINE}')
    expect(states.slice(states.indexOf('export function EmptyCapture'), states.indexOf('export function PageLimitLine'))).toContain('{PHOTO_LINE}')
    expect(read('src/areas/scanner/components/NewScanner.tsx')).toContain('{NOTHING_LEAVES}')
  })
})

describe('no "never stored" in the new scanner', () => {
  it.each(NEW_SCANNER_FILES)('%s says nothing of photos never stored or read once', (file) => {
    const text = read(file)
    expect(text).not.toMatch(/never (?:be )?stored/i)
    expect(text).not.toMatch(/read once/i)
    expect(text).not.toMatch(/not (?:be )?stored/i)
  })

  it('nor do its words', () => {
    const all = [...Object.values(CAPTURE_WORDS), ...HOW_IT_WORKS.flat(), PHOTO_LINE].join('\n')
    expect(all).not.toMatch(/never stored|read once/i)
    expect(all).toContain('30 days')
  })
})

describe('the words keep the site\'s plain language', () => {
  it('says US Chess, never USCF, and counts in words', () => {
    for (const file of NEW_SCANNER_FILES) expect(read(file), file).not.toMatch(/\bUSCF\b/)
    expect(scansLeftLine(17)).toBe('17 of 20 scans left today · resets at midnight')
    expect(pagesLine(2)).toBe('2 of 3 pages · each page is one scan')
    expect(CAPTURE_WORDS.pageLimit).toBe('3 of 3 pages. Scan the rest as a second game.')
    expect(CAPTURE_WORDS.dailyLimit).toBe("You've used all 20 scans for today. Reviewing and saving games already read still works.")
  })

  it('gives the chess file its plain companion the first time it is named', () => {
    const rail = HOW_IT_WORKS.map(([, body]) => body).join(' ')
    expect(rail).toContain('PGN (the standard chess game file)')
  })
})

describe('today\'s page, while scanner2 is off', () => {
  it('keeps its own line, unchanged', () => {
    expect(read('src/areas/scanner/legacy/TodayScanner.tsx')).toContain('Photos are read once and never stored. Up to 20 scans per day.')
  })
})
