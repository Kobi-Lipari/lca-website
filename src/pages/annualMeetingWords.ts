// src/pages/annualMeetingWords.ts
//
// The words of the three short cards under "Next meeting" on the Annual meeting page, and of the row that links to the
// newest minutes. Kept in this one small file so the owner can read and change them without touching the page.
//
// DRAFT: these words await the owner's reading. They were written only from what the site already says elsewhere
// (the Annual meeting page's own intro and join card, the Membership page, the Board page and the page descriptions),
// and add no rule, quorum, date, fee or procedure. Until the owner has read them, the change that shows them is not
// to go live. Plain words, American spelling, sentence case, no dashes inside sentences.

import { recordsHome } from '@/lib/recordLinks'
import type { MeetingCardWords, MeetingMinutesRowWords } from '@/areas/governance/components/MeetingBasics'

/** Each card has a heading and its sentences, each shown as its own short paragraph. */
export const MEETING_CARDS: readonly MeetingCardWords[] = [
  {
    title: 'Who can come',
    lines: [
      'The meeting is open to all members and to anyone interested in chess in Louisiana.',
      'Regular members can vote.',
    ],
  },
  {
    title: 'What happens',
    lines: [
      'LCA holds the annual meeting once a year, in early September.',
      'Members can vote at the meeting. The agenda is posted on this page when it is ready, and the minutes are posted on the ' + recordsHome().name + ' page afterward.',
    ],
  },
  {
    title: 'How to join',
    lines: [
      'Join online from anywhere in the state. No account is needed.',
      'The room opens a few minutes before the start. The link and the phone number are posted on this page once they are set.',
    ],
  },
]

/** The row under the cards that opens the Minutes page. */
export const MEETING_MINUTES_ROW: MeetingMinutesRowWords = {
  /** The line above the title of the newest minutes. */
  label: 'Newest minutes',
  /** Said when no minutes can be named (none posted, or the list could not be read). */
  fallbackTitle: 'Minutes of past meetings',
  /** The second line of the row. */
  action: 'Read the minutes',
}
