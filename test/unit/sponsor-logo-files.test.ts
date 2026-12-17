// What the sponsor logo checks (domain/settings/sponsorLogo.ts) make of each file: the type and size are read from the
// bytes, never from a name, and each way of being refused has its words. The files are made up (test/shared/logoFiles.ts).
import { describe, expect, it } from 'vitest'
import {
  LOGO_MAX_BYTES, LOGO_MAX_WIDTH, LOGO_MIN_WIDTH, LOGO_WORDS, logoProblem, ownLogoKey, sniffLogo,
} from '../../domain/settings/sponsorLogo'
import { cleanSponsor } from '../../domain/settings/sponsors'
import { fakeGif, fakeJpeg, fakePng, fakeSvg, fakeWebp, fakeWebpExtended, fakeWebpLossless, notAPicture, padded } from '../shared/logoFiles'

describe('reading a picture from its bytes', () => {
  it.each([
    ['a PNG', fakePng(400, 150), 'png', 400, 150],
    ['a JPEG', fakeJpeg(500, 300), 'jpeg', 500, 300],
    ['a lossy WebP', fakeWebp(320, 200), 'webp', 320, 200],
    ['a lossless WebP', fakeWebpLossless(600, 150), 'webp', 600, 150],
    ['an extended WebP', fakeWebpExtended(250, 250), 'webp', 250, 250],
  ] as const)('tells %s and its size', (_what, file, type, width, height) => {
    expect(sniffLogo(file)).toEqual({ type, width, height })
  })

  it('skips the other segments of a JPEG to find its size, and does not take a table marker for it', () => {
    const jpeg = fakeJpeg(480, 240)
    // A start-of-table segment (FFC4) before the frame header must not be read as the frame.
    const withTable = Uint8Array.from([0xff, 0xd8, 0xff, 0xc4, 0x00, 0x04, 0, 0, ...jpeg.slice(2)])
    expect(sniffLogo(withTable)).toEqual({ type: 'jpeg', width: 480, height: 240 })
  })

  it.each([
    ['an SVG', fakeSvg()],
    ['a GIF', fakeGif()],
    ['a text file', notAPicture()],
    ['no bytes at all', new Uint8Array(0)],
    ['a PNG cut off after its signature', fakePng(400, 150).slice(0, 12)],
    ['a RIFF file that is not WebP', Uint8Array.from([...new TextEncoder().encode('RIFF'), 0, 0, 0, 0, ...new TextEncoder().encode('WAVEfmt '), ...new Array(20).fill(0)])],
  ])('does not take %s for a picture', (_what, file) => {
    expect(sniffLogo(file)).toBeNull()
  })

  it('does not take a picture of no width or height for one', () => {
    expect(sniffLogo(fakePng(0, 100))).toBeNull()
    expect(sniffLogo(fakePng(100, 0))).toBeNull()
  })
})

describe('what may be stored', () => {
  it('lets through each kind from 200 to 600 pixels wide, and the limits themselves', () => {
    for (const file of [fakePng(400, 150), fakeJpeg(400, 150), fakeWebp(400, 150), fakePng(LOGO_MIN_WIDTH, 50), fakePng(LOGO_MAX_WIDTH, 50)]) expect(logoProblem(file)).toBeNull()
    expect(logoProblem(padded(fakePng(400, 150), LOGO_MAX_BYTES))).toBeNull() // exactly 2 MB
  })

  it('refuses in words: empty, wrong kind, too big, too small, too wide', () => {
    expect(logoProblem(new Uint8Array(0))).toBe(LOGO_WORDS.empty)
    expect(logoProblem(fakeSvg())).toBe(LOGO_WORDS.type)
    expect(logoProblem(notAPicture())).toBe(LOGO_WORDS.type)
    expect(logoProblem(padded(fakePng(400, 150), LOGO_MAX_BYTES + 1))).toBe(LOGO_WORDS.big)
    expect(logoProblem(fakePng(199, 300))).toBe('That picture is only 199 pixels wide. Choose one at least 200 pixels wide.')
    expect(logoProblem(fakePng(601, 300))).toBe(LOGO_WORDS.wide)
  })

  it('says the size before the kind of a file that is too big, and writes no dash in its words', () => {
    expect(logoProblem(padded(fakeSvg(), LOGO_MAX_BYTES + 1))).toBe(LOGO_WORDS.big)
    for (const words of [LOGO_WORDS.empty, LOGO_WORDS.type, LOGO_WORDS.big, LOGO_WORDS.wide, LOGO_WORDS.broken, LOGO_WORDS.tooMany, LOGO_WORDS.small(10)]) {
      expect(words).not.toMatch(/[‒-―]/)
    }
  })
})

describe("the site's own address for a stored picture", () => {
  const id = 'a'.repeat(32)
  it.each([
    [`/api/sponsor-logos/${id}.png`, `sponsors/${id}.png`],
    [`/api/sponsor-logos/${id}.jpg`, `sponsors/${id}.jpg`],
    [`/api/sponsor-logos/${id}.webp`, `sponsors/${id}.webp`],
  ])('reads the key of %s', (logo, key) => expect(ownLogoKey(logo)).toBe(key))

  it.each([
    `/api/sponsor-logos/${id}.svg`, `/api/sponsor-logos/${id}.gif`, `/api/sponsor-logos/${'a'.repeat(31)}.png`, `/api/sponsor-logos/${id.toUpperCase()}.png`,
    `/api/sponsor-logos/../${id}.png`, `/api/sponsor-logos/${id}.png?x=1`, `https://example.org/api/sponsor-logos/${id}.png`, `/api/clubs/${id}/logo`, '',
  ])('does not take %s for one', (logo) => expect(ownLogoKey(logo)).toBeNull())

  it('lets a sponsor use its own address as the logo, and still refuses a path that is not one of ours', () => {
    const sponsor = { name: 'Sample Sponsor', link: 'https://example.org/a', message: '', label: '', activeFrom: '', activeUntil: '', order: 1 }
    expect(cleanSponsor({ ...sponsor, logo: `/api/sponsor-logos/${id}.png` }, 1).value?.logo).toBe(`/api/sponsor-logos/${id}.png`)
    expect(cleanSponsor({ ...sponsor, logo: '/api/clubs/x/logo' }, 1).error).toMatch(/^Sponsor 1: the logo address /)
    expect(cleanSponsor({ ...sponsor, logo: `/api/sponsor-logos/${id}.svg` }, 1).value).toBeNull()
    expect(cleanSponsor({ ...sponsor, logo: 'http://example.org/a.png' }, 1).value).toBeNull()
  })
})
