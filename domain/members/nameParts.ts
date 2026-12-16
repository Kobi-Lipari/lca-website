// domain/members/nameParts.ts
//
// A member's first and last name. Most stored names came in as one line of
// text, so this file holds the one set of rules that splits such a line into
// a first name and a last name, and says whether the split is sure or needs
// a person to check it. The server uses it for every one-line name it is
// given, and for the names already stored. It imports nothing that touches
// the database or the page, so either side can read it.
//
// Sure, and split without asking: two plain words ("Ava Sample"); a name
// written last name first ("Sample, Ava"); and a clear fix of one word's
// case in an otherwise cased name ("Ava sample" is "Ava Sample").
//
// Not sure, and marked for a check with a best guess: one word; three words
// or more (the middle words go with the first name); a particle that starts
// a last name ("de", "van", "St." and the rest below, kept with the last
// name); a suffix ("Jr.", "III", kept after the last name, as US Chess lists
// it); a hyphen; an initial; a whole name in capitals or in small letters
// (the guess is written with capitals); one word in one case that could
// carry a capital inside it ("mcsample"); an email address in the name; a
// title such as "Dr."; more than one comma; and any character a name rarely
// has.

import { PAST_MEMBER_NAME } from './pastMember'

/**
 * How a member's first and last name came to be: 'auto' when the rules split
 * a one-line name and are sure; 'check' when they are not, and the parts are
 * a best guess; 'confirmed' when a person typed the parts or confirmed them.
 * A row whose name is not split yet holds none of these.
 */
export const NAME_CHECKS = ['auto', 'check', 'confirmed'] as const

/** One of NAME_CHECKS. */
export type NameCheck = (typeof NAME_CHECKS)[number]

/** Why a split needs a check. */
export type NameDoubt =
  | 'oneWord'
  | 'manyWords'
  | 'particle'
  | 'suffix'
  | 'hyphen'
  | 'initial'
  | 'allCapitals'
  | 'allSmall'
  | 'case'
  | 'email'
  | 'title'
  | 'commas'
  | 'characters'

/** A one-line name split into its parts. */
export interface NameSplit {
  first: string
  last: string
  /** 'auto' when sure, 'check' when the parts are a best guess. */
  check: Exclude<NameCheck, 'confirmed'>
  /** Why it needs a check, in the order found; empty when sure. */
  doubts: NameDoubt[]
}

/** Words that start a last name when they come before its last word: "de la Cruz", "Van Dyke", "St. Romain". */
const PARTICLES = new Set([
  'da', 'das', 'de', 'del', 'della', 'den', 'der', 'des', 'di', 'dos', 'du',
  'la', 'le', 'saint', 'sainte', 'st', 'ste', 'ter', 'van', 'von',
])

/** Name endings that belong after the last name. */
const SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'v', '2nd', '3rd', '4th'])

/** Words put before a name that are not part of it. */
const TITLES = new Set(['mr', 'mrs', 'ms', 'miss', 'mx', 'dr', 'rev', 'prof'])

/** Starts of a word that often carry a capital inside it ("McSample", "DeSample"), so a word in one case cannot be fixed for sure. */
const INNER_CAPITAL = /^(?:mc|mac|fitz|de|di|da|du|la|le|van|von)\p{L}/iu

/** A plain word: letters, with at most one apostrophe inside ("O'Sample"). */
const PLAIN_WORD = /^\p{L}+(?:['’]\p{L}+)?$/u

/** Characters a name may hold without a check: letters, marks, spaces, apostrophes, hyphens, periods and commas. */
const NAME_CHARACTERS = /^[\p{L}\p{M} '’.,-]*$/u

/** An address anywhere in the text. */
const EMAIL = /[^\s@,;<>()]+@[^\s@,;<>()]+\.[^\s@,;<>()]+/u

const bare = (word: string) => word.toLowerCase().replace(/\.+$/, '')
const isParticle = (word: string) => PARTICLES.has(bare(word))
const isSuffix = (word: string) => SUFFIXES.has(bare(word))
const isTitle = (word: string) => TITLES.has(bare(word))
/** "J", "J." or "J.R." */
const isInitial = (word: string) => /^\p{L}\.?$/u.test(word) || /^(?:\p{L}\.){2,}$/u.test(word)

const lettersOf = (text: string) => text.replace(/[^\p{L}]/gu, '')
const hasLetters = (text: string) => lettersOf(text).length > 0
const isUpper = (letters: string) => letters !== '' && letters === letters.toUpperCase() && letters !== letters.toLowerCase()
const isLower = (letters: string) => letters !== '' && letters === letters.toLowerCase() && letters !== letters.toUpperCase()

/** One line, single spaces, composed characters. */
export function tidyName(text: string): string {
  return text.normalize('NFC').replace(/\s+/g, ' ').trim()
}

/** The first and last name joined as one line, as the full name column keeps it. */
export function joinName(first: string, last: string): string {
  return [tidyName(first), tidyName(last)].filter(Boolean).join(' ')
}

/** A word with a capital at the start of each piece: "o'sample" is "O'Sample", "ava-mae" is "Ava-Mae". */
function capitalize(word: string): string {
  return word.toLowerCase().replace(/(^|[-'’.])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase())
}

/** A suffix as it is usually written: "Jr.", "Sr.", "III", "3rd". */
function suffixForm(word: string): string {
  const b = bare(word)
  if (b === 'jr' || b === 'sr') return `${b[0].toUpperCase()}${b[1]}.`
  if (/^[iv]+$/.test(b)) return b.toUpperCase()
  return b
}

/** A guess at a name from an address: "ava.sample@example.org" is "ava sample". Digits are dropped. */
function nameFromAddress(address: string): string {
  const local = address.split('@')[0] ?? ''
  return tidyName(local.replace(/[0-9]+/g, ' ').replace(/[._+-]+/g, ' '))
}

/** Adds a doubt once. */
function note(doubts: NameDoubt[], doubt: NameDoubt): void {
  if (!doubts.includes(doubt)) doubts.push(doubt)
}

/**
 * Fixes the case of the words, and notes a doubt when the fix is not sure.
 * A whole name in one case is written with capitals and always checked. In a
 * name that is otherwise cased, a word in one case is fixed without a check,
 * unless it could carry a capital inside it, or is two capitals that may be
 * initials ("AJ"). Particles, suffixes and initials are not what makes a
 * name's case, and are left as typed unless the whole name is in one case.
 */
function fixCase(words: string[], doubts: NameDoubt[]): string[] {
  const casing = words.filter((w) => !isParticle(w) && !isSuffix(w) && !isInitial(w))
  const letters = lettersOf(casing.join(''))
  if (letters.length > 1 && (isUpper(letters) || isLower(letters))) {
    note(doubts, isUpper(letters) ? 'allCapitals' : 'allSmall')
    return words.map((w, i) => {
      if (isSuffix(w)) return suffixForm(w)
      if (isInitial(w)) return w.toUpperCase()
      if (isParticle(w) && i > 0) return w.toLowerCase()
      return capitalize(w)
    })
  }
  return words.map((w) => {
    if (isParticle(w) || isSuffix(w) || isInitial(w)) return w
    const own = lettersOf(w)
    if (own.length < 2 || !(isUpper(own) || isLower(own))) return w
    if (isUpper(own) && own.length === 2) {
      note(doubts, 'initial')
      return w
    }
    if (INNER_CAPITAL.test(w)) note(doubts, 'case')
    return capitalize(w)
  })
}

/**
 * Splits a one-line name into a first and last name, and says whether the
 * split is sure ('auto') or a best guess that needs a check ('check'), with
 * why. Answers null for an empty name, for the placeholder of an account made
 * ahead, and for text with no letters, which are not names to split.
 */
export function splitName(raw: string): NameSplit | null {
  let text = tidyName(raw)
  if (!text || text === PAST_MEMBER_NAME) return null
  const doubts: NameDoubt[] = []

  // An address in the name: the rest of the text if it has letters, else a guess from the address.
  const address = EMAIL.exec(text)
  if (address) {
    note(doubts, 'email')
    const rest = tidyName(text.replace(EMAIL, ' ').replace(/[<>()[\]]/g, ' '))
    text = hasLetters(rest) ? rest : nameFromAddress(address[0])
  }
  if (!NAME_CHARACTERS.test(text)) {
    note(doubts, 'characters')
    text = tidyName(text.replace(/[^\p{L}\p{M} '’.,-]/gu, ' '))
  }
  if (!hasLetters(text)) return null
  if (text.includes('-')) note(doubts, 'hyphen')

  // Words in reading order. A comma means the last name came first, unless all that follows it is suffixes.
  let words: string[]
  let lastStart: number | null = null
  const pieces = text.split(',').map(tidyName).filter(Boolean)
  const onlySuffixesAfter = pieces.length > 1 && pieces.slice(1).every((p) => p.split(' ').every(isSuffix))
  if (pieces.length > 1 && !onlySuffixesAfter) {
    if (pieces.length > 2) note(doubts, 'commas')
    const lastWords = pieces[0].split(' ')
    const firstWords = pieces.slice(1).join(' ').split(' ')
    const moved: string[] = []
    while (firstWords.length > 1 && isSuffix(firstWords[firstWords.length - 1])) moved.unshift(firstWords.pop() as string)
    words = [...firstWords, ...lastWords, ...moved]
    lastStart = firstWords.length
  } else {
    words = pieces.join(' ').split(' ')
  }

  while (words.length > 1 && isTitle(words[0])) {
    note(doubts, 'title')
    words = words.slice(1)
    if (lastStart !== null) lastStart = Math.max(0, lastStart - 1)
  }
  const suffixes: string[] = []
  while (words.length > 1 && isSuffix(words[words.length - 1])) suffixes.unshift(words.pop() as string)
  if (suffixes.length > 0 || words.some(isSuffix)) note(doubts, 'suffix')
  if (lastStart !== null) lastStart = Math.min(lastStart, words.length)

  const cased = fixCase([...words, ...suffixes], doubts)
  words = cased.slice(0, words.length)
  const ending = cased.slice(words.length)

  let firstWords: string[]
  let lastWords: string[]
  if (words.length === 1) {
    note(doubts, 'oneWord')
    // Written "Sample, Dr." with nothing else after the comma: the one word is the last name.
    firstWords = lastStart === 0 ? [] : words
    lastWords = lastStart === 0 ? words : []
  } else if (lastStart !== null) {
    firstWords = words.slice(0, lastStart)
    lastWords = words.slice(lastStart)
    if (firstWords.length === 0) note(doubts, 'oneWord')
    if (firstWords.length > 1 || lastWords.length > 1) note(doubts, 'manyWords')
  } else {
    let start = words.length - 1
    while (start > 1 && isParticle(words[start - 1])) start--
    firstWords = words.slice(0, start)
    lastWords = words.slice(start)
    if (words.length > 2) note(doubts, 'manyWords')
  }

  if (words.some(isParticle)) note(doubts, 'particle')
  if (words.some(isInitial)) note(doubts, 'initial')
  if (doubts.length === 0 && !words.every((w) => PLAIN_WORD.test(w))) note(doubts, 'characters')

  return {
    first: firstWords.join(' '),
    last: [...lastWords, ...ending].join(' '),
    check: doubts.length === 0 ? 'auto' : 'check',
    doubts,
  }
}

/**
 * The parts to show for a stored name in a form: the row's own when it is
 * split; else the rules' guess; else the whole line as the first name. The
 * placeholder of an account made ahead shows as empty.
 */
export function partsOf(member: { full_name: string; first_name?: string | null; last_name?: string | null }): { first: string; last: string } {
  if (member.first_name != null || member.last_name != null) return { first: member.first_name ?? '', last: member.last_name ?? '' }
  if (member.full_name === PAST_MEMBER_NAME) return { first: '', last: '' }
  const split = splitName(member.full_name)
  return split ? { first: split.first, last: split.last } : { first: tidyName(member.full_name), last: '' }
}
