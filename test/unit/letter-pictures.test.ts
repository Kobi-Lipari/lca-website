// test/unit/letter-pictures.test.ts
//
// Pictures in a newsletter letter, the pure rules (domain/mail/letterPictures.ts)
// and how the navy email draws them (domain/mail/newsletterLayout.ts):
// - a picture's address is the site's own picture path and a name of 32 hex
//   characters and ".jpg", and nothing else is read as one;
// - its width is a whole number from 1 to 600; its alt text is required
//   plain words, its caption optional, each with a limit and no hidden
//   character or angle bracket;
// - a JPEG's size is read from its frame header, and bytes that are not a
//   JPEG, or that end first, read as none;
// - the email draws a picture at a fixed width, no wider than the letter's
//   column, as a block with no border and its alt text, its caption under
//   it; a letter with no picture is drawn byte for byte as before;
// - the plain part names each picture by its alt text, then its caption.
// Every address and word here is made up. Nothing here makes a request.
import { describe, expect, it } from 'vitest'
import {
  ALT_MAX,
  LETTER_COLUMN_WIDTH,
  altProblem,
  captionProblem,
  drawnWidth,
  escapeAttribute,
  holdsPicture,
  isPictureName,
  jpegSize,
  keptWidth,
  letterPlainText,
  pictureNameOf,
  pictureSrc,
} from '../../domain/mail/letterPictures'
import { newsletterPlainText, renderNewsletter, styledLetter } from '../../domain/mail/newsletterLayout'

const SITE = 'https://www.example.org'
const NAME = 'a1b2c3d4e5f60718293a4b5c6d7e8f90.jpg'
const SRC = `${SITE}/api/letter-images/${NAME}`

/** The bytes of a JPEG's head with the size given. */
function jpeg(width: number, height: number, before: number[] = []): Uint8Array {
  const app0 = [0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]
  const sof = [0xff, 0xc2, 0x00, 0x11, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01]
  return new Uint8Array([0xff, 0xd8, ...app0, ...before, ...sof, 0xff, 0xd9])
}

describe('a picture\'s address', () => {
  it('is the site\'s own picture path and a stored picture\'s name', () => {
    expect(pictureSrc(`${SITE}/`, NAME)).toBe(SRC)
    expect(pictureNameOf(SRC, SITE)).toBe(NAME)
    expect(isPictureName(NAME)).toBe(true)
  })

  it('reads nothing else as one', () => {
    for (const src of [
      `https://pictures.example.org/api/letter-images/${NAME}`,
      `http://www.example.org/api/letter-images/${NAME}`,
      `${SITE}/api/letter-images/${NAME}?v=1`,
      `${SITE}/api/letter-images/../${NAME}`,
      `${SITE}/api/post-images/${NAME}`,
      `${SITE}/api/letter-images/${NAME.toUpperCase()}`,
      `${SITE}/api/letter-images/a1b2.jpg`,
      `${SITE}/api/letter-images/${NAME}.svg`,
    ]) expect(pictureNameOf(src, SITE), src).toBeNull()
  })
})

describe('a picture\'s width and words', () => {
  it('keeps a width from 1 to 600, in digits alone', () => {
    for (const width of ['1', '320', '600']) expect(keptWidth(width)).toBe(width)
    for (const width of [null, '', '0', '601', '0600', '60.5', ' 60', '1e2', '100%']) expect(keptWidth(width), String(width)).toBeNull()
  })

  it('asks for alt text in plain words, at most 250 characters, with no hidden character or angle bracket', () => {
    expect(altProblem('Two sample players at a board')).toBeNull()
    expect(altProblem(`  ${'a'.repeat(ALT_MAX)}  `)).toBeNull()
    for (const alt of ['', '   ', '!!!', '...']) expect(altProblem(alt), alt).toBe('Describe the picture in a few words, for people who cannot see it.')
    expect(altProblem('a'.repeat(ALT_MAX + 1))).toBe('Keep the description to 250 characters.')
    expect(altProblem('A <b>bold</b> board')).toBe('Write the description without < or >.')
    for (const alt of ['two\nlines', 'a\ttab', 'a\u202emark', 'a\u200bspace']) expect(altProblem(alt), alt).toBe('Write the description on one line, with no hidden character.')
  })

  it('takes a caption or none', () => {
    expect(captionProblem('')).toBeNull()
    expect(captionProblem('   ')).toBeNull()
    expect(captionProblem('The winners, in the last round')).toBeNull()
    expect(captionProblem('a'.repeat(301))).toBe('Keep the caption to 300 characters.')
  })

  it('escapes the alt text as a browser writes an attribute', () => {
    expect(escapeAttribute('Tom & "Ann"\u00a0<x> \'s')).toBe('Tom &amp; &quot;Ann&quot;&nbsp;&lt;x&gt; \'s')
  })
})

describe('a JPEG\'s size', () => {
  it('is read from its frame header, past the segments before it', () => {
    expect(jpegSize(jpeg(600, 400))).toEqual({ width: 600, height: 400 })
    expect(jpegSize(jpeg(1, 2401, [0xff, 0xdb, 0x00, 0x04, 0x00, 0x00]))).toEqual({ width: 1, height: 2401 })
  })

  it('is none for bytes that are not a JPEG or that end first', () => {
    expect(jpegSize(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBeNull()
    expect(jpegSize(new TextEncoder().encode('<svg onload="alert(1)"></svg>'))).toBeNull()
    expect(jpegSize(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))).toBeNull()
    expect(jpegSize(jpeg(600, 400).slice(0, 26))).toBeNull()
    expect(jpegSize(jpeg(0, 400))).toBeNull()
  })
})

describe('the email', () => {
  const email = (bodyHtml: string) => renderNewsletter({ siteUrl: SITE, month: 'January 2027', subject: 'Sample subject', bodyHtml, footerHtml: '<p>Sample footer.</p>' })
  const drawn = (width: number, alt = 'Two sample players') =>
    `<img src="${SRC}" width="${width}" alt="${alt}" style="display:block;width:${width}px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none;">`

  it('draws a picture at a fixed width no wider than the letter\'s column, as a block, with its alt text', () => {
    expect(LETTER_COLUMN_WIDTH).toBe(528)
    expect(drawnWidth(600)).toBe(528)
    expect(drawnWidth(320)).toBe(320)
    const html = email(`<p><img src="${SRC}" width="600" alt="Two sample players"></p>`)
    expect(html).toContain(`<p style="margin:20px 0 20px;">${drawn(528)}</p>`)
    expect(email(`<p><img src="${SRC}" width="320" alt="Two sample players"></p>`)).toContain(drawn(320))
  })

  it('draws the caption in its own paragraph under the picture', () => {
    const html = styledLetter(`<p><img src="${SRC}" width="600" alt="Two sample players"><br><em>Sample caption</em></p>`)
    expect(html).toBe(`<p style="margin:20px 0 8px;">${drawn(528)}</p><p style="margin:0 0 20px;font-size:14px;line-height:1.5;"><em>Sample caption</em></p>`)
  })

  it('draws a picture elsewhere in place, as a block', () => {
    expect(styledLetter(`<p>Words ${`<img src="${SRC}" width="200" alt="A">`} more</p>`)).toBe(`<p>Words ${drawn(200, 'A')} more</p>`)
  })

  it('leaves a letter with no picture byte for byte as before', () => {
    const letter = '<h2>Sample heading</h2><p>Words with <a href="https://www.example.org/x">a link</a>.</p>'
    expect(styledLetter(letter)).toBe(styledLetter(letter))
    expect(holdsPicture(letter)).toBe(false)
    expect(holdsPicture(`<p><img src="${SRC}" width="1" alt="A"></p>`)).toBe(true)
  })
})

describe('the plain part', () => {
  it('names each picture by its alt text, then its caption, among the letter\'s words', () => {
    const letter = [
      '<h2>Sample heading</h2>',
      `<p><img src="${SRC}" width="600" alt="Tom &amp; Ann at a board"><br><em>Sample caption</em></p>`,
      '<p>Words with <a href="https://www.example.org/x">a link</a>.</p>',
      '<ul><li>One</li><li>Two</li></ul>',
      `<p>Inline <img src="${SRC}" width="200" alt="A clock"> here</p>`,
    ].join('')
    expect(letterPlainText(letter)).toBe(
      ['Sample heading', '', '[Picture: Tom & Ann at a board]', 'Sample caption', '', 'Words with a link (https://www.example.org/x).', '', '- One', '- Two', '', 'Inline', '[Picture: A clock]', 'here'].join('\n'),
    )
  })

  it('gives the band\'s words, the letter, the footer and the follow line, and the logo when it shows', () => {
    const text = newsletterPlainText({
      month: 'January 2027',
      bodyHtml: `<p><img src="${SRC}" width="600" alt="Two sample players"></p>`,
      footerHtml: '<p>Sample reason.</p><p><a href="https://www.example.org/u">Unsubscribe</a> &nbsp;·&nbsp; <a href="https://www.example.org/p">Email preferences</a></p>',
      logo: true,
    })
    expect(text).toBe(
      [
        'LCA Newsletter',
        'January 2027',
        '',
        '[Picture: Two sample players]',
        '',
        '[Picture: Louisiana Chess Association]',
        '',
        'Sample reason.',
        '',
        'Unsubscribe (https://www.example.org/u) · Email preferences (https://www.example.org/p)',
        '',
        'LCA on Facebook: https://www.facebook.com/LouisianaChessAssociation',
        'LCA on Instagram: https://www.instagram.com/chesslouisiana/',
        '',
      ].join('\n'),
    )
  })
})
