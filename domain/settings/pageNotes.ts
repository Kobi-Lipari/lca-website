// domain/settings/pageNotes.ts
//
// The page notes on Admin's Site settings page: short plain-text lines the owner can fill in for the Contact and
// Membership pages. Each is kept as one row of site_settings under "setting.pageNote.<name>", its value the text.
// A page shows a note only when it is filled; with no row the page draws nothing in its place. Pure and shared by the
// function that saves and serves them, the admin form and the pages, so a value the form accepts is one the server
// accepts.

export const PAGE_NOTE_NAMES = ['contactResponseTime', 'contactAddress', 'membershipRefundNote'] as const
export type PageNoteName = (typeof PAGE_NOTE_NAMES)[number]

export const PAGE_NOTE_GROUPS = ['Contact page notes', 'Membership page notes'] as const
export type PageNoteGroup = (typeof PAGE_NOTE_GROUPS)[number]

export interface PageNoteWords {
  group: PageNoteGroup
  label: string
  help: string
  /** The most characters it may hold. */
  limit: number
  /** Whether a line break inside it is kept (an address) or turned into a space. */
  lines: boolean
}

export const PAGE_NOTE_WORDS: Record<PageNoteName, PageNoteWords> = {
  contactResponseTime: {
    group: 'Contact page notes',
    label: 'Response time',
    help: 'One sentence on the Contact page, for example how soon messages are answered. It shows only when filled.',
    limit: 200,
    lines: false,
  },
  contactAddress: {
    group: 'Contact page notes',
    label: 'Mailing address',
    help: 'The address shown under Contact information, one line per line of the address. It shows only when filled.',
    limit: 300,
    lines: true,
  },
  membershipRefundNote: {
    group: 'Membership page notes',
    label: 'Refund and cancellation note',
    help: 'A short note under the membership tiers on the Membership page. It shows only when filled.',
    limit: 400,
    lines: false,
  },
}

export const isPageNoteName = (name: string): name is PageNoteName => (PAGE_NOTE_NAMES as readonly string[]).includes(name)

/** The site_settings key a note is kept under. */
export const pageNoteKey = (name: PageNoteName): string => `setting.pageNote.${name}`

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029]/
const MARKUP = /[<>]/

/** One note cleaned: the text to keep (empty clears it), or the first message to show. */
export function cleanPageNote(name: PageNoteName, raw: unknown): { value: string; error: null } | { value: null; error: string } {
  if (typeof raw !== 'string') return { value: null, error: 'The note must be text.' }
  const words = PAGE_NOTE_WORDS[name]
  const text = words.lines
    ? raw.replace(/\r\n?/g, '\n').split('\n').map((line) => line.replace(/[ \t]+/g, ' ').trim()).filter(Boolean).join('\n')
    : raw.replace(/\s+/g, ' ').trim()
  if (CONTROL.test(text)) return { value: null, error: 'The note must be plain text.' }
  if (MARKUP.test(text)) return { value: null, error: 'The note must be plain text, with no < or >.' }
  if (text.length > words.limit) return { value: null, error: `${words.label} must be ${words.limit} characters or fewer.` }
  return { value: text, error: null }
}

/** What a stored row holds, as the note's text, or empty when it holds anything this setting cannot. */
export function parsePageNote(name: PageNoteName, stored: string): string {
  const clean = cleanPageNote(name, stored)
  return clean.value ?? ''
}

/** The notes as the public answer and the admin page carry them: every name, empty when not set. */
export type PageNotes = Record<PageNoteName, string>

export const EMPTY_PAGE_NOTES: PageNotes = { contactResponseTime: '', contactAddress: '', membershipRefundNote: '' }

/** A note's words for the change log: the text, or that it is cleared. */
export const pageNoteWords = (text: string): string => (text === '' ? 'not shown' : text.length > 80 ? `${text.slice(0, 77)}...` : text)
