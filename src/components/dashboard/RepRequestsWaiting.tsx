// src/components/dashboard/RepRequestsWaiting.tsx
//
// My LCA's line for each request to be a club's rep that nobody has answered yet, so a person who asked can see it
// arrived. Nothing is drawn when none waits.
export function RepRequestsWaiting({ requests }: { requests: ReadonlyArray<{ clubName: string; askedOn: string }> }) {
  if (requests.length === 0) return null
  return (
    <ul aria-label="Requests waiting for an answer" className="mb-8 space-y-2">
      {requests.map((r) => (
        <li key={r.clubName} className="rounded-xl border bg-card p-4 text-sm text-ink [overflow-wrap:anywhere]">
          You asked on {r.askedOn} to be a rep of {r.clubName}. You&apos;ll get an email with the answer.
        </li>
      ))}
    </ul>
  )
}
