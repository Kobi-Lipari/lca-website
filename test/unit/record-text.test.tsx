// @vitest-environment jsdom
//
// How a stored record is laid out for reading (src/areas/governance/recordText.ts), on made-up records written in the
// shapes the stored ones have: printed lines pasted one paragraph each, one quote round a whole meeting, plain lines of
// officers and of money, bylaws whose articles are plain paragraphs. In every one the words stay the stored words, in
// order, and words it cannot lay out come back whole.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { RecordBody } from '@/areas/governance/components/RecordBody'
import { matchParts, recordMatches, recordWords } from '@/areas/governance/recordSearch'
import { recordBlocks, recordParts, type RecordBlock } from '@/areas/governance/recordText'
import type { RecordKind } from '@domain/governance/records'

const textOf = (html: string) => (new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '').replace(/\s+/g, '')
const lines = (...all: string[]) => all.map((l) => `<p>${l}</p>`).join('')
const types = (blocks: readonly RecordBlock[]) => blocks.map((b) => b.type)

/** Lays a record out, and holds what is drawn to the stored words. */
function laidOut(html: string, kind: RecordKind): RecordBlock[] {
  const blocks = recordBlocks(html, kind)
  expect(textOf(renderToStaticMarkup(<RecordBody blocks={blocks} />))).toBe(textOf(html))
  return blocks
}

const PASTED = lines(
  '1. Call to Order',
  'The meeting was called to order by the made-up secretary at ten past two, and the made-up',
  'members who had come from every part of the state were thanked for coming to a well-',
  'attended meeting. The room was full.',
  '<br>2. Reports',
  'The made-up president said that the year had gone well and that more people than ever had',
  'played in the tournaments the association ran, and that he hoped the next year would be the',
  'same. Everyone agreed.',
  '<br>3. Officer Elections:',
  'President: Player One',
  'Vice-President: Player Two',
  'Sec./Treas.: Player Three',
  'The meeting was adjourned.',
)

describe('minutes', () => {
  it('puts the printed lines of a paragraph back together, a cut word with its hyphen, and keeps each part apart', () => {
    const blocks = laidOut(PASTED, 'minutes')
    expect(types(blocks)).toEqual(['heading', 'paragraph', 'heading', 'paragraph', 'heading', 'holders', 'paragraph'])
    expect(blocks[1]).toMatchObject({ html: expect.stringContaining('the made-up members who had come') })
    expect(blocks[1]).toMatchObject({ html: expect.stringContaining('to a well-attended meeting.') })
    expect(blocks[5]).toMatchObject({ rows: [{ label: 'President:', value: 'Player One' }, { label: 'Vice-President:', value: 'Player Two' }, { label: 'Sec./Treas.:', value: 'Player Three' }] })
    expect(recordParts(blocks)).toEqual([{ id: 'part-1-call-to-order', label: '1. Call to Order' }, { id: 'part-2-reports', label: '2. Reports' }, { id: 'part-3-officer-elections', label: '3. Officer Elections:' }])
  })

  it('takes a whole record out of the one quote that holds it, and a quote inside a record stays a quote', () => {
    const quoted = `<blockquote><p>The made-up association met.<br><br>A motion passed.<br><br>President: Player One<br>Vice President: Player Two<br>North Rep: (Vacant)</p></blockquote><p></p>`
    expect(types(laidOut(quoted, 'minutes'))).toEqual(['paragraph', 'paragraph', 'holders'])
    expect(types(laidOut('<p>He said:</p><blockquote><p>A made-up saying.</p></blockquote>', 'minutes'))).toEqual(['paragraph', 'markup'])
  })

  it('leaves full paragraphs apart when the record is not printed lines, and its opening lines are not headings', () => {
    const long = 'A made-up sentence that is a good deal longer than a printed line of a page would ever be. '.repeat(3).trim()
    const blocks = laidOut(lines('Made-up Business Meeting', 'September 7, 2026', long, long) + '<ul><li><p>One thing.</p></li><li><p>Another.</p></li></ul>', 'minutes')
    expect(types(blocks)).toEqual(['opening', 'paragraph', 'paragraph', 'markup'])
    expect(recordParts(blocks)).toEqual([])
  })

  it('keeps bold, italic and links, across a line break too', () => {
    const blocks = laidOut('<p>A <strong>bold<br><br>run</strong> with a <a href="https://example.org/">link</a> &amp; more.</p>', 'minutes')
    expect(blocks).toEqual([{ type: 'paragraph', html: 'A <strong>bold</strong>' }, { type: 'paragraph', html: '<strong>run</strong> with a <a href="https://example.org/">link</a> &amp; more.' }])
  })

  it('reads headings in capitals, and a short record with no shape as plain paragraphs', () => {
    expect(types(laidOut(lines('NEW BUSINESS', 'A motion passed.'), 'minutes'))).toEqual(['heading', 'paragraph'])
    expect(types(laidOut('<p>The made-up board met.</p>', 'minutes'))).toEqual(['paragraph'])
    expect(recordBlocks('  ', 'minutes')).toEqual([])
  })
})

describe('the other kinds', () => {
  it('sets a treasurer\'s report as a ledger: the sums apart, a sum on its own line with its words, and one not yet known', () => {
    const blocks = laidOut(lines('Beginning Balance: $4,955.08<br><br>', 'Income:', 'Made-up memberships: $445.00', 'Web hosting', '29.95', 'Bulletin #2: Pending', 'Stipends (200.00)', 'Total Income: $1,971.02'), 'treasurer')
    expect(types(blocks)).toEqual(['ledger', 'heading', 'ledger'])
    expect(blocks[2]).toEqual({ type: 'ledger', rows: [
      { label: 'Made-up memberships:', amount: '$445.00', total: false }, { label: 'Web hosting', amount: '29.95', total: false }, { label: 'Bulletin #2:', amount: 'Pending', total: false },
      { label: 'Stipends', amount: '(200.00)', total: false }, { label: 'Total Income:', amount: '$1,971.02', total: true },
    ] })
  })

  it('makes every article of the bylaws a heading at an address of its own, and sets out its provisions', () => {
    const blocks = laidOut('<h2>Article I: Name<br><br></h2><p>1. The made-up name.<br><br></p><p>Article II: Duties</p><p>1. President</p><p>a. Preside.</p><p>2. There are two regions:</p><p>The made-up north.</p><p>Article III: Rules</p>', 'bylaws')
    expect(types(blocks)).toEqual(['heading', 'provision', 'heading', 'heading', 'provision', 'provision', 'under', 'heading'])
    expect(recordParts(blocks).map((p) => p.id)).toEqual(['article-i', 'article-ii', 'article-iii'])
    const drawn = renderToStaticMarkup(<RecordBody blocks={blocks} top={3} />)
    expect(drawn.match(/<h3 id="article-/g)).toHaveLength(3)
    expect(drawn).toContain('<h4')
  })

  it('stands each amendment alone, one left outside the list too, and keeps a numbered list as it is', () => {
    expect(laidOut('<ul><li><p>The first.</p></li></ul><p><br>The second.</p>', 'amendments')).toEqual([{ type: 'resolutions', items: ['The first.', 'The second.'] }])
    expect(types(laidOut('<ol><li>The first.</li></ol><p>More.</p>', 'amendments'))).toEqual(['markup'])
  })
})

describe('the search', () => {
  const words = recordWords(recordBlocks(PASTED, 'minutes'))
  it('finds a record by all the words asked for, in its title or its text', () => {
    expect(recordMatches('Made-up minutes 2017', words, 'president 2017')).toBe(true)
    expect(recordMatches('Made-up minutes 2017', words, 'president 2018')).toBe(false)
  })

  it('shows the record\'s own sentence with the words marked, cut when it is long', () => {
    const parts = matchParts(words, 'room')
    expect(parts.map((p) => p.text).join('')).toBe('The room was full.')
    expect(parts.filter((p) => p.hit).map((p) => p.text)).toEqual(['room'])
    const long = matchParts(`${'word '.repeat(80)}needle ${'word '.repeat(80)}`, 'needle').map((p) => p.text).join('')
    expect(long).toMatch(/^… .*needle.* …$/)
    expect(long.length).toBeLessThan(220)
    expect(matchParts(words, 'nowhere')).toEqual([])
  })
})
