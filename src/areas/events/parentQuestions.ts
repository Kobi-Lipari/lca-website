// src/areas/events/parentQuestions.ts
//
// The words of Questions parents ask, the guide on today's Scholastic page
// (behind parentGuide). The answers are kept general on purpose: they promise
// only what event pages show. The prices come from the one
// table checkout charges, so the guide never quotes another price.
import { FAMILY_PRICE, SCHOLASTIC_PRICE } from '@/areas/events/scholasticGuide'

export interface ParentQuestion {
  /** The question, as a parent would ask it. */
  q: string
  /** The answer, in plain words. */
  a: string
  /** A link drawn under the answer, when the answer points somewhere. */
  link?: { to: string; label: string }
}

/** The seven questions, in the order a parent meets them. The first is drawn open. */
export const PARENT_QUESTIONS: readonly ParentQuestion[] = [
  {
    q: 'What is a first tournament like?',
    a: 'Your child plays several games, called rounds, against players in the same section, usually children of a similar grade or strength. Nobody is knocked out, so your child plays every round. Plan to arrive about 30 minutes early to check in. Parents may come in as a round starts and wait outside once games begin, and many events give trophies or medals at the end.',
  },
  {
    q: 'Does my child need a US Chess membership?',
    a: "Only to play in a US Chess rated event. An unrated event usually doesn't need one, and it is a good first try. An LCA event's page says whether the event is rated.",
  },
  {
    q: 'How much does it cost?',
    a: `Each event sets its own entry fee. An LCA event's page shows it. Events the LCA runs also need an LCA membership: a Scholastic membership is $${SCHOLASTIC_PRICE} a year, and a Family membership is $${FAMILY_PRICE} a year. Partner events set their own fees on the organizer's site.`,
    link: { to: '/membership', label: 'See memberships' },
  },
  {
    q: 'What should we bring?',
    a: "Water, a snack, two pencils and a sweater, since playing halls can run cold. Pack something quiet to do between rounds. Bring a board, pieces and a clock only if the organizer asks for them.",
  },
  {
    q: 'How long does it take?',
    a: "Most scholastic events take most of a day. A game can last up to about an hour, and the next round usually starts when the last game of the round before it ends. An LCA event's page lists round times once they are set. For other events, ask the organizer.",
  },
  {
    q: 'What do rated and unrated mean?',
    a: "Rated games count toward an official US Chess rating. The new rating shows on the US Chess website after the tournament director reports the event, usually within a few days. Unrated games don't count toward a rating.",
  },
  {
    q: 'Who can I ask?',
    a: "On the day, ask the tournament director, who runs the event. Before then, write to the organizer or to the LCA.",
    link: { to: '/contact', label: 'Contact the LCA' },
  },
]
