// src/areas/support/components/SupportAnswers.tsx
//
// Common answers on the Support page, above the login card, so a visitor gets help without logging in. Each answer says
// only what the site does: the Forgot password page sends a link to set or reset a password, a membership lasts one
// year and renewing early adds the year on top, the Register form on an event page asks a visitor to log in or create
// an account, Pay now opens the payment page of an entry, the US Chess ID and the email are edited under Profile in
// My LCA, and a club is listed or updated through the Contact page or Suggest a club. Closed to start, one at a time
// opened by the visitor, in the same details style as the Membership page's questions.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

const LINK = 'font-medium text-ink underline underline-offset-2'

const ANSWERS: ReadonlyArray<{ q: string; a: ReactNode }> = [
  {
    q: 'How do I reset my password?',
    a: (
      <>
        Open <Link to="/forgot-password" className={LINK}>Forgot password</Link>, enter your email, and we send a link to it to set or reset your password.
      </>
    ),
  },
  {
    q: 'How do I renew my membership?',
    a: (
      <>
        Log in, open <Link to="/membership" className={LINK}>Membership</Link>, choose your membership and pay by card. A membership lasts one year, and renewing early adds the year on top of the time you have left.
      </>
    ),
  },
  {
    q: 'How do I register for a tournament?',
    a: (
      <>
        Open the event on the <Link to="/tournaments" className={LINK}>Tournaments</Link> page. If it takes entries on this site, use the Register form on its page. You will be asked to log in or create an account. An event run by another group is registered for on that group&rsquo;s own page.
      </>
    ),
  },
  {
    q: 'What does the Pay now button do?',
    a: 'Pay now sits next to an entry you have not paid for yet. It opens the payment page for that entry, where you pay by card. Once the entry is paid, the button goes away.',
  },
  {
    q: 'Where does my US Chess ID go?',
    a: 'On your profile. Log in, open My LCA, and edit your Profile. Enter your US Chess ID there, or when you create your account. Your US Chess membership is renewed with US Chess, not here.',
  },
  {
    q: 'How do I change my email address?',
    a: 'Log in, open My LCA, choose Profile, then Change email. Enter the new address and your password, then save. We send a link to the new address, and your email does not change until you open it. If a link also arrives at your current address, open both. If you cannot sign in, write to us and an LCA admin can change it.',
  },
  {
    q: 'Who do I contact to list or update a club?',
    a: (
      <>
        Write to us on the <Link to="/contact?subject=club" className={LINK}>Contact page</Link> with the subject &ldquo;List or update your club&rdquo;, or <Link to="/clubs/suggest" className={LINK}>suggest a club</Link>.
      </>
    ),
  },
]

export function SupportAnswers() {
  return (
    <section aria-labelledby="support-answers" className="mb-8">
      <h2 id="support-answers" className="text-xl font-bold text-ink">Common answers</h2>
      <p className="mt-1 text-sm text-muted-foreground">No login needed. If your answer is not here, write to us below.</p>
      <div className="mt-4 divide-y rounded-xl border bg-card">
        {ANSWERS.map((item) => (
          <details key={item.q} className="group px-5">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 py-3 font-semibold text-ink"><span>{item.q}</span><span aria-hidden="true" data-open-mark="" className="text-muted-foreground group-open:rotate-45">+</span></summary>
            <p className="pb-4 text-sm text-muted-foreground">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
