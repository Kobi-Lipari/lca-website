// src/pages/ScannerKitPage.tsx
//
// /scanner/kit (WS15 part 8, routed with scanner2): the printed notation
// kit, split by who it is for. A short page that links each sheet's PDF in
// public/kit and its print page (/scanner/kit/:sheet), tells directors where
// the scoresheets typed from the pairings print, gives the scanner's rules
// and how long a photo is kept, and credits the piece images' set as its
// licence asks (src/assets/pieces/cburnett/LICENSE.md).

import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Download, Printer } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { PageHero } from '@/components/PageHero'
import { KIT_FINE_PRINT, KIT_SHEETS, SCANNER_ADDRESS, type KitSheet, type KitSheetSlug } from '@/areas/scanner/components/kitSheets'
import { usePageTitle } from '@/hooks/usePageTitle'

/** What each sheet is, in a line. */
const ABOUT: Record<KitSheetSlug, string> = {
  'cheat-sheet': "How to write chess moves in five steps, with each piece's picture beside its letter and a famous finish to read.",
  'how-to-scan': 'Two cut-out cards: one for the TD table with the three steps, and photo tips to hand out with scoresheets.',
  'blank-scoresheet': 'The LCA scoresheet with the header as lines to write on: moves 1 to 50 on the front and 51 to 100 on the back.',
}

const sheet = (slug: KitSheetSlug) => KIT_SHEETS.find((s) => s.slug === slug) as KitSheet

function SheetRow({ item }: { item: KitSheet }) {
  return (
    <li data-kit-sheet={item.slug} className="rounded-xl border bg-card p-5 shadow-sm">
      <h3 className="font-semibold text-ink">{item.title}</h3>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{ABOUT[item.slug]}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button asChild size="sm" className="min-h-11">
          <a href={item.pdf} download>
            <Download className="size-4" aria-hidden="true" /> {item.title} (PDF)
          </a>
        </Button>
        <Button asChild variant="outline" size="sm" className="min-h-11">
          <Link to={`/scanner/kit/${item.slug}`}>
            <Printer className="size-4" aria-hidden="true" /> Open to print
          </Link>
        </Button>
      </div>
    </li>
  )
}

function Group({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-8 first:mt-0">
      <h2 id={id} className="mb-3 text-xl font-bold text-ink">{title}</h2>
      {children}
    </section>
  )
}

export function ScannerKitPage() {
  usePageTitle('Notation kit')
  return (
    <div>
      <PageHero
        title="The notation kit"
        subtitle="Scoresheets, a notation cheat sheet for kids and how-to-scan cards, ready to print on US Letter in black ink."
        backTo={{ to: '/scanner', label: 'Scoresheet scanner' }}
      />

      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <Group id="kit-players" title="For players and club nights">
          <ul className="space-y-4">
            <SheetRow item={sheet('blank-scoresheet')} />
          </ul>
        </Group>

        <Group id="kit-parents" title="For parents and coaches">
          <ul className="space-y-4">
            <SheetRow item={sheet('cheat-sheet')} />
            <SheetRow item={sheet('how-to-scan')} />
          </ul>
        </Group>

        <Group id="kit-directors" title="For tournament directors">
          <div className="rounded-xl border bg-card p-5 shadow-sm">
            <p className="text-sm leading-relaxed text-ink">
              Scoresheets with the event, round, board and both players typed in print from your event&apos;s print kit:
              open the event&apos;s pairings, choose Print, then Scoresheets under What to print. There is one sheet for each
              player of each board. Blank scoresheets are there too, and print before the round is published.
            </p>
            <Button asChild variant="outline" size="sm" className="mt-3 min-h-11">
              <Link to="/tournaments">Find your event</Link>
            </Button>
          </div>
        </Group>

        <Group id="kit-scanner" title="Scanning a sheet">
          <p className="text-sm leading-relaxed text-ink">
            Scan a scoresheet at <Link to="/scanner" className="font-semibold underline underline-offset-2">{SCANNER_ADDRESS}</Link>.
          </p>
          <p data-slot="fine-print" className="mt-2 text-sm leading-relaxed text-muted-foreground">{KIT_FINE_PRINT}.</p>
        </Group>

        <p data-slot="piece-credit" className="mt-10 border-t pt-4 text-xs leading-relaxed text-muted-foreground">
          Piece images: the cburnett set, as the lichess source carries it (
          <a href="https://github.com/lichess-org/lila" className="underline underline-offset-2">github.com/lichess-org/lila</a>
          ), under the{' '}
          <a href="https://www.gnu.org/licenses/gpl-2.0.txt" className="underline underline-offset-2">GNU General Public License, version 2 or later</a>.
        </p>
      </div>
    </div>
  )
}
