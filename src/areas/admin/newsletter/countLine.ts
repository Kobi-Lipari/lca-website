// src/areas/admin/newsletter/countLine.ts
//
// The words of the count, shared by the count card (CountCard.tsx) and "Who gets it" (WhoGetsIt.tsx): the total, and
// since decision 86 a short line of what one send adds to the list.

/** Who one send goes to besides the list: both off and empty is the list alone. */
export interface AddedChoice {
  alsoEnded: boolean
  extraEmails: readonly string[]
}

/** "155 people will get it", in words for one person too. */
export function countWords(count: number): string {
  return count === 1 ? '1 person will get it' : `${count.toLocaleString('en-US')} people will get it`
}

/**
 * What a choice adds to the list, in a short line: "149 on the list, plus past members and 2 extra addresses", or null
 * when it adds no one. Past members carry no number of their own here: the server answers the total for the choice,
 * counting each address once, and the count card shows that total above this line.
 */
export function addedLine(listCount: number, choice: AddedChoice): string | null {
  const more: string[] = []
  if (choice.alsoEnded) more.push('past members')
  const extra = choice.extraEmails.length
  if (extra > 0) more.push(extra === 1 ? '1 extra address' : `${extra.toLocaleString('en-US')} extra addresses`)
  if (more.length === 0) return null
  return `${listCount.toLocaleString('en-US')} on the list, plus ${more.join(' and ')}`
}
