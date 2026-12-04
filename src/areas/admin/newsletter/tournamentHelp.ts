// src/areas/admin/newsletter/tournamentHelp.ts
//
// Help's cards for a club tournament announcement on the Newsletter page
// (WS16 part 3, change E), kept beside the walkthrough (HelpWalkthrough.tsx)
// that draws them: the newsletter's own cards stay there as they were.

import type { HelpStep, HelpWidth } from './HelpWalkthrough'

/** The letter card's line on the tools, the same for both kinds: they are closed at first, behind Formatting. */
export const FORMATTING_HELP = 'Bold, headings, lists and links are under Formatting. Bigger box makes the letter fill the window.'

/**
 * A club tournament announcement's cards (change E), in the same order, with one more on "Take the new details": each
 * titled by its part's name, its words saying what the part does and never where it is.
 */
export function tournamentSteps(width: HelpWidth, step6: HelpStep, later: HelpStep | null): HelpStep[] {
  return [
    {
      target: 'pick',
      title: 'Pick a template to start from',
      words: [
        'Choose the event first, and for a partner listing its club. Then start from a blank letter, the starter, a template or a past announcement.',
        'If the letter already has words, the page asks before replacing them and keeps them under Your last announcements.',
        'The club cannot be changed once it is started. A wrong club means starting again.',
      ],
    },
    {
      target: 'from',
      title: 'From',
      words: ['The announcement is from LCA Tournaments, for the club named beside it.', "Replies reach LCA's mailbox."],
    },
    { target: 'subject', title: 'Subject', words: ["The line people see in their inbox. It starts as the event's name and dates. Click it to change it."] },
    {
      target: 'letter',
      title: 'The letter',
      words: ['Click anywhere on the letter and type. It saves by itself.', 'The band shows the event. The "In this email" list is made from your headings.', FORMATTING_HELP],
    },
    {
      target: 'details',
      title: 'Take the new details',
      words: [
        "When the event's details change after the start, the page says so. Take the new details puts the new name, dates and place into the email.",
        'The letter keeps your words. A subject you did not change follows the new details.',
      ],
    },
    {
      target: width === 'desk' ? 'side' : 'see',
      title: width === 'desk' ? 'What members will get' : 'See the email',
      words: [width === 'desk' ? 'The side shows the announcement as people will get it. It changes as you type.' : 'Shows the announcement as people will get it. It changes as you type.'],
    },
    step6,
    ...(later ? [later] : []),
  ]
}

