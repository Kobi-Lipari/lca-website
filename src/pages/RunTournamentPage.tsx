// src/pages/RunTournamentPage.tsx
//
// Run a tournament, at /run-a-tournament: a public page for an organizer who
// wants an event on the LCA calendar. It says what to send and where, who
// to contact, and gives a button into the director tools in My LCA. It says
// only what the site already does: events are listed from the details an
// organizer sends, an event run by another group shows as a partner event,
// and an LCA event's director sets it up in My LCA. Every address comes from
// the navigation model.
import { Link } from 'react-router-dom'
import { PageHero } from '@/components/PageHero'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/usePageTitle'
import { ACTION_SIZE } from '@/lib/brand'
import { navEntry } from '@/lib/nav'
import { useContactEmail } from '@/lib/siteSettings'
import { cn } from '@/lib/utils'

/** The details the calendar holds for an event, in the order the listing form asks for them. */
const DETAILS = [
  'The tournament title',
  'The start date, and the end date if it runs more than one day',
  'The city and state, and the venue',
  'Who is organizing it',
  'A link to the event page',
  'The rating system, such as US Chess regular',
  'Who can play, such as open to all or kindergarten to 12th grade',
  'A contact for players: an email address, a phone number or a name',
] as const

const LINK = 'font-semibold text-ink underline underline-offset-4'

export function RunTournamentPage() {
  usePageTitle('Run a tournament')
  const contact = navEntry('contact')
  const email = navEntry('email')
  // The Organization details address when the owner has filled it in, else the one the site has always shown.
  const address = useContactEmail(email.label)
  const myLca = navEntry('myLca')
  const tournaments = navEntry('tournaments')
  return (
    <div>
      <PageHero
        title="Run a tournament"
        subtitle="How to get your event on the LCA calendar, so players across Louisiana can find it."
        trail={[{ label: 'Home', to: '/' }, { label: tournaments.label, to: tournaments.href ?? '/' }, { label: 'Run a tournament' }]}
      />
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <section aria-labelledby="steps-heading">
          <h2 id="steps-heading" className="text-xl font-bold text-ink">List or sanction an event</h2>
          <ol className="mt-5 space-y-6">
            <li>
              <h3 className="text-base font-semibold text-ink">1. Gather the details</h3>
              <p className="mt-1 text-ink-muted">Have these ready:</p>
              <ul className="mt-2 list-disc space-y-1 pl-6 text-ink">
                {DETAILS.map((d) => <li key={d}>{d}</li>)}
              </ul>
            </li>
            <li>
              <h3 className="text-base font-semibold text-ink">2. Send them to LCA</h3>
              <p className="mt-1 text-ink">
                Use the <Link to={contact.href ?? '/'} className={LINK}>contact form</Link> or write to{' '}
                <a href={`mailto:${address}`} className={LINK}>{address}</a>. Say whether you are asking for the event to be sanctioned by LCA or only listed.
              </p>
            </li>
            <li>
              <h3 className="text-base font-semibold text-ink">3. See it on the calendar</h3>
              <p className="mt-1 text-ink">
                LCA adds the event to the calendar on the <Link to={tournaments.href ?? '/'} className={LINK}>Tournaments</Link> page. An event run by another group shows with a Partner event label.
              </p>
            </li>
            <li>
              <h3 className="text-base font-semibold text-ink">4. Keep it up to date</h3>
              <p className="mt-1 text-ink">If a date, venue or link changes, send the new details the same way.</p>
            </li>
          </ol>
        </section>

        <section aria-labelledby="directors-heading" className="mt-10 rounded-[10px] border border-hairline bg-surface-2 p-5">
          <h2 id="directors-heading" className="text-xl font-bold text-ink">Directing an LCA event?</h2>
          <p className="mt-2 text-ink">
            The tools for an event you direct are in My LCA. You will be asked to log in.
          </p>
          <Button asChild variant="gold" className={cn(ACTION_SIZE, 'mt-4')}>
            <Link to={myLca.href ?? '/'}>Open My LCA</Link>
          </Button>
        </section>

        <section aria-labelledby="questions-heading" className="mt-10">
          <h2 id="questions-heading" className="text-xl font-bold text-ink">Questions first?</h2>
          <p className="mt-2 text-ink">
            <Link to={contact.href ?? '/'} className={LINK}>Contact LCA</Link> and tell us about the event you have in mind.
          </p>
        </section>
      </div>
    </div>
  )
}
