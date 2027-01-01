// src/areas/governance/components/TournamentRules.tsx
//
// The tournament rules the Bylaws page holds, the same words wherever they
// are drawn.
import { GlossaryLink } from '@/areas/glossary'

const RULES = [
  { title: 'Tournament rules', text: <>All <GlossaryLink id="sanctioned">LCA-sanctioned</GlossaryLink> tournaments are run under the US Chess Official Rules of Chess. The time control (how much time each player gets), how players are paired, and how ties are broken are listed on each tournament's page.</> },
  { title: 'Electronic devices', text: 'Electronic devices capable of chess analysis must be turned off and stored out of reach during play. Violation may result in forfeiture of the game.' },
  { title: 'Code of conduct', text: 'All participants are expected to behave respectfully toward opponents, directors, and spectators. Unsportsmanlike conduct may result in removal from the tournament without refund.' },
  { title: 'Appeals', text: 'Rulings by the tournament director may be appealed to the appeals committee. Appeals must be submitted in writing within 30 minutes of the disputed ruling.' },
]

/** `first` and `rest` are the looks of the first heading and of the ones under it. */
export function TournamentRules({ first, rest }: { first: string; rest: string }) {
  return RULES.map((r, i) => (
    <div key={r.title}>
      {i === 0 ? <h2 className={first}>{r.title}</h2> : <h3 className={rest}>{r.title}</h3>}
      <p>{r.text}</p>
    </div>
  ))
}
