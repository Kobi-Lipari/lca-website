// src/areas/membership/components/MembershipQuestions.tsx
//
// Six questions, the first two open. The refund question joins only once the
// board has written the rule, so it is not here.
import { FAMILY_MEMBERSHIP_CHILDREN as FAMILY_COVERED_CHILDREN } from '@domain/households/family'

const QUESTIONS: ReadonlyArray<{ q: string; a: string }> = [
  {
    q: 'Is this the same as US Chess membership?',
    a: 'No. LCA membership is separate from US Chess membership, which you renew with US Chess. Your US Chess ID goes on your LCA profile.',
  },
  {
    q: 'When does my membership end?',
    a: 'One year from the day you join. Renewing early adds a year on top of the time you have left, so it never loses you time.',
  },
  { q: 'Do I need to be a member to play in LCA events?', a: 'Yes, for the tournaments LCA runs. Entry fees are the same for everyone.' },
  {
    q: 'Who counts as a child on the Family membership?',
    a: `Family covers you and up to ${FAMILY_COVERED_CHILDREN} children. We never ask for a grade, a birthdate or a child’s email.`,
  },
  { q: 'Are there any fees on top of the price?', a: 'No. The price you see is what you pay.' },
]

export function MembershipQuestions() {
  return (
    <section aria-labelledby="questions" className="mx-auto max-w-3xl px-4 sm:px-6 py-10">
      <h2 id="questions" className="text-2xl font-bold text-ink">Questions</h2>
      <div className="mt-4 divide-y rounded-xl border bg-card">
        {QUESTIONS.map((item, i) => (
          <details key={item.q} open={i < 2} className="group px-5">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 py-3 font-semibold text-ink"><span>{item.q}</span><span aria-hidden="true" data-open-mark="" className="text-muted-foreground group-open:rotate-45">+</span></summary>
            <p className="pb-4 text-sm text-muted-foreground">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
