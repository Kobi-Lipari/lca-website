// src/areas/admin/mail/peopleHelp.ts
//
// Help's cards for the Email page's letter to chosen people (PeopleLetter.tsx), drawn by the Newsletter page's own
// walkthrough (HelpWalkthrough.tsx, `steps`). The one card of its own is "To", on the people picker; the others say
// what the newsletter's cards say, in this letter's words. Each is titled by its part's name, and says what the part
// does, never where it is, since the card points at it. Plain and practical for a first use.

import type { HelpStep, HelpWidth } from '@/areas/admin/newsletter/HelpWalkthrough'
import { FORMATTING_HELP } from '@/areas/admin/newsletter/tournamentHelp'

/** The "To" card: how people are picked, and typed addresses only for those who may add them. */
export function toCard(typedAddresses: boolean): HelpStep {
  return {
    target: 'to',
    title: 'To',
    words: [
      'Type part of a member\'s name, then press their name to add them. Each person gets the letter on their own, and nobody sees who else got it.',
      ...(typedAddresses
        ? ['To reach someone without an account, type or paste their email address, then press Add.']
        : []),
      'Remove takes a person off before it is sent.',
    ],
  }
}

/**
 * The letter's cards at this width: To, Subject, the letter, the email, the test and Send, and, with sending later on,
 * Schedule it. On a phone the email's sheet holds the test and Send, so those cards point at "See the email".
 */
export function peopleSteps(width: HelpWidth, typedAddresses: boolean, sendsLater: boolean): HelpStep[] {
  const desk = width === 'desk'
  const phone = width === 'phone'
  return [
    toCard(typedAddresses),
    { target: 'subject', title: 'Subject', words: ['The line people see in their inbox. It is also the heading at the top of the email.'] },
    {
      target: 'letter',
      title: 'The letter',
      words: [
        'Click anywhere on the letter and type.',
        'This browser tab keeps the letter and the people picked, so they are still here if you leave the page and come back. Nothing is saved anywhere else until you send it or schedule it.',
        FORMATTING_HELP,
      ],
    },
    {
      target: desk ? 'side' : 'see',
      title: desk ? 'What they will get' : 'See the email',
      words: [desk ? 'The side shows the email as each person will get it. It changes as you type.' : 'Shows the email as each person will get it. It changes as you type.'],
    },
    {
      target: phone ? 'see' : 'send',
      title: 'Send a test to me',
      words: [
        'Send a test to your own address first. It is marked [TEST] in its subject.',
        'Then press Review and send. It shows who gets it and asks once before anything is sent.',
      ],
    },
    ...(sendsLater
      ? [
          {
            target: phone ? ('see' as const) : ('later' as const),
            title: 'Send it later',
            words: [
              'Press Review and send, then Schedule it, and pick a day and a time. The time is Central time.',
              'Once it is scheduled, this page and the Sent tab show when it goes, with Change the time and Stop it. Both close 10 minutes before its time.',
            ],
          },
        ]
      : []),
  ]
}
