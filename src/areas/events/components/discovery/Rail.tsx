// src/areas/events/components/discovery/Rail.tsx
//
// The right column of the list at 1280px and wider until a row is picked
// (WS04, Tourn-List-Final note 4): New to tournaments?, Latest results (State champions
// while the Results button is hidden) and For organizers. The preview takes its place and Close brings it back; they
// share one 400px column and are never shown together. A link inside a run of
// words is underlined, never set apart by colour alone.
import { Link } from 'react-router-dom'

const LINK = 'inline-flex min-h-11 items-center font-medium text-ink underline underline-offset-2 hover:no-underline'

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="rounded-xl border border-hairline bg-surface p-4">
      <h2 className="mb-2 text-base font-semibold text-ink">{title}</h2>
      <div className="space-y-2 text-sm text-ink-muted">{children}</div>
    </section>
  )
}

export function Rail({ resultsOn = false }: { resultsOn?: boolean }) {
  return (
    <div className="space-y-4">
      <Card title="New to tournaments?">
        <p>An LCA event needs a current LCA membership. When you register online, it is added at checkout. Other events register on their organizer&apos;s site.</p>
        <p><Link to="/membership" className={LINK}>About LCA membership</Link>{' · '}<Link to="/contact" className={LINK}>Ask a question</Link></p>
      </Card>
      {resultsOn ? (
        <Card title="Latest results">
          <p>Finished events are on the Results tab.</p>
          <p><Link to="/tournaments?tab=results" className={LINK}>See the results</Link>{' · '}<Link to="/champions" className={LINK}>State champions</Link></p>
        </Card>
      ) : (
        <Card title="State champions">
          <p>Past winners of the state championships are on their own page.</p>
          <p><Link to="/champions" className={LINK}>State champions</Link></p>
        </Card>
      )}
      <Card title="For organizers">
        <p>Run a tournament in Louisiana? Add it to the Gulf South listing, or ask to run it with the LCA.</p>
        <p><Link to="/contact" className={LINK}>Contact the LCA</Link></p>
      </Card>
    </div>
  )
}
