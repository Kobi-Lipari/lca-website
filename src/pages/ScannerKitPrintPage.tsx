// src/pages/ScannerKitPrintPage.tsx
//
// /scanner/kit/:sheet (WS15 part 8, routed with scanner2): one sheet of the
// printed notation kit as a page to print on US Letter, the page the kit's
// PDF is made from (scripts/kit-pdfs.ts writes public/kit/*.pdf from it).
//   /scanner/kit/cheat-sheet       the kids' notation cheat sheet
//   /scanner/kit/how-to-scan       the two cut-out cards
//   /scanner/kit/blank-scoresheet  the blank LCA scoresheet, front and back
// On screen, a line above the sheet goes back to the kit and prints; it is
// left off the paper, as are the site's header and footer.

import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Printer } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { CheatSheet } from '@/areas/scanner/components/CheatSheet'
import { HowToScanCards } from '@/areas/scanner/components/HowToScanCards'
import { KitPageStyle } from '@/areas/scanner/components/KitPage'
import { ScoresheetSheet } from '@/areas/scanner/components/ScoresheetSheet'
import { kitSheet, type KitSheetSlug } from '@/areas/scanner/components/kitSheets'
import { usePageTitle } from '@/hooks/usePageTitle'

function Sheet({ slug }: { slug: KitSheetSlug }) {
  if (slug === 'cheat-sheet') return <CheatSheet />
  if (slug === 'how-to-scan') return <HowToScanCards />
  return <ScoresheetSheet />
}

export function ScannerKitPrintPage() {
  const { sheet: slug } = useParams<{ sheet: string }>()
  const sheet = kitSheet(slug)
  usePageTitle(sheet ? `Print · ${sheet.title}` : 'Notation kit')

  if (!sheet) {
    return (
      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-12">
        <h1 className="text-2xl font-bold text-ink">We couldn&apos;t find that sheet</h1>
        <p className="mt-2 text-muted-foreground">The notation kit lists every sheet you can print.</p>
        <Button asChild variant="outline" className="mt-4 min-h-11">
          <Link to="/scanner/kit">Open the notation kit</Link>
        </Button>
      </div>
    )
  }

  return (
    <div data-kit-ready="" className="mx-auto max-w-4xl px-4 py-8 sm:px-6 print:max-w-none print:px-0 print:py-0 print:text-black">
      <KitPageStyle />
      <div className="mb-6 flex flex-wrap items-center gap-3 print:hidden">
        <Button asChild variant="outline" size="sm" className="min-h-11">
          <Link to="/scanner/kit"><ArrowLeft className="size-4" /> Notation kit</Link>
        </Button>
        <h1 className="text-lg font-bold text-ink">{sheet.title}</h1>
        <Button type="button" size="sm" className="ml-auto min-h-11" onClick={() => window.print()}>
          <Printer className="size-4" /> Print
        </Button>
      </div>
      <p className="mb-4 text-sm text-muted-foreground print:hidden">
        Prints on US Letter at 100%, in black ink.{sheet.slug === 'blank-scoresheet' ? ' Print on both sides: moves 51 to 100 are on the back.' : ''}
      </p>
      <Sheet slug={sheet.slug} />
    </div>
  )
}
