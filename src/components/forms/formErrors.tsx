// src/components/forms/formErrors.tsx
//
// One way to show what is wrong with a form, the way Suggest a club does it (src/areas/clubs/components/SuggestClubForm.tsx):
// every problem in plain words under its field, the focus moved to the first field that needs a change, the field marked
// invalid and tied to its words. On top of that, a summary at the head of the form that names each problem and links to
// its field, and a line above the send button for a failure that is not about one field (the connection, the server).
// Contact, Create account and Log in use these; they change how a message is shown, never what a form sends or which
// values it accepts. The shared rules and classes are in formErrorRules.ts.
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { errorId, focusField, type FieldProblem } from '@/components/forms/formErrorRules'

/** A problem under its field, in words, which the field names as its description. */
export function FieldError({ field, problems }: { field: string; problems: readonly FieldProblem[] }) {
  const problem = problems.find((p) => p.field === field)
  if (!problem) return null
  return <p id={errorId(field)} className="mt-1.5 text-sm font-semibold text-destructive">{problem.words}</p>
}

/**
 * The summary at the head of a form. Its box is on the page before any words come, so a screen reader reads them out when
 * they arrive; empty, it takes no room. Each line is a link that moves the focus to its field.
 */
export function ErrorSummary({ problems }: { problems: readonly FieldProblem[] }) {
  return (
    <div role="alert" data-slot="error-summary">
      {problems.length > 0 && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <h2 className="font-semibold">
            {problems.length === 1 ? 'There is 1 thing to change' : `There are ${problems.length} things to change`}
          </h2>
          <ul className="mt-1.5 list-disc space-y-1 pl-5">
            {problems.map((p) => (
              <li key={p.field}>
                <a
                  href={`#${p.field}`}
                  className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2 hover:no-underline"
                  onClick={(e) => { e.preventDefault(); focusField(p.field) }}
                >
                  {p.words}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/**
 * A failure that is not about one field, said just above the send button so it is in sight wherever the button is. The
 * box is on the page before the words come, and is read out when they do; empty, it takes no room.
 */
export function SendFailure({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <div role="alert" className={cn('break-words text-sm font-semibold text-destructive', children ? 'mb-2' : undefined, className)}>
      {children}
    </div>
  )
}
