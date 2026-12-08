// @vitest-environment jsdom
//
// The plain words a governance document shows as its preview on Minutes and
// Bylaws (src/areas/governance/previewText.ts, decision 119). Each block of
// the document, and each line break, counts as a space, so the words of one
// heading or paragraph never run into the next, as they did in "Minutes
// Louisiana Chess Association Business Meeting September 2" written with no
// spaces between the three.
import { describe, expect, it } from 'vitest'
import { previewSnippet, previewText } from '@/areas/governance/previewText'

describe('previewText', () => {
  it('keeps a space between a heading and the paragraphs after it', () => {
    const html = '<h1>Minutes</h1><h2>Louisiana Chess Association Business Meeting</h2><p>September 2</p>'
    expect(previewText(html)).toBe('Minutes Louisiana Chess Association Business Meeting September 2')
  })

  it('counts a line break, a list item, a table cell and a div as a space', () => {
    expect(previewText('<p>Present:<br>Sample One<br/>Sample Two</p>')).toBe('Present: Sample One Sample Two')
    expect(previewText('<ul><li>First item</li><li>Second item</li></ul>')).toBe('First item Second item')
    expect(previewText('<table><tr><td>Motion</td><td>Carried</td></tr></table>')).toBe('Motion Carried')
    expect(previewText('<div>One</div><div>Two</div>')).toBe('One Two')
  })

  it('joins inline markup without a space, as the page shows it', () => {
    expect(previewText('<p>The <strong>annual</strong> meeting is in Sept<em>ember</em>.</p>')).toBe('The annual meeting is in September.')
  })

  it('keeps runs of spaces and new lines to one space, and trims the ends', () => {
    expect(previewText('  <p>  One \n\n  two  </p>\n<p>three</p>  ')).toBe('One two three')
  })

  it('reads entities as their characters and leaves out scripts and styles', () => {
    expect(previewText('<p>Treasurer&#39;s report &amp; budget</p><script>bad()</script><style>p{}</style>')).toBe("Treasurer's report & budget")
  })

  it('gives nothing for an empty document', () => {
    expect(previewText('')).toBe('')
    expect(previewText('<p></p><p> </p>')).toBe('')
  })
})

describe('previewSnippet', () => {
  it('keeps a short document whole', () => {
    expect(previewSnippet('<h1>Minutes</h1><p>September 2</p>')).toBe('Minutes September 2')
  })

  it('cuts a long one at a word with an ellipsis', () => {
    const words = Array.from({ length: 80 }, (_, i) => `word${i}`).join(' ')
    const snippet = previewSnippet(`<p>${words}</p>`, 60)
    expect(snippet.endsWith('…')).toBe(true)
    expect(snippet.length).toBeLessThanOrEqual(61)
    expect(words.startsWith(snippet.slice(0, -1))).toBe(true)
    expect(snippet.slice(0, -1).endsWith(' ')).toBe(false)
  })
})
