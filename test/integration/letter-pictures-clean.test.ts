// test/integration/letter-pictures-clean.test.ts
//
// The letter cleaner's rule for pictures (functions/utils/mail/letterClean.ts,
// domain/mail/letterPictures.ts), in the Workers runtime whose rewriter it
// uses:
// - with no pictureOrigin, as while pictures are switched off, every picture
//   is removed, as before;
// - with the site's address, a picture is kept only when its src is exactly a
//   stored picture's address on that site, its width a whole number from 1 to
//   600 and its alt text plain words, and it is written in one form with
//   every other attribute gone: no event handler, style, srcset or other;
// - an off-site picture, another path on the site, another scheme, a
//   relative address, a data or script address, and a picture with no
//   usable width or alt are removed;
// - nothing else is new: figure, figcaption, picture and source are not kept;
// - a kept letter is in the cleaner's own form: cleaned again it is the same,
//   and with no origin it is refused or loses the picture, never kept.
// Every address and word here is made up.
import { describe, expect, it } from 'vitest'
import { cleanLetterHtml } from '../../functions/utils/mail/letterClean'

const SITE = 'https://www.example.org'
const NAME = 'a1b2c3d4e5f60718293a4b5c6d7e8f90.jpg'
const SRC = `${SITE}/api/letter-images/${NAME}`
const KEPT = `<img src="${SRC}" width="600" alt="Two sample players">`
const on = (html: string) => cleanLetterHtml(html, { pictureOrigin: SITE })

describe('switched off: no origin', () => {
  it('removes every picture, the site\'s own among them, as before', async () => {
    expect(await cleanLetterHtml(`<p>${KEPT}</p><p>Words.</p>`)).toBe('<p></p><p>Words.</p>')
    expect(await cleanLetterHtml(`<p>${KEPT}</p>`, {})).toBe('<p></p>')
    expect(await cleanLetterHtml(`<p>${KEPT}</p>`, { pictureOrigin: '' })).toBe('<p></p>')
  })
})

describe('switched on: the site\'s own pictures', () => {
  it('keeps a picture from the site in one form, and a caption after it, and is the same cleaned again', async () => {
    const letter = `<h2>Sample heading</h2><p>${KEPT}<br><em>Sample caption</em></p><p>Words.</p>`
    expect(await on(letter)).toBe(letter)
    expect(await on((await on(letter))!)).toBe(letter)
  })

  it('writes the picture in its one form: lower case, its three attributes in order, the alt text trimmed and escaped as a browser writes it', async () => {
    expect(await on(`<p><IMG ALT="  Two sample players " WIDTH="600" SRC="${SRC}"></p>`)).toBe(`<p>${KEPT}</p>`)
    expect(await on(`<p><img src="${SRC}" width="320" alt='Tom &amp; "Ann"'/></p>`)).toBe(`<p><img src="${SRC}" width="320" alt="Tom &amp; &quot;Ann&quot;"></p>`)
    expect(await on(`<p><img src="${SRC}" width="1" alt="A"></p>`)).toBe(`<p><img src="${SRC}" width="1" alt="A"></p>`)
  })

  it('drops every other attribute: event handlers, style, srcset and the rest', async () => {
    for (const extra of ['onerror="alert(1)"', 'onload="alert(1)"', 'ONERROR=alert(1)', 'style="position:fixed"', `srcset="https://pictures.example.org/x.jpg 2x"`, 'usemap="#m"', 'ismap', 'loading="lazy"', 'class="x"', 'id="x"', 'height="400"', 'data-x="1"']) {
      const out = await on(`<p><img ${extra} src="${SRC}" width="600" alt="Two sample players"></p>`)
      expect(out, extra).toBe(`<p>${KEPT}</p>`)
    }
  })

  it('removes a picture from anywhere else, or one it cannot describe', async () => {
    const elsewhere = [
      `https://pictures.example.org/api/letter-images/${NAME}`,
      `https://www.example.org.example.net/api/letter-images/${NAME}`,
      `http://www.example.org/api/letter-images/${NAME}`,
      `//www.example.org/api/letter-images/${NAME}`,
      `/api/letter-images/${NAME}`,
      `${SITE}/api/post-images/sample`,
      `${SITE}/api/letter-images/../post-images/${NAME}`,
      `${SITE}/api/letter-images/${NAME}?v=1`,
      `${SITE}/api/letter-images/${NAME}#x`,
      `${SITE}/api/letter-images/${NAME.toUpperCase()}`,
      `${SITE}/api/letter-images/${NAME.replace('.jpg', '.svg')}`,
      ` ${SRC}`,
      'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9ImFsZXJ0KDEpIj4=',
      'javascript:alert(1)',
    ]
    for (const src of elsewhere) expect(await on(`<p><img src="${src}" width="600" alt="Two sample players"></p>`), src).toBe('<p></p>')
    for (const width of ['', '0', '601', '0600', '60.5', '100%', ' 600', '-1']) expect(await on(`<p><img src="${SRC}" width="${width}" alt="A"></p>`), width).toBe('<p></p>')
    expect(await on(`<p><img src="${SRC}" alt="A"></p>`)).toBe('<p></p>')
    for (const alt of ['', '   ', '!!!', '<b>x</b>', 'x\ty', `${'a'.repeat(251)}`, '\u202eA']) expect(await on(`<p><img src="${SRC}" width="600" alt="${alt}"></p>`), alt).toBe('<p></p>')
    expect(await on(`<p><img src="${SRC}" width="600"></p>`)).toBe('<p></p>')
  })

  it('lets in nothing else new: figure, figcaption, picture and source are not kept', async () => {
    expect(await on(`<figure><picture><source srcset="https://pictures.example.org/x.jpg">${KEPT}</picture><figcaption>Sample</figcaption></figure>`)).toBe(`${KEPT}Sample`)
    expect(await on('<p><svg><image href="https://pictures.example.org/x.jpg"></image></svg>Words</p>')).toBe('<p>Words</p>')
  })

  it('is the cleaner\'s own form: a kept letter cleaned with no origin loses its picture, and with another site too', async () => {
    const letter = `<p>${KEPT}</p>`
    expect(await on(letter)).toBe(letter)
    expect(await cleanLetterHtml(letter)).toBe('<p></p>')
    expect(await cleanLetterHtml(letter, { pictureOrigin: 'https://pictures.example.org' })).toBe('<p></p>')
  })
})
