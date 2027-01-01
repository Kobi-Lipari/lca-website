// src/areas/events/components/discovery/FeedBlock.tsx
//
// The calendar feed, as one block of its own (it matters least, so it comes last): what the link does in plain
// words, and the link, a webcal:// address that opens the visitor's calendar app. The page draws it only when one
// state is chosen and nothing narrower, since the feed holds the days, the type and that one state, and no more.
export function FeedBlock({ href }: { href: string }) {
  return (
    <section aria-label="Calendar feed" className="rounded-xl border border-hairline bg-surface p-4 print:hidden">
      <h2 className="mb-2 text-base font-semibold text-ink">Calendar feed</h2>
      <div className="space-y-2 text-sm text-ink-muted">
        <p>Add these tournaments to Apple Calendar, Outlook or another calendar app. The list updates itself.</p>
        <p><a href={href} className="inline-flex min-h-11 items-center font-medium text-ink underline underline-offset-2 hover:no-underline">Subscribe to this list</a></p>
      </div>
    </section>
  )
}
