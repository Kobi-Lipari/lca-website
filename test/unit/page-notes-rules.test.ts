// The page notes on Admin's Site settings (domain/settings/pageNotes.ts): the three notes, each kept as plain text
// under its own key, cleaned the same way by the form and the server. Every value here is made up.
import { describe, expect, it } from 'vitest'
import { PAGE_NOTE_GROUPS, PAGE_NOTE_NAMES, PAGE_NOTE_WORDS, cleanPageNote, pageNoteKey, pageNoteWords, parsePageNote } from '../../domain/settings/pageNotes'

describe('the page notes', () => {
  it('are the two Contact notes and the Membership refund note, each in a named group with a label and a limit', () => {
    expect([...PAGE_NOTE_NAMES]).toEqual(['contactResponseTime', 'contactAddress', 'membershipRefundNote'])
    expect([...PAGE_NOTE_GROUPS]).toEqual(['Contact page notes', 'Membership page notes'])
    expect(PAGE_NOTE_NAMES.map((n) => PAGE_NOTE_WORDS[n].group)).toEqual(['Contact page notes', 'Contact page notes', 'Membership page notes'])
    expect(PAGE_NOTE_WORDS.membershipRefundNote.label).toBe('Refund and cancellation note')
    for (const name of PAGE_NOTE_NAMES) expect(PAGE_NOTE_WORDS[name].limit).toBeGreaterThan(0)
  })

  it('are each kept under their own key', () => {
    expect(PAGE_NOTE_NAMES.map(pageNoteKey)).toEqual([
      'setting.pageNote.contactResponseTime',
      'setting.pageNote.contactAddress',
      'setting.pageNote.membershipRefundNote',
    ])
  })
})

describe('cleanPageNote', () => {
  it('trims and joins a one-line note, and keeps the lines of an address', () => {
    expect(cleanPageNote('contactResponseTime', '  We reply  within\n a sample  time. ')).toEqual({ value: 'We reply within a sample time.', error: null })
    expect(cleanPageNote('contactAddress', ' 1 Sample St \r\n\r\n  Sample City, LA 00000 ')).toEqual({ value: '1 Sample St\nSample City, LA 00000', error: null })
  })

  it('takes an empty text, which clears the note', () => {
    expect(cleanPageNote('membershipRefundNote', '   ')).toEqual({ value: '', error: null })
  })

  it('refuses markup, control characters, a value that is not text and a value over its limit', () => {
    expect(cleanPageNote('membershipRefundNote', 'See <b>this</b>').value).toBeNull()
    expect(cleanPageNote('membershipRefundNote', 'a\u0007b').value).toBeNull()
    expect(cleanPageNote('membershipRefundNote', 5).value).toBeNull()
    const over = cleanPageNote('contactResponseTime', 'x'.repeat(PAGE_NOTE_WORDS.contactResponseTime.limit + 1))
    expect(over.value).toBeNull()
    expect(over.error).toContain(`${PAGE_NOTE_WORDS.contactResponseTime.limit} characters`)
    expect(cleanPageNote('contactResponseTime', 'x'.repeat(PAGE_NOTE_WORDS.contactResponseTime.limit)).error).toBeNull()
  })

  it('reads a stored row as its text, and a row it cannot hold as nothing', () => {
    expect(parsePageNote('contactAddress', '1 Sample St\nSample City')).toBe('1 Sample St\nSample City')
    expect(parsePageNote('contactAddress', '<script>')).toBe('')
  })

  it('says a note in the change log, shortened when long, and says when it is not shown', () => {
    expect(pageNoteWords('')).toBe('not shown')
    expect(pageNoteWords('A short note.')).toBe('A short note.')
    expect(pageNoteWords('y'.repeat(200))).toHaveLength(80)
  })
})
