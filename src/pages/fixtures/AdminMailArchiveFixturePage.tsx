// src/pages/fixtures/AdminMailArchiveFixturePage.tsx
//
// A test page for the accessibility suite (npm run test:a11y), in the accessibility test build only: ScopeFixturePage draws it
// at /__fixtures/admin-mail-archive (sixty made-up messages), /__fixtures/admin-mail-archive-empty (none) and /__fixtures/admin-mail-archive-mfa (the server asks for the second sign-in step) and /__fixtures/admin-mail-archive-reader (the Treasurer's view, which cannot change the forwarding addresses or remove a message). Admin's Mail
// archive page from made-up data, with the page's own requests answered here, filters and paging included, and nothing sent to
// the server, so axe can read it in every look until the test servers can sign in. Every name, address and word is invented.
/* eslint-disable no-restricted-properties, react-hooks/set-state-in-effect -- a test page for the accessibility build only: it stands in for the page's own requests (so it names window.fetch) and draws the page once the stand-in is in place. */
import { useEffect, useState } from 'react'
import { AdminMailArchivePage } from '@/pages/AdminMailArchivePage'
import { routeAddressOf } from '@domain/mail/archive'

const ADDRESSES = ['info@louisianachess.org', 'president@louisianachess.org', 'tournaments@louisianachess.org', 'treasurer@louisianachess.org']
const SENDERS = ['Pat Example <pat@sample.test.lca>', 'Riley Sample <riley@sample.test.lca>', 'Sam Placeholder <sam@sample.test.lca>', 'newsletter@sample.test.lca']
const SUBJECTS = [
  'Questions about the spring open', 'Receipt for the club table', 'Can we host a rated event in March?', 'Weekly chess news from a made-up list',
  'Directions to the playing hall', 'Please remove me from your list', 'Trophy order for the scholastic day', 'A very long subject line that goes on and on about the upcoming scholastic championship and the many details of the schedule, the rounds, the byes and the awards',
]
const SNIPPETS = [
  'Hello, is there still room in the under 1200 section? Thank you.', 'The receipt is attached. Let me know if the total looks right.',
  'We would like to run a one day event at our club and need to know the steps.', 'This week: results, a new puzzle and a reminder about dues.',
  'Parking is behind the hall. Doors open at 8:30 AM.', 'Please take this address off the mailing list. Thanks.',
]

interface Item { id: string; receivedAt: string; from: string; to: string; subject: string | null; snippet: string; size: number; hasAttachments: boolean; forward: 'pending' | 'forwarded' | 'partial' | 'failed'; hasFile: boolean; likelyJunk: boolean }

/** The longer text the real list's words search reads (the first 2,000 characters), which the list itself does not show. */
const LATER_LINES = 'Later lines say the doors open early and a table is held for walk ins.'
const searchTextOf = (m: Item) => `${m.snippet} ${LATER_LINES}`

const ATTACHMENTS = [
  { index: 0, name: 'receipt.pdf', type: 'application/pdf', size: 48213 },
  { index: 1, name: 'a-very-long-file-name-for-the-club-table-receipt-december-2026.xlsx', type: 'application/vnd.ms-excel', size: 9120 },
]

const hex = (n: number) => String(n).padStart(32, '0').replace(/0/g, 'a').slice(0, 32)

function makeItems(): Item[] {
  return Array.from({ length: 60 }, (_, i) => {
    const day = 15 - Math.floor(i / 3)
    return {
      id: hex(i + 1),
      receivedAt: `2026-12-${String(Math.max(1, day)).padStart(2, '0')} ${String(17 - (i % 3) * 2).padStart(2, '0')}:${String((i * 7) % 60).padStart(2, '0')}:00`,
      from: SENDERS[i % SENDERS.length],
      to: ADDRESSES[i % ADDRESSES.length],
      subject: i === 4 ? null : SUBJECTS[i % SUBJECTS.length],
      snippet: SNIPPETS[i % SNIPPETS.length],
      size: 1800 + i * 913,
      hasAttachments: i % 5 === 1,
      forward: i === 9 ? 'partial' : i === 14 ? 'failed' : 'forwarded',
      hasFile: i !== 21,
      likelyJunk: i === 4 || i % 13 === 7,
    }
  })
}

const ROUTES = [
  { address: 'president@louisianachess.org', destinations: ['president.holder@sample.test.lca'] },
  { address: 'treasurer@louisianachess.org', destinations: ['treasurer.holder@sample.test.lca', 'deputy@sample.test.lca'] },
]

const MARKUP_TEXT = 'A made-up message that tries markup: <b>not bold</b> <script>window.__mailArchiveRan = true</script> <img src=x onerror="window.__mailArchiveRan = true"> and a link <a href="https://example.org/">not a link</a>.'

const TEXT = 'Hello,\n\nIs there still room in the under 1200 section of the spring open? I would also like to know the time control and whether walk-ins are welcome.\n\nThank you,\nPat'

function dayOf(stored: string) { return stored.slice(0, 10) }

export function AdminMailArchiveFixture({ empty, secondStep = false, reader = false }: { empty: boolean; secondStep?: boolean; reader?: boolean }) {
  // The page asks for its data as it mounts, so the stand-in is in place before the first render's effects run.
  const [real] = useState(() => window.fetch)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const items = empty ? [] : makeItems()
    // The forwarding addresses, kept here for the page's saves and removes; the Treasurer's view (reader) cannot change them.
    let routes = empty ? [] : [...ROUTES]
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    window.fetch = async (input, init) => {
      const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, window.location.origin)
      if (!url.pathname.startsWith('/api/admin/mail-archive')) return real(input, init)
      const rest = url.pathname.slice('/api/admin/mail-archive'.length)
      if (secondStep) return new Response(JSON.stringify({ error: 'Two-factor sign-in is required to read the mail archive. Set it up in your account security settings.', mfaRequired: true }), { status: 403, headers: { 'Content-Type': 'application/json' } })
      if (rest === '/routes') {
        const sent = JSON.parse(String(init?.body ?? '{}')) as { address?: string; destinations?: string[] }
        // As the server reads it (routeAddressOf): a name, or the whole address at the association's domain, and nothing else.
        const address = routeAddressOf(String(sent.address ?? ''))
        if (!address) return new Response(JSON.stringify({ error: 'That is not an LCA address.' }), { status: 400, headers: { 'Content-Type': 'application/json' } })
        if (init?.method === 'DELETE') routes = routes.filter((r) => r.address !== address)
        else routes = [...routes.filter((r) => r.address !== address), { address, destinations: sent.destinations ?? [] }].sort((a, b) => a.address.localeCompare(b.address))
        return json({ routes })
      }
      const attachment = /^\/([0-9a-f]{32})\/attachment\/(\d+)$/.exec(rest)
      if (attachment) {
        const file = ATTACHMENTS[Number(attachment[2])]
        if (!file) return new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers: { 'Content-Type': 'application/json' } })
        return new Response('made-up file', { status: 200, headers: { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${file.name}"` } })
      }
      if (rest.endsWith('/download')) {
        return new Response('From: pat@sample.test.lca\r\nSubject: Made up\r\n\r\nHello.\r\n', { status: 200, headers: { 'Content-Type': 'message/rfc822', 'Content-Disposition': 'attachment; filename="lca-mail-aaaaaaaaaaaa.eml"' } })
      }
      if (rest.startsWith('/')) {
        const item = items.find((m) => m.id === decodeURIComponent(rest.slice(1)))
        if (!item) return new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers: { 'Content-Type': 'application/json' } })
        if (init?.method === 'DELETE') {
          const sent = JSON.parse(String(init.body ?? '{}')) as { reason?: string }
          if (reader || (sent.reason ?? '').trim().length < 10) return new Response(JSON.stringify({ error: 'Not allowed' }), { status: 400, headers: { 'Content-Type': 'application/json' } })
          items.splice(items.indexOf(item), 1)
          return json({ removed: true })
        }
        const html = item.id === hex(3)
        return json({
          message: {
            ...item,
            envelopeFrom: 'bounce@sample.test.lca', headerTo: `President <${item.to}>`, headerCc: item.hasAttachments ? 'Sam Placeholder <sam@sample.test.lca>' : null,
            replyTo: null, date: 'Tue, 15 Dec 2026 10:30:00 -0600', messageId: `<${item.id}@sample.test.lca>`,
            text: item.hasFile ? (item.id === hex(6) ? MARKUP_TEXT : TEXT) : '', textCut: false, fromHtml: html,
            attachments: item.hasAttachments ? ATTACHMENTS : [],
            attachmentsMore: 0, fileRead: item.hasFile, canRemove: !reader,
          },
        })
      }
      const q = (name: string) => (url.searchParams.get(name) ?? '').trim().toLowerCase()
      const matched = items.filter((m) =>
        (!q('address') || m.to.includes(q('address'))) &&
        (!q('from') || m.from.toLowerCase().includes(q('from'))) &&
        (!q('q') || (m.subject ?? '').toLowerCase().includes(q('q')) || searchTextOf(m).toLowerCase().includes(q('q'))) &&
        (url.searchParams.get('junk') !== 'hide' || !m.likelyJunk) &&
        (!q('start') || dayOf(m.receivedAt) >= q('start')) &&
        (!q('end') || dayOf(m.receivedAt) <= q('end')))
      const pages = Math.max(1, Math.ceil(matched.length / 25))
      const page = Math.min(Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1), pages)
      return json({ page, pageSize: 25, total: matched.length, pages, messages: matched.slice((page - 1) * 25, page * 25), addresses: empty ? [] : ADDRESSES, routes, canEdit: !reader })
    }
    setReady(true)
    return () => { window.fetch = real }
  }, [real, empty, secondStep, reader])
  return ready ? <AdminMailArchivePage /> : null
}
