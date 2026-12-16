// domain/news/winners.ts
//
// "Who won each section", for the one line on a Recent tournaments card and
// on a results row. Reads standings as the server computes them, with full
// names (decision 3); never a table of standings, which stays on the event's
// own results page.

export interface WinnerStanding {
  section: string
  place: number
  score: number
  full_name: string
}

export interface SectionWinners {
  section: string
  names: string[]
}

/** The most co-winners a line names before it counts them instead. */
const MOST_NAMED = 3

/**
 * The first-place players of each section, in the order the sections first
 * appear. A section nobody has scored in has no winner yet and is left out.
 */
export function sectionWinners(standings: readonly WinnerStanding[]): SectionWinners[] {
  const order: string[] = []
  const names = new Map<string, string[]>()
  for (const s of standings) {
    if (!order.includes(s.section)) order.push(s.section)
    if (s.place === 1 && s.score > 0) {
      const list = names.get(s.section) ?? []
      list.push(s.full_name)
      names.set(s.section, list)
    }
  }
  return order.filter((section) => names.has(section)).map((section) => ({ section, names: names.get(section)! }))
}

/** "Open: Avery Fixture · Under 1200: Jo Sample and Pat Example". Empty when nothing is decided. */
export function winnersLine(winners: readonly SectionWinners[]): string {
  return winners
    .map((w) => {
      if (w.names.length === 1) return `${w.section}: ${w.names[0]}`
      if (w.names.length <= MOST_NAMED) {
        return `${w.section}: ${w.names.slice(0, -1).join(', ')} and ${w.names[w.names.length - 1]}`
      }
      return `${w.section}: ${w.names.length} players tied for first`
    })
    .join(' · ')
}
