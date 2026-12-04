// test/unit/mail-tournament-layout.test.ts
//
// A club tournament announcement's email, renderTournament in
// domain/mail/tournamentLayout.ts (WS16 part 3, change C). Pinned here: the
// bytes of one made-up announcement, held in
// test/unit/fixtures/tournament-announcement.html, the function's output
// alone; its parts in order, band, "At a glance", the registration box, the
// jump row, the letter, the line on replies and the footer; each
// registration case by the facts alone; the band and "Run by" with a club
// and with none; one day, two days and two years; a missing venue and city;
// every fact escaped; the letter styled as the newsletter's; the
// newsletter's shared parts; and the fixed words. The footer is built by the
// server's real builder for a made-up person at example.org. Every sample
// word is plainly made up. Nothing here makes a request.
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { JSDOM } from 'jsdom'
import { describe, expect, it } from 'vitest'
import { FACTS_VERSION, type EventFacts } from '../../domain/mail/eventFacts'
import { INSTAGRAM_FOLLOW_LINE, NEWSLETTER_FOLLOW_LINE } from '../../domain/mail/footer'
import { letterParts, withAnchors } from '../../domain/mail/letter'
import { TOURNAMENTS_LIST_ID } from '../../domain/mail/lists'
import { EMAIL_MAX_BYTES, styledLetter } from '../../domain/mail/newsletterLayout'
import { TOURNAMENT_WORDS, eventDates, hostOf, renderTournament, type TournamentEmail } from '../../domain/mail/tournamentLayout'
import { listMailParts } from '../../functions/utils/mail/footer'

const ROOT = resolve(__dirname, '../..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')
const bytes = (text: string) => Buffer.byteLength(text, 'utf8')
const FIXTURE = 'test/unit/fixtures/tournament-announcement.html'

/** A made-up site, a made-up key for the links signed here and a made-up person. */
const SITE = 'https://www.example.org'
const KEY = 'unit-test-made-up-tournament-key-5521'
const PERSON = 'b2c3d4e5f60718293a4b5c6d7e8f90a1'

/** A made-up event of Example Chess Club that registers on this site, over two days, with its venue and city. */
const FACTS: EventFacts = {
  v: FACTS_VERSION,
  kind: 'tournament',
  id: 'sample-winter-open',
  name: 'Sample Winter Open',
  startDate: '2027-01-09',
  endDate: '2027-01-10',
  venue: 'Sample Community Hall',
  city: 'Sample City',
  organizer: 'Example Chess Club',
  registersHere: true,
  link: null,
  clubId: 'club-example',
  clubName: 'Example Chess Club',
}

/** A made-up letter with three headings, in the cleaner's own form. */
const LETTER = [
  '<p>Example Chess Club invites you to the Sample Winter Open, a two-day rated tournament to start the new year.</p>',
  '<h2>The details</h2>',
  '<p>Five rounds, game in 45 minutes with a 5 second delay, US Chess rated. Rounds start at 9:00 AM each day.</p>',
  '<h2>Good to know</h2>',
  '<p>Bring a set and a clock if you have them. A current US Chess membership is needed to play.</p>',
  '<h2>Who runs it</h2>',
  `<p>Run by Example Chess Club. See the <a href="${SITE}/clubs/example-chess-club">club page</a>.</p>`,
].join('')

async function footer(): Promise<string> {
  return (await listMailParts({ SITE_URL: SITE, MAIL_LINK_SECRET: KEY }, { contactId: PERSON, listId: TOURNAMENTS_LIST_ID })).footerHtml
}

async function sample(changes: Partial<TournamentEmail> = {}, facts: Partial<EventFacts> = {}): Promise<TournamentEmail> {
  return {
    siteUrl: SITE,
    subject: 'Sample Winter Open, Sat, Jan 9, 2027',
    preheader: 'Sample preview line: two days of rated chess in Sample City.',
    bodyHtml: LETTER,
    footerHtml: await footer(),
    clubName: 'Example Chess Club',
    facts: { ...FACTS, ...facts },
    ...changes,
  }
}

const parse = (html: string) => new JSDOM(html).window.document
const text = (html: string) => (parse(html).body.textContent ?? '').replace(/\s+/g, ' ')
const box = (html: string) => parse(html).querySelector('.tl-box')
const glanceRows = (html: string) => [...parse(html).querySelectorAll('.tl-glance tr')].map((tr) => [tr.querySelector('th')?.textContent, tr.querySelector('td')?.textContent])

describe('the announcement for one made-up event', () => {
  it('is test/unit/fixtures/tournament-announcement.html byte for byte, the file holding the email alone', async () => {
    const email = renderTournament(await sample())
    const file = readFileSync(join(ROOT, FIXTURE))
    expect(bytes(email)).toBe(file.length)
    expect(email).toBe(file.toString('utf8'))
  })

  it('is the same on every call, reads nothing but its arguments, and imports only from domain/', async () => {
    const input = await sample()
    expect(renderTournament(input)).toBe(renderTournament({ ...input }))
    const code = read('domain/mail/tournamentLayout.ts').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    expect(code).not.toMatch(/\bDate\b|Math\.random|\bcrypto\b|\bprocess\b|globalThis|\bfetch\b|\bIntl\b|\bwindow\b|\bdocument\b/)
    const imports = [...code.matchAll(/^import (?:type )?[\s\S]*? from '([^']+)'/gm)].map((m) => m[1]).sort()
    // The follow line comes from ./newsletterLayout (followLine), which reads ./footer, so the two looks draw it the same way.
    expect(imports).toEqual(['../format/date', './eventFacts', './letter', './newsletterLayout'])
  })

  it('holds its parts in order: preview line, band, At a glance, registration, jump row, letter, the line on replies, footer', async () => {
    const html = renderTournament(await sample())
    const at = (piece: string) => {
      const i = html.indexOf(piece)
      expect(i, piece).toBeGreaterThan(0)
      return i
    }
    const order = [
      'Sample preview line',
      'class="nl-band"',
      'class="tl-glance"',
      'class="tl-box"',
      'class="nl-toc"',
      'class="nl-letter"',
      'class="tl-ask"',
      'class="nl-foot"',
      'Sent by the Louisiana Chess Association for Example Chess Club.',
      NEWSLETTER_FOLLOW_LINE.url,
      INSTAGRAM_FOLLOW_LINE.url,
    ].map(at)
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })

  it('draws the band: the label in capitals by a style, the event as the one h1, its dates and city under it', async () => {
    const doc = parse(renderTournament(await sample()))
    const h1s = doc.querySelectorAll('h1')
    expect(h1s).toHaveLength(1)
    const label = h1s[0].querySelector('span')!
    expect(label.textContent).toBe('Tournament · from Example Chess Club')
    expect(label.getAttribute('style')).toContain('text-transform:uppercase')
    expect(h1s[0].textContent).toBe('Tournament · from Example Chess Club Sample Winter Open')
    expect(doc.querySelector('.nl-band p')?.textContent).toBe('Sat, Jan 9 to Sun, Jan 10, 2027 · Sample City')
    expect(doc.querySelector('.nl-band img')?.getAttribute('src')).toBe(`${SITE}/email-rook.png`)
  })

  it('gives At a glance the facts alone: When, Where and Run by', async () => {
    const html = renderTournament(await sample())
    expect(parse(html).querySelector('.tl-glance p')?.textContent).toBe('At a glance')
    expect(glanceRows(html)).toEqual([
      ['When', 'Sat, Jan 9 to Sun, Jan 10, 2027'],
      ['Where', 'Sample Community Hall, Sample City'],
      ['Run by', 'Example Chess Club'],
    ])
  })

  it('makes the jump row from the letter\'s headings, as the newsletter\'s strip, and styles the letter exactly as the newsletter\'s', async () => {
    const html = renderTournament(await sample())
    const doc = parse(html)
    expect(doc.querySelector('.nl-toc p')?.textContent).toBe('In this email')
    expect([...doc.querySelectorAll('.nl-toc a')].map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['The details', '#the-details'],
      ['Good to know', '#good-to-know'],
      ['Who runs it', '#who-runs-it'],
    ])
    const letter = styledLetter(withAnchors(LETTER, letterParts(LETTER)))
    expect(html).toContain(`color:#1f2a40;">${letter}</td></tr>`)
    // One heading is no jump row, as for the newsletter.
    const one = renderTournament(await sample({ bodyHtml: '<h2>The details</h2><p>Sample words.</p>' }))
    expect(one).not.toContain('class="nl-toc"')
    expect(one).not.toContain('In this email')
  })

  it('ends with the line on replies, then the person\'s footer, the club\'s line and the follow line, and no postal address', async () => {
    const input = await sample()
    const html = renderTournament(input)
    expect(parse(html).querySelector('.tl-ask')?.textContent).toBe('Questions? Reply to this email and it reaches LCA.')
    const foot = html.slice(html.indexOf('class="nl-foot"'))
    expect(foot).toContain(input.footerHtml)
    expect(foot.indexOf(input.footerHtml)).toBeLessThan(foot.indexOf('Sent by the Louisiana Chess Association for Example Chess Club.'))
    expect(text(html)).not.toMatch(/\bP\.?\s?O\.?\s+Box\b|\bSuite\s+\d|\b\d{5}(?:-\d{4})?\b/i)
  })

  it('stays well under the size Gmail keeps whole', async () => {
    expect(bytes(renderTournament(await sample()))).toBeLessThan(EMAIL_MAX_BYTES / 4)
  })
})

describe('the registration box, by the facts alone', () => {
  it('for a tournament that registers here: Register on this site\'s host, to the event\'s page, with the link written out', async () => {
    const html = renderTournament(await sample({}, { id: 'sample open/2027' }))
    const b = box(html)!
    expect(b.querySelector('h2')?.textContent).toBe('Registration')
    const links = [...b.querySelectorAll('a')]
    expect(links.map((a) => a.getAttribute('href'))).toEqual([`${SITE}/tournaments/sample%20open%2F2027`, `${SITE}/tournaments/sample%20open%2F2027`])
    expect(links[0].textContent).toBe('Register on example.org')
    expect(b.querySelector('p')?.textContent).toBe(`If the button does not show, use this link: ${SITE}/tournaments/sample%20open%2F2027`)
    // A test or preview site names its own host.
    const preview = box(renderTournament(await sample({ siteUrl: 'https://preview.sample-site.example' })))!
    expect(preview.querySelector('a')?.textContent).toBe('Register on preview.sample-site.example')
  })

  it('for a tournament with its own https link: Register on that host, to the link as parsed, with that link written out', async () => {
    const link = 'https://WWW.Registration.example/events/sample?id=7&x=1'
    const parsed = 'https://www.registration.example/events/sample?id=7&x=1'
    const html = renderTournament(await sample({}, { registersHere: false, link }))
    const b = box(html)!
    expect(b.querySelector('h2')?.textContent).toBe('Registration')
    const links = [...b.querySelectorAll('a')]
    expect(links.map((a) => a.getAttribute('href'))).toEqual([parsed, parsed])
    expect(links[0].textContent).toBe('Register on registration.example')
    expect(links[1].textContent).toBe(parsed)
    expect(html).toContain('id=7&amp;x=1')
  })

  it('writes every outside link as parsed, so the host shown is the host the link goes to', async () => {
    const tricky = 'https://organizer.example\\@other.example/sample'
    for (const facts of [{ registersHere: false, link: tricky }, { kind: 'listing' as const, registersHere: false, link: tricky }]) {
      const b = box(renderTournament(await sample({}, facts)))!
      for (const a of b.querySelectorAll('a')) expect(new URL(a.getAttribute('href')!).hostname).toBe('organizer.example')
      expect(b.textContent).toContain('organizer.example')
      expect(b.textContent).not.toContain('other.example ')
    }
    const spaced = box(renderTournament(await sample({}, { registersHere: false, link: 'https://Registration.EXAMPLE/a b' })))!
    expect([...spaced.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['https://registration.example/a%20b', 'https://registration.example/a%20b'])
  })

  it('builds this site\'s link from the site\'s address as given, escaped once', async () => {
    const html = renderTournament(await sample({ siteUrl: `${SITE}/x&y/` }))
    expect(box(html)!.querySelector('a')?.getAttribute('href')).toBe(`${SITE}/x&y/tournaments/sample-winter-open`)
    expect(html).toContain(`href="${SITE}/x&amp;y/tournaments/sample-winter-open"`)
    expect(html).not.toContain('&amp;amp;')
  })

  it('for a partner listing with a link: no Register button and no count, only the organizer\'s link and its host', async () => {
    const link = 'https://www.organizer.example/sample-open'
    const html = renderTournament(await sample({}, { kind: 'listing', registersHere: false, link, organizer: 'Sample Organizer' }))
    const b = box(html)!
    expect(b.querySelector('h2')?.textContent).toBe('Registration')
    expect(b.querySelectorAll('a')).toHaveLength(1)
    expect(b.querySelector('a')?.textContent).toBe("Registers on the organizer's site ↗")
    // The arrow is drawn, not read aloud.
    expect(b.querySelector('a span')?.getAttribute('aria-hidden')).toBe('true')
    expect(b.querySelector('a span')?.textContent).toBe('↗')
    expect(b.querySelector('a')?.getAttribute('href')).toBe(link)
    expect(b.textContent).toContain('organizer.example')
    expect(html).not.toContain('Register on')
    expect(html).not.toContain('class="tl-btn"')
    expect(html).not.toMatch(/\/tournaments\//)
  })

  it('treats a listing as a listing first, whatever its other fields say', async () => {
    const html = renderTournament(await sample({}, { kind: 'listing', registersHere: true, link: null }))
    expect(box(html)).toBeNull()
    expect(html).not.toContain('Register on')
  })

  it('draws no box for an event with no link that does not register here, nor for a link that is not https', async () => {
    expect(box(renderTournament(await sample({}, { registersHere: false, link: null })))).toBeNull()
    for (const link of ['http://registration.example/sample', 'javascript:alert(1)', 'not a link']) {
      expect(box(renderTournament(await sample({}, { registersHere: false, link }))), link).toBeNull()
      expect(box(renderTournament(await sample({}, { kind: 'listing', registersHere: false, link }))), link).toBeNull()
    }
  })

  it('never says registration is open or closed', async () => {
    for (const facts of [{}, { registersHere: false, link: 'https://registration.example/x' }, { kind: 'listing' as const, registersHere: false, link: 'https://organizer.example/x' }]) {
      // The event's own name is the one "Open" allowed.
      expect(text(renderTournament(await sample({}, facts))).replace(/Sample Winter Open|https:\/\/\S+/g, '')).not.toMatch(/\bopen\b|\bclos(?:ed|es|ing)?\b/i)
    }
  })
})

describe('the club, the dates and the place', () => {
  it('names LCA in the band and Run by for one of LCA\'s own events, with no club line in the footer', async () => {
    const html = renderTournament(await sample({ clubName: null }, { clubId: null, clubName: null }))
    expect(parse(html).querySelector('h1 span')?.textContent).toBe('Tournament · from LCA')
    expect(glanceRows(html).at(-1)).toEqual(['Run by', 'LCA'])
    expect(html).not.toContain('Sent by the Louisiana Chess Association')
  })

  it('takes the club\'s name from the campaign, never from the facts', async () => {
    const html = renderTournament(await sample({ clubName: 'Sample City Chess Club' }))
    expect(parse(html).querySelector('h1 span')?.textContent).toBe('Tournament · from Sample City Chess Club')
    expect(html).toContain('Sent by the Louisiana Chess Association for Sample City Chess Club.')
    expect(html).not.toContain('from Example Chess Club')
  })

  it('runs a listing by its organizer when given, else by the club', async () => {
    const listing = { kind: 'listing' as const, registersHere: false, link: null }
    expect(glanceRows(renderTournament(await sample({}, { ...listing, organizer: 'Sample Organizer' }))).at(-1)).toEqual(['Run by', 'Sample Organizer'])
    expect(glanceRows(renderTournament(await sample({}, { ...listing, organizer: null }))).at(-1)).toEqual(['Run by', 'Example Chess Club'])
    // A tournament is run by its club, whatever its organizer.
    expect(glanceRows(renderTournament(await sample({}, { organizer: 'Sample Organizer' }))).at(-1)).toEqual(['Run by', 'Example Chess Club'])
  })

  it('writes one day, two days and two years with their weekdays, read with no time zone shift', async () => {
    expect(eventDates('2027-01-09', '2027-01-09')).toBe('Sat, Jan 9, 2027')
    expect(eventDates('2027-01-09', '2027-01-10')).toBe('Sat, Jan 9 to Sun, Jan 10, 2027')
    expect(eventDates('2026-12-31', '2027-01-02')).toBe('Thu, Dec 31, 2026 to Sat, Jan 2, 2027')
    const one = renderTournament(await sample({}, { endDate: '2027-01-09' }))
    expect(parse(one).querySelector('.nl-band p')?.textContent).toBe('Sat, Jan 9, 2027 · Sample City')
    expect(glanceRows(one)[0]).toEqual(['When', 'Sat, Jan 9, 2027'])
    const across = renderTournament(await sample({}, { startDate: '2026-12-31', endDate: '2027-01-01' }))
    expect(glanceRows(across)[0]).toEqual(['When', 'Thu, Dec 31, 2026 to Fri, Jan 1, 2027'])
  })

  it('leaves out Where with neither venue nor city, and the city from the band with no city', async () => {
    const none = renderTournament(await sample({}, { venue: null, city: null }))
    expect(glanceRows(none).map((row) => row[0])).toEqual(['When', 'Run by'])
    expect(parse(none).querySelector('.nl-band p')?.textContent).toBe('Sat, Jan 9 to Sun, Jan 10, 2027')
    expect(glanceRows(renderTournament(await sample({}, { city: null })))[1]).toEqual(['Where', 'Sample Community Hall'])
    expect(glanceRows(renderTournament(await sample({}, { venue: null })))[1]).toEqual(['Where', 'Sample City'])
  })

  it('reads a link\'s host in lower case, with no leading www.', () => {
    expect(hostOf('https://WWW.Sample.Example/a')).toBe('sample.example')
    expect(hostOf('https://www2.sample.example/')).toBe('www2.sample.example')
    expect(hostOf('not a link')).toBeNull()
  })
})

describe('every fact as words', () => {
  it('escapes a club, an event, a venue, a city, a subject and a preview line holding <, & and quotes', async () => {
    const club = `Sample <b>Club</b> & "Friends" 'One'`
    const name = `<script>x</script> Sample & "Open"`
    const html = renderTournament(
      await sample(
        { clubName: club, subject: 'A <b>subject</b> & "more"', preheader: 'Preview <i>line</i> & more' },
        { name, venue: 'Hall <one> & "two"', city: "Sample 'City' <x>", kind: 'listing', registersHere: false, organizer: `Sample <Org> & "Friends" 'Two'`, link: 'https://organizer.example/a?b="c"&d=<e>' },
      ),
    )
    expect(html).not.toContain('<b>Club</b>')
    expect(html).not.toContain('<script>')
    expect(html).not.toContain('<one>')
    expect(html).not.toContain('<x>')
    expect(html).not.toContain('<b>subject</b>')
    expect(html).not.toContain('<i>line</i>')
    const doc = parse(html)
    expect(doc.querySelector('h1 span')?.textContent).toBe(`Tournament · from ${club}`)
    expect(doc.querySelector('h1')?.textContent).toContain(name)
    expect(doc.querySelector('title')?.textContent).toBe('A <b>subject</b> & "more"')
    expect(glanceRows(html)[1]).toEqual(['Where', `Hall <one> & "two", Sample 'City' <x>`])
    expect(glanceRows(html)[2]).toEqual(['Run by', `Sample <Org> & "Friends" 'Two'`])
    expect(html).not.toContain('<Org>')
    // The link is written as parsed: its quotes and angle brackets percent-encoded.
    expect(doc.querySelector('.tl-box a')?.getAttribute('href')).toBe('https://organizer.example/a?b=%22c%22&d=%3Ce%3E')
    expect(html).toContain('href="https://organizer.example/a?b=%22c%22&amp;d=%3Ce%3E"')
    expect(doc.querySelector('.nl-foot')?.textContent).toContain(`Sent by the Louisiana Chess Association for ${club}.`)
  })
})

describe('the fixed words', () => {
  it('are TOURNAMENT_WORDS, short and plain: no dash but a hyphen, no "we", and each one in the email', async () => {
    expect(TOURNAMENT_WORDS).toEqual({
      bandLabel: 'Tournament · from',
      lca: 'LCA',
      glance: 'At a glance',
      when: 'When',
      where: 'Where',
      runBy: 'Run by',
      registration: 'Registration',
      registerOn: 'Register on',
      fallback: 'If the button does not show, use this link:',
      organizerSite: "Registers on the organizer's site",
      outsideMark: '↗',
      jump: 'In this email',
      questions: 'Questions? Reply to this email and it reaches LCA.',
      sentFor: 'Sent by the Louisiana Chess Association for',
    })
    for (const words of Object.values(TOURNAMENT_WORDS)) {
      expect(words).not.toMatch(new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`))
      expect(words).not.toMatch(/\b(?:we|our|us)\b/i)
    }
    const all = text(renderTournament(await sample())) + text(renderTournament(await sample({}, { kind: 'listing', registersHere: false, link: 'https://organizer.example/a' })))
    for (const words of Object.values(TOURNAMENT_WORDS)) expect(all, words).toContain(words)
  })
})
