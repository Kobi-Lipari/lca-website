// src/areas/clubs/profileWords.ts
//
// The words of the club profile (clubProfile) and the club rows of the
// directory (clubCards) that are not the club's own, written once, so the
// pages and their tests read one wording.

/** The facts card's labels, each over what the club said. */
export const FACTS = { meets: 'Meets', where: 'Where', good: 'Good to know' } as const

/** A club that states no meeting times: a neutral label on its row, and on its page the link to the Contact form. */
export const ASK_FOR_TIMES = 'Ask for times'

/** The caption over the whole list with clubCards: "25 clubs · A to Z" or "25 clubs · Nearest first". */
export function scanCaption(clubs: number, nearest: boolean): string {
  return `${clubs === 1 ? '1 club' : `${clubs} clubs`} · ${nearest ? 'Nearest first' : 'A to Z'}`
}

/** What the field's Help says of the times, in place of the sentence over the list. */
export const TIMES_TERM = 'Meeting times'
