// The email address pattern and the HTML escapes, each written once in
// domain/format and imported by every place that used to carry its own copy.
//
// - The pattern accepts and refuses exactly what every old copy did, for the
//   inputs each place reads: addresses typed into the admin mail pages and the
//   newsletter's send question, a club's contact email on the editor and the
//   two club endpoints, a test address, the extra addresses of a campaign, the
//   contact of an event added by hand and a club's stored address for the
//   contact relay.
// - Each of the three escapes writes byte for byte what the copies it replaced
//   wrote, for the words each place puts into HTML: a footer's words, a map
//   pin, a club page, an email's heading and body, the newsletter, a link
//   preview's tags, the hero's preload tag, a meeting email, a mirrored post
//   and a starter letter's headings.
// - No place keeps a copy of its own, and each imports the shared one.

import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EMAIL_ADDRESS, isEmailAddress } from '../../domain/format/emailAddress'
import { escapeHtml, escapeHtmlAttribute, escapeHtmlText } from '../../domain/format/html'
import { newsletterTestRequestSchema } from '../../domain/contracts/mail'
import { validateManualEvent } from '../../domain/events/manual'
import { HERO_PICTURE_SIZES, heroPreloadTag } from '../../domain/events/heroPicture'
import { escapeHtml as layoutEscape } from '../../domain/mail/emailLayout'
import { escape as newsletterEscape } from '../../domain/mail/newsletterLayout'
import { meetingEmail } from '../../domain/meeting/email'
import { escapeHtml as clubPageEscape } from '../../functions/utils/clubs/pageHtml'
import { EMAIL_FORM } from '../../src/areas/clubs/editor'

const ROOT = resolve(__dirname, '../..')
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8')

// The copies as they were written before this change, kept here as the reference.
const OLD_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const oldFive = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
const oldMap = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!)
const oldLinkPreview = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const oldMeeting = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const oldThree = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** What each place reads as an address, as people type or store it. */
const ADDRESSES: Record<string, string[]> = {
  'typed into the mail pages': ['pat@example.org', 'PAT@EXAMPLE.ORG', 'pat.o-neil+lca@mail.example.co.uk', 'pat@example', '@example.org', 'pat@@example.org', 'pat @example.org', ''],
  'the newsletter send question': ['a@b.c', 'a@b.', 'a@.c', 'a@b..c', 'a.b@c', 'first,second@example.org', 'name;x@example.org'],
  'a club contact email': ['club@lachess.org', ' club@lachess.org', 'club@lachess.org ', 'club@lachess', 'club at lachess.org', 'club@lachess.org\n'],
  'a test address': ['me@example.org', 'me@ex ample.org', 'me@example.org.', 'me@exa\tmple.org', 'üser@exämple.org'],
  'the extra addresses of a campaign': ['x@y.z', 'x@y@z.w', 'x@y.z@w', 'x.y.z', 'x@y'],
  'an event contact': ['td@club.org', 'call 555-0100 or td@club', 'Pat (pat@club.org)', 'td@club.org'],
  'a stored club address for the relay': ['', 'relay@example.org', 'relay@example'],
}

describe('the shared email address pattern', () => {
  for (const [place, inputs] of Object.entries(ADDRESSES)) {
    it(`accepts and refuses what the old copy did for ${place}`, () => {
      for (const input of inputs) {
        expect(EMAIL_ADDRESS.test(input), JSON.stringify(input)).toBe(OLD_EMAIL.test(input))
        expect(isEmailAddress(input), JSON.stringify(input)).toBe(OLD_EMAIL.test(input))
      }
    })
  }

  it('is the old pattern itself, with no flags, so a test keeps no state between calls', () => {
    expect(EMAIL_ADDRESS.source).toBe(OLD_EMAIL.source)
    expect(EMAIL_ADDRESS.flags).toBe('')
    const twice = ['a@b.c', 'a@b.c', 'a@b.c'].map((e) => EMAIL_ADDRESS.test(e))
    expect(twice).toEqual([true, true, true])
  })

  it('is the club editor\'s form, and the newsletter test schema and the hand-added event refuse what it refuses', () => {
    expect(EMAIL_FORM).toBe(EMAIL_ADDRESS)
    expect(newsletterTestRequestSchema.safeParse({ to: ' me@example.org ', subject: 'S', bodyHtml: '<p>B</p>' }).success).toBe(true)
    const refused = newsletterTestRequestSchema.safeParse({ to: 'me@example', subject: 'S', bodyHtml: '<p>B</p>' })
    expect(refused.success).toBe(false)
    expect(refused.error?.issues.map((i) => i.message)).toContain('Add the address the test goes to.')
    const event = (contact: string) => validateManualEvent({
      name: 'Open', start_date: '2027-03-06', organizer: 'Club', city: 'Baton Rouge', state: 'LA', link: 'https://example.org/open', contact,
    }, { kind: 'all' })
    const refusal = (contact: string) => { const r = event(contact); return r.ok ? undefined : r.errors.contact }
    expect(refusal('td@club')).toBe('Enter a valid email address, or a phone number or name.')
    expect(event('td@club.org').ok).toBe(true)
    expect(event('Pat, 555-0100').ok).toBe(true)
  })
})

/** What each place escapes, the hard characters among them. */
const WORDS: Record<string, string[]> = {
  'a footer\'s words': ["You're getting LCA email because you're a member.", 'Unsubscribe & stop', 'Manage "preferences"'],
  'a map pin': ['Baton Rouge', "St. Mary's Chess Club", 'Tuesdays 6–9 <b>PM</b>', 'A & B "Club"'],
  'a club page': ['<script>alert(1)</script>', 'https://example.org/?a=1&b="2"', "O'Neil & Sons", '&amp; already'],
  'an email\'s heading and body': ['Spring Open <2027>', 'Fees & "late" fees', 'Line one\nline two', ''],
  'the newsletter': ['March 2027', 'Results: 5 > 4 & 3 < 4', "Kids' Corner"],
  'a link preview': ['https://www.louisianachess.org/tournaments/abc?x=1&y=2', 'The "Open" <draft>', "Pat's event"],
  'the hero preload tag': ['/assets/LCA_Slide_1-696.avif', '/assets/a&b"c<d>.avif', HERO_PICTURE_SIZES],
  'a meeting email': ['Board meeting', 'Agenda: budget & "dues" <draft>', "Members' forum", 'https://meet.example.org/join?a=1&b=2'],
  'a mirrored post': ['Congrats to all <3', 'Results & photos: "great day"', "It's done", 'a\nb'],
  'a starter letter heading': ['In this issue', 'Results & standings', 'What\'s <next>'],
}

describe('the shared HTML escapes', () => {
  for (const [place, inputs] of Object.entries(WORDS)) {
    it(`write what the old copies wrote for ${place}`, () => {
      for (const input of inputs) {
        expect(escapeHtml(input), input).toBe(oldFive(input))
        expect(escapeHtml(input), input).toBe(oldMap(input))
        expect(escapeHtmlAttribute(input), input).toBe(oldLinkPreview(input))
        expect(escapeHtmlAttribute(input), input).toBe(oldMeeting(input))
        expect(escapeHtmlText(input), input).toBe(oldThree(input))
      }
    })
  }

  it('escape each character once, the ampersand first, and leave the rest alone', () => {
    expect(escapeHtml(`&<>"'`)).toBe('&amp;&lt;&gt;&quot;&#39;')
    expect(escapeHtmlAttribute(`&<>"'`)).toBe(`&amp;&lt;&gt;&quot;'`)
    expect(escapeHtmlText(`&<>"'`)).toBe(`&amp;&lt;&gt;"'`)
    expect(escapeHtml('&amp;')).toBe('&amp;amp;')
    expect(escapeHtml('plain words, 100% ü ')).toBe('plain words, 100% ü ')
  })

  it('are what the email layout, the club page and the newsletter still offer under their own names', () => {
    expect(layoutEscape).toBe(escapeHtml)
    expect(clubPageEscape).toBe(escapeHtml)
    expect(newsletterEscape).toBe(escapeHtml)
  })

  it('give the hero preload tag and a meeting email the same bytes as before', () => {
    const tag = heroPreloadTag({ avif: [{ src: '/assets/b&"<>.avif', width: 1200 }, { src: '/assets/a.avif', width: 696 }] } as never)
    expect(tag).toBe(`<link rel="preload" as="image" type="image/avif" imagesrcset="/assets/a.avif 696w, /assets/b&amp;&quot;&lt;&gt;.avif 1200w" imagesizes="${oldLinkPreview(HERO_PICTURE_SIZES)}" fetchpriority="high" />`)
    const mail = meetingEmail({
      title: `Members' "town hall" & <budget>`, startsAt: '2027-03-06 16:30', joinUrl: 'https://meet.example.org/join?a=1&b=2',
      meetingId: '123 456', passcode: `p'w"d`, agenda: 'Dues & fees\n<New> business',
    } as never, 'invite')
    expect(mail?.bodyHtml).toContain(`<h2>Members' &quot;town hall&quot; &amp; &lt;budget&gt;</h2>`)
    expect(mail?.bodyHtml).toContain('<a href="https://meet.example.org/join?a=1&amp;b=2">')
    expect(mail?.bodyHtml).toContain(`<li>Passcode: p'w&quot;d</li>`)
    expect(mail?.bodyHtml).toContain('<p>Dues &amp; fees</p><p>&lt;New&gt; business</p>')
  })
})

describe('one copy of each', () => {
  // The people picker and the newsletter's extra addresses box read addresses through domain/mail/pastedAddresses.ts,
  // which is the place that imports the pattern for both; neither writes a pattern of its own (checked below).
  const EMAIL_PLACES = [
    'domain/mail/pastedAddresses.ts', 'src/areas/clubs/editor.ts', 'src/pages/AdminEmailPage.tsx',
    'functions/api/admin/clubs.ts', 'functions/api/admin/clubs/[id].ts', 'functions/api/admin/campaigns/test.ts', 'functions/utils/admin/campaigns.ts',
    'functions/utils/clubs/relay.ts', 'domain/events/manual.ts', 'domain/contracts/mail.ts',
  ]
  const ESCAPE_PLACES: Array<[string, string]> = [
    ['src/areas/admin/newsletter/SidePreview.tsx', 'escapeHtml'], ['src/areas/clubs/components/LCAMap.tsx', 'escapeHtml'],
    ['functions/utils/clubs/pageHtml.ts', 'escapeHtml'], ['domain/mail/emailLayout.ts', 'escapeHtml'], ['domain/mail/newsletterLayout.ts', 'escapeHtml as escape'],
    ['functions/utils/events/linkPreview.ts', 'escapeHtmlAttribute'], ['domain/events/heroPicture.ts', 'escapeHtmlAttribute'], ['domain/meeting/email.ts', 'escapeHtmlAttribute'],
    ['functions/utils/news/sync.ts', 'escapeHtmlText'], ['src/areas/admin/newsletter/useIssue.ts', 'escapeHtmlText'], ['functions/utils/mail/issues.ts', 'escapeHtmlText'],
  ]

  it('the email pattern is written in domain/format alone, and each place imports it', () => {
    for (const file of EMAIL_PLACES) {
      const code = read(file)
      expect(code, file).not.toContain(OLD_EMAIL.source)
      expect(code, file).toMatch(/import \{ EMAIL_ADDRESS \} from '(@domain|(\.\.\/)+domain|\.\.)\/format\/emailAddress'/)
    }
  })

  it('the two boxes that take pasted addresses read them through the shared reader, with no pattern of their own', () => {
    for (const file of ['src/areas/admin/mail/PeoplePicker.tsx', 'src/areas/admin/newsletter/SendQuestion.tsx']) {
      const code = read(file)
      expect(code, file).not.toContain(OLD_EMAIL.source)
      expect(code, file).toMatch(/import \{ pastedAddresses \} from '@domain\/mail\/pastedAddresses'/)
    }
  })

  it('each escape is written in domain/format alone, and each place imports the one it used', () => {
    for (const [file, name] of ESCAPE_PLACES) {
      const code = read(file)
      expect(code, file).not.toMatch(/replace\(\/&\/g, '&amp;'\)/)
      expect(code, file).not.toMatch(/function escape(Html|Attr)?\(/)
      expect(code, file).toContain(`import { ${name} } from '`)
      expect(code, file).toMatch(/from '(@domain|(\.\.\/)+domain|\.\.)\/format\/html'/)
    }
  })
})
