// src/areas/events/scholasticGuide.ts
//
// The words of the Scholastic page's guide for parents (Schol-Final, with the
// questions from Schol-A): the day, what to bring, the chess words, the
// sections, the costs and what LCA keeps about a child. They sit in one file
// so the page and its tests read the same lists. The times are a sample day,
// marked Sample on the page; "~" marks a round that starts when the one
// before it ends.
import { MEMBERSHIP_TIER_PRICES } from '@domain/membership/tiers'

export interface DayStep {
  time: string
  title: string
  note: string
}

/** A sample scholastic day, from check-in to awards. */
export const SAMPLE_DAY: readonly DayStep[] = [
  { time: '7:45 AM', title: 'Check in', note: "Give your child's name at the front table. Running late? Tell the tournament director (the number is on the event page)." },
  { time: '8:45 AM', title: 'Welcome and rules talk', note: 'The director explains touch-move, raising a hand for help and where parents wait.' },
  { time: '9:00 AM', title: 'Round 1', note: "Find your child on the pairings: board number and color. You may go in to help them settle." },
  { time: '~10:15 AM', title: 'Round 2', note: 'Starts when the last round 1 game ends.' },
  { time: '~11:30 AM', title: 'Round 3', note: 'Starts when the last round 2 game ends.' },
  { time: '12:30 PM', title: 'Lunch', note: 'Pack lunch, or check the event page for food nearby.' },
  { time: '~1:15 PM', title: 'Round 4', note: 'Starts when the last round 3 game ends.' },
  { time: '~2:30 PM', title: 'Round 5', note: 'Starts when the last round 4 game ends.' },
  { time: '~3:45 PM', title: 'Awards', note: 'Trophies for the top finishers in each section. Standings go up on this site the same day.' },
]

export interface BringItem {
  id: string
  group: 'child' | 'you'
  label: string
}

export const WHAT_TO_BRING: readonly BringItem[] = [
  { id: 'pencils', group: 'child', label: 'Two sharpened pencils' },
  { id: 'water', group: 'child', label: 'Water bottle and snacks' },
  { id: 'sweater', group: 'child', label: 'A sweater: halls run cold' },
  { id: 'book', group: 'child', label: 'A book for between rounds' },
  { id: 'set', group: 'child', label: 'A chess set and clock, only if the event page asks' },
  { id: 'uscf', group: 'you', label: 'US Chess ID (rated events)' },
  { id: 'lunch', group: 'you', label: 'Lunch, or a plan for it' },
  { id: 'charger', group: 'you', label: 'Phone charger' },
]

export interface GlossaryTerm {
  term: string
  plain: string
}

/** Chess words in plain English, in the order a parent meets them. */
export const CHESS_WORDS: readonly GlossaryTerm[] = [
  { term: 'G/30+5', plain: '30 minutes each, plus 5 seconds per move. A game can last about an hour.' },
  { term: 'Section', plain: 'The group your child plays in, set by grade (such as K-5) or by rating.' },
  { term: 'Bye', plain: 'A round with no game. You can ask for one when you register if you will miss a round.' },
  { term: 'Rated', plain: 'The games count toward an official US Chess rating, which needs a US Chess membership.' },
  { term: 'Touch-move', plain: 'A player who touches their own piece on purpose must move it. Saying "I adjust" first lets them straighten one.' },
  { term: 'Notation', plain: 'Writing down each move. Many scholastic sections do not require it; the event page says.' },
]

export interface GradeBand {
  id: string
  label: string
  /** The hue token's name; a hue only ever marks a band beside the band's words. */
  hue: 'coral' | 'mint' | 'sky' | 'grape'
  note: string
}

/** The grade bands the page's chips and the honor roll use. */
export const GRADE_BANDS: readonly GradeBand[] = [
  { id: 'k-5', label: 'K-5', hue: 'coral', note: 'Kindergarten through 5th grade' },
  { id: '6-8', label: '6-8', hue: 'mint', note: '6th through 8th grade' },
  { id: '9-12', label: '9-12', hue: 'sky', note: 'Grades 9 through 12' },
  { id: 'k-12', label: 'K-12', hue: 'grape', note: 'Any grade, kindergarten through grade 12' },
]

/** The grade band a section or title names ("K-5", "K-12", "6-8"), or null when it names none. */
export function bandOf(text: string): GradeBand | null {
  const normal = text.toLowerCase().replace(/[–—]/g, '-').replace(/\s+/g, '')
  return GRADE_BANDS.find((b) => normal.includes(b.id)) ?? null
}

/** The yearly prices a parent weighs, from the one table checkout charges. */
export const SCHOLASTIC_PRICE = MEMBERSHIP_TIER_PRICES.scholastic
export const FAMILY_PRICE = MEMBERSHIP_TIER_PRICES.family

/**
 * What LCA keeps about a child, exactly. The page prints this list and
 * nothing else; test/unit/scholastic-fields.test.ts holds it to the fields
 * the registration form asks for.
 */
export const KEPT_ABOUT_CHILD: readonly string[] = [
  'First and last name',
  'A US Chess ID, only if you give one',
  'The yes or no confirmations of eligibility',
]

/** The questions parents ask, kept as picked (Schol-A). */
export const QUESTIONS: readonly { q: string; a: string }[] = [
  { q: 'My child has never played in a tournament. Is that OK?', a: 'Yes. Scholastic events are full of first-timers, and nobody is knocked out, so your child plays every round.' },
  { q: 'Does my child need a US Chess membership?', a: 'Only for events marked as US Chess rated. The event page says which.' },
  { q: 'Can I register two or three kids at once?', a: 'Yes. Add your children to your LCA account, then register everyone in one checkout, each in their own section.' },
  { q: 'Can I watch the games?', a: 'Parents and coaches may come in at the start of a round to help players settle, and wait outside once games begin. It keeps play quiet and fair.' },
  { q: 'What if my child loses every game?', a: "It happens, and it's how everyone starts. Your child still plays every round. Ask about one good move on the drive home." },
  { q: 'We have to leave early. What do we do?', a: "Ask for a bye for the rounds you will miss when you register, or tell the director before you go, so no one waits at an empty board." },
  { q: 'When do results appear?', a: 'Standings go up on this site the same day. For rated events, the new rating appears at US Chess after the director reports the event.' },
]
