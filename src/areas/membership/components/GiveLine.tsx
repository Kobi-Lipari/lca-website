// src/areas/membership/components/GiveLine.tsx
//
// One quiet line near the end of the page. No fund, goal, bar or amount.
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'

export function GiveLine() {
  return (
    <section aria-labelledby="give-line" className="mx-auto max-w-3xl px-4 sm:px-6 pb-14">
      <div className="flex flex-col items-start gap-3 rounded-xl border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="give-line" className="font-semibold text-ink">Want to give beyond your dues?</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Most people support LCA by joining and playing. If you&rsquo;d like to give more, you can.
          </p>
        </div>
        <Button asChild variant="outline" className="h-11 shrink-0 px-5">
          <Link to="/give">Donate</Link>
        </Button>
      </div>
    </section>
  )
}
