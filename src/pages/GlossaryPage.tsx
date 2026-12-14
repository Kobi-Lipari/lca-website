// src/pages/GlossaryPage.tsx
//
// Chess words in plain English (the glossary switch). One list, each word with its meaning, and an address for each so
// a page can link to it.
import { PageHero } from '@/components/PageHero'
import { usePageTitle } from '@/hooks/usePageTitle'
import { GLOSSARY_ENTRIES } from '@/areas/glossary/words'

export function GlossaryPage() {
  usePageTitle('Chess words')
  return (
    <div>
      <PageHero
        title="Chess words"
        trail={[{ label: 'Home', to: '/' }, { label: 'Glossary' }]}
        subtitle="The words you will see on tournament and club pages, in plain English."
      />
      <section className="mx-auto max-w-3xl px-6 py-10">
        <dl className="divide-y divide-border">
          {GLOSSARY_ENTRIES.map((entry) => (
            <div key={entry.id} id={entry.id} className="scroll-mt-24 py-4">
              <dt className="text-lg font-bold text-ink">{entry.term}</dt>
              <dd className="mt-1 text-base leading-relaxed text-muted-foreground">{entry.plain}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  )
}
