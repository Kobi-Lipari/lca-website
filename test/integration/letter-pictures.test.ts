// test/integration/letter-pictures.test.ts
//
// Pictures in a newsletter letter, through the real handlers, on the D1
// database and the CLUB_LOGOS bucket every integration test builds. The
// switches are read through getters on the mocked
// functions/utils/mail/switches. Nothing here reaches an outside service.
// - The upload, POST /api/admin/mail/newsletter/picture: 404 to everyone
//   while MAIL_PICTURES_ON is unset, with nothing stored; then the newsletter
//   writers' guard; then its checks, each in words and with nothing stored: a
//   type that is not a JPEG, an empty body, over 1 MB, bytes that are not a
//   JPEG, wider than 600 or taller than 2,400 pixels; a picture it takes is
//   kept under a new random name and answered with its address on the site.
// - The picture served from the site's own address, GET
//   /api/letter-images/[name], with its type and a year's cache; any other
//   name 404, whatever the switch says.
// - A letter's save keeps a picture from the site only while the switch is
//   set; an off-site picture is never kept.
// - The test of a letter that holds a picture draws it, fixed and as a block,
//   and carries a plain part that names it by its alt text; a letter with no
//   picture carries no plain part, as before.
// Every name, address and word here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pictureSrc } from '../../domain/mail/letterPictures'
import { onRequestPut as issuePut } from '../../functions/api/admin/mail/newsletter/issue'
import { onRequestPost as picturePost } from '../../functions/api/admin/mail/newsletter/picture'
import { onRequestPost as testPost } from '../../functions/api/admin/mail/newsletter/test'
import { onRequestGet as pictureGet } from '../../functions/api/letter-images/[name]'
import { PICTURE_PROBLEMS } from '../../functions/utils/mail/pictures'
import { resolveSiteUrl } from '../../functions/utils/site'
import type { Env } from '../../functions/types'
import { MEDIA_MANAGER_SEAT } from '../../functions/utils/admin/mediaManager'
import { seedMember, seedSeat } from './factories'
import { emailOutbox, invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ picturesOn: true, pageOn: true, listsOn: true, sender: 'ses', plan: 'paid', complaintStops: true }))
vi.mock('../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_PICTURES_ON() {
      return flags.picturesOn
    },
    get MAIL_PAGE_ON() {
      return flags.pageOn
    },
    get MAIL_LISTS_ON() {
      return flags.listsOn
    },
    get MAIL_SENDER() {
      return flags.sender
    },
    get WORKERS_PLAN() {
      return flags.plan
    },
    get COMPLAINT_STOPS_OTHER_SENDERS() {
      return flags.complaintStops
    },
  }
})

const SITE = resolveSiteUrl(env as unknown as Env)
const MONTH = 'January 2027'
const SUBJECT = 'Sample picture subject'
const NAME = 'a1b2c3d4e5f60718293a4b5c6d7e8f90.jpg'

let seq = 0
const address = (name: string) => `${name}-${++seq}@pictures.test.lca`

/** The bytes of a JPEG's head with the size given: enough for the server to read, as it reads no more. */
function jpeg(width: number, height: number, pad = 0): Uint8Array {
  const app0 = [0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]
  const sof = [0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01]
  return new Uint8Array([0xff, 0xd8, ...app0, ...sof, ...new Array<number>(pad).fill(0), 0xff, 0xd9])
}

const upload = (as: string | undefined, body: Uint8Array, type = 'image/jpeg') =>
  invoke(picturePost, { method: 'POST', ...(as ? { as } : {}), path: '/api/admin/mail/newsletter/picture', headers: { 'Content-Type': type }, rawBody: body as unknown as string })

const stored = async () => (await env.CLUB_LOGOS.list({ prefix: 'letters/' })).objects.map((o) => o.key)

async function people() {
  const admin = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: address('one') })
  const member = await seedMember({ fullName: 'Player Two', email: address('two') })
  return { admin, member }
}

beforeEach(async () => {
  resetHarness()
  Object.assign(flags, { picturesOn: true, pageOn: true, listsOn: true, sender: 'ses', plan: 'paid', complaintStops: true })
  for (const table of ['newsletter_issues', 'mail_contacts']) await env.DB.prepare(`DELETE FROM ${table}`).run()
  for (const key of await stored()) await env.CLUB_LOGOS.delete(key)
})

describe('the upload', () => {
  it('answers 404 to everyone while pictures are switched off, and stores nothing', async () => {
    flags.picturesOn = false
    const { admin } = await people()
    for (const as of [admin, undefined]) {
      const res = await upload(as, jpeg(600, 400))
      expect(res.status).toBe(404)
      expect(await res.json()).toEqual({ error: 'Not found' })
    }
    expect(await stored()).toEqual([])
  })

  it('lets in the newsletter\'s writers alone: no sign-in 401, a member 403, and nothing stored; the Media manager seat\'s holder passes', async () => {
    const { member } = await people()
    expect((await upload(undefined, jpeg(600, 400))).status).toBe(401)
    expect((await upload(member, jpeg(600, 400))).status).toBe(403)
    expect(await stored()).toEqual([])
    const holder = await seedMember({ fullName: 'Player Three', role: 'lca_observer', email: address('three') })
    await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [holder])
    expect((await upload(holder, jpeg(600, 400))).status).toBe(200)
    expect(await stored()).toHaveLength(1)
  })

  it('refuses in words, storing nothing: a type that is not a JPEG, an empty body, over 1 MB, bytes that are not a JPEG, too wide, too tall', async () => {
    const { admin } = await people()
    const cases: [Uint8Array, string, keyof typeof PICTURE_PROBLEMS][] = [
      [jpeg(600, 400), 'image/png', 'notJpeg'],
      [jpeg(600, 400), 'image/webp', 'notJpeg'],
      [jpeg(600, 400), 'text/html', 'notJpeg'],
      [new Uint8Array(0), 'image/jpeg', 'empty'],
      [jpeg(600, 400, 1024 * 1024), 'image/jpeg', 'tooLarge'],
      [new TextEncoder().encode('<svg onload="alert(1)"></svg>'), 'image/jpeg', 'notJpeg'],
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'image/jpeg', 'notJpeg'],
      [new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), 'image/jpeg', 'notJpeg'],
      [jpeg(601, 400), 'image/jpeg', 'tooWide'],
      [jpeg(600, 2401), 'image/jpeg', 'tooTall'],
    ]
    for (const [body, type, problem] of cases) {
      const res = await upload(admin, body, type)
      expect(res.status, problem).toBe(PICTURE_PROBLEMS[problem].status)
      expect(await res.json(), problem).toEqual({ error: PICTURE_PROBLEMS[problem].error })
    }
    expect(PICTURE_PROBLEMS.tooWide.error).toBe('This picture is wider than 600 pixels. Choose it again so the page can shrink it.')
    expect(await stored()).toEqual([])
  })

  it('keeps a picture under a new random name and answers its address on the site, which serves it', async () => {
    const { admin } = await people()
    const first = await upload(admin, jpeg(600, 400))
    expect(first.status).toBe(200)
    const answer = await first.json<{ src: string; width: number; height: number }>()
    expect(answer).toEqual({ src: expect.stringMatching(new RegExp(`^${SITE.replace(/[.]/g, '\\.')}/api/letter-images/[0-9a-f]{32}\\.jpg$`)), width: 600, height: 400 })
    const name = answer.src.split('/').pop()!
    expect(await stored()).toEqual([`letters/${name}`])

    const second = await (await upload(admin, jpeg(320, 200))).json<{ src: string; width: number }>()
    expect(second.src).not.toBe(answer.src)
    expect(second.width).toBe(320)

    const served = await invoke(pictureGet, { params: { name }, path: `/api/letter-images/${name}` })
    expect(served.status).toBe(200)
    expect(served.response.headers.get('Content-Type')).toBe('image/jpeg')
    expect(served.response.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable')
    expect(served.response.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(new Uint8Array(await served.response.arrayBuffer())).toEqual(jpeg(600, 400))
  })
})

describe('the picture served', () => {
  it('answers 404 for a name that is not a stored picture\'s, and serves a stored one whatever the switch says', async () => {
    await env.CLUB_LOGOS.put(`letters/${NAME}`, jpeg(100, 100))
    await env.CLUB_LOGOS.put('posts/sample.jpg', jpeg(100, 100))
    for (const name of ['sample.jpg', '../posts/sample.jpg', NAME.toUpperCase(), NAME.replace('.jpg', '.png'), 'b1b2c3d4e5f60718293a4b5c6d7e8f90.jpg']) {
      const res = await invoke(pictureGet, { params: { name }, path: `/api/letter-images/${encodeURIComponent(name)}` })
      expect(res.status, name).toBe(404)
    }
    flags.picturesOn = false
    expect((await invoke(pictureGet, { params: { name: NAME }, path: `/api/letter-images/${NAME}` })).status).toBe(200)
  })
})

describe('a letter with a picture', () => {
  const picture = (src: string, alt = 'Two sample players at a board') => `<p><img src="${src}" width="600" alt="${alt}"><br><em>Sample caption words</em></p>`
  const save = async (as: string, bodyHtml: string) => {
    const res = await invoke(issuePut, { method: 'PUT', as, body: { id: null, version: 0, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml } })
    expect(res.status, JSON.stringify(await res.json())).toBe(200)
    const answer = await res.json<{ id: string; version: number }>()
    const row = await env.DB.prepare('SELECT body_html FROM newsletter_issues WHERE id = ?').bind(answer.id).first<{ body_html: string }>()
    return { ...answer, bodyHtml: row!.body_html }
  }

  it('is kept by a save while pictures are switched on, and loses the picture while they are off', async () => {
    const { admin } = await people()
    const letter = `<h2>Sample heading one</h2>${picture(pictureSrc(SITE, NAME))}<p>Example words.</p>`
    expect((await save(admin, letter)).bodyHtml).toBe(letter)
    await env.DB.prepare('DELETE FROM newsletter_issues').run()
    flags.picturesOn = false
    expect((await save(admin, letter)).bodyHtml).toBe('<h2>Sample heading one</h2><p><br><em>Sample caption words</em></p><p>Example words.</p>')
  })

  it('never keeps a picture from another site, or with an attribute of its own', async () => {
    const { admin } = await people()
    const off = await save(admin, `${picture(`https://pictures.example.org/api/letter-images/${NAME}`)}<p><img src="${pictureSrc(SITE, NAME)}" width="600" alt="Sample" onerror="alert(1)"></p>`)
    expect(off.bodyHtml).toBe(`<p><br><em>Sample caption words</em></p><p><img src="${pictureSrc(SITE, NAME)}" width="600" alt="Sample"></p>`)
  })

  it('is tested in its look, fixed and as a block, with a plain part that names the picture by its alt text', async () => {
    const { admin } = await people()
    const letter = await save(admin, `<h2>Sample heading one</h2>${picture(pictureSrc(SITE, NAME), 'Two sample players &amp; a clock')}<p>Example words.</p>`)
    const res = await invoke(testPost, { method: 'POST', as: admin, body: { issueId: letter.id, version: letter.version } })
    expect(res.status, JSON.stringify(await res.json())).toBe(200)
    const sent = emailOutbox[0]
    expect(sent.html).toContain(
      `<img src="${pictureSrc(SITE, NAME)}" width="528" alt="Two sample players &amp; a clock" style="display:block;width:528px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none;">`,
    )
    expect(sent.html).toContain('<em>Sample caption words</em>')
    expect(sent.text).toBeDefined()
    expect(sent.text).toContain('[Picture: Two sample players & a clock]\nSample caption words')
    expect(sent.text).toContain('Sample heading one')
    expect(sent.text).toContain('Example words.')
    expect(sent.text).toContain('LCA on Instagram: https://www.instagram.com/chesslouisiana/')
  })

  it('a letter with no picture is tested with no plain part, as before', async () => {
    const { admin } = await people()
    const letter = await save(admin, '<h2>Sample heading one</h2><p>Example words.</p>')
    const res = await invoke(testPost, { method: 'POST', as: admin, body: { issueId: letter.id, version: letter.version } })
    expect(res.status).toBe(200)
    expect(emailOutbox[0].text).toBeUndefined()
  })
})
