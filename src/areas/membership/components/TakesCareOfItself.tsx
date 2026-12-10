// src/areas/membership/components/TakesCareOfItself.tsx
const PANELS = [
  { title: 'Auto-renew, if you want it', body: 'It is off unless you turn it on. You get an email a week before each charge.' },
  { title: 'Reminders', body: 'We email you 30 and 7 days before your membership ends, with a one-tap renew link that needs no password.' },
  { title: 'A check when you register', body: 'When an event needs a membership and someone in your order lacks one, you can add it in the same payment.' },
  { title: 'Give one as a gift', body: 'Buy a Scholastic or Adult membership for someone else.' },
] as const

export function TakesCareOfItself() {
  return (
    <section aria-labelledby="takes-care" className="mx-auto max-w-6xl px-6 py-10">
      <h2 id="takes-care" className="text-2xl font-bold text-ink">Membership that takes care of itself</h2>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2">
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
