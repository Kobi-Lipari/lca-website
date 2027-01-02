// src/areas/membership/components/TakesCareOfItself.tsx
// Only what is true today. Auto-renew, renewal reminders with a one-tap link, a
// check when registering, gift memberships and the member card are not built
// yet; test/unit/membership-copy.test.ts fails if their words come back
// before the features do.
const PANELS = [
  { title: 'One year from the day you join', body: 'A membership lasts one year. Renewing early adds a year on top of the time you have left, so it never loses you time.' },
  { title: 'Your status is on your profile', body: 'Sign in to see whether your membership is active and when it ends.' },
  { title: 'Pay by card, securely', body: 'You pay through Stripe. LCA never sees or stores your card number.' },
] as const

export function TakesCareOfItself() {
  return (
    <section aria-labelledby="how-it-works" className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
      <h2 id="how-it-works" className="text-2xl font-bold text-ink">How membership works</h2>
      <ul className="mt-6 grid gap-4 sm:grid-cols-3">
        {PANELS.map((panel) => (
          <li key={panel.title} className="rounded-xl border bg-card p-5">
            <h3 className="font-semibold text-ink">{panel.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{panel.body}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
