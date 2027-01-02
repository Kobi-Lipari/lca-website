// src/areas/governance/components/ContentsRail.tsx
//
// The bylaws reader's contents (WS14). On a wide screen it is a sticky rail
// on the left whose current entry carries a bar and a fill as well as its
// words; the current entry says so with aria-current="location". On a phone
// it is a pinned bar that opens a sheet holding the same links, the change
// log and the PDF.
import { useEffect, useState, type ReactNode } from 'react'
import { ListTree } from 'lucide-react'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

export interface ContentsItem {
  id: string
  label: string
  /** A part of the entry above it, set in from it. */
  sub?: boolean
}

/** The id of the entry whose section is on screen: the last one whose top has passed a line a little below the top. */
function useCurrentSection(ids: readonly string[]): string | null {
  const [current, setCurrent] = useState<string | null>(ids[0] ?? null)
  const key = ids.join('|')
  useEffect(() => {
    // The sections are looked up at each read: some arrive after the page does. A part that sticks beside the text (the
    // change log on a wide screen) is at the top however far the page has been scrolled, so it is never read as the part
    // the reader is in.
    const read = () => {
      const sections = ids.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => el !== null && getComputedStyle(el).position !== 'sticky')
      if (sections.length === 0) return
      let found = sections[0].id
      for (const el of sections) if (el.offsetParent !== null && el.getBoundingClientRect().top <= 120) found = el.id
      setCurrent(found)
    }
    read()
    window.addEventListener('scroll', read, { passive: true })
    window.addEventListener('resize', read)
    // Text that loads changes the page's height, so read again then.
    const grown = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read)
    grown?.observe(document.body)
    return () => {
      window.removeEventListener('scroll', read)
      window.removeEventListener('resize', read)
      grown?.disconnect()
    }
    // The key stands for the ids.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return current
}

function Links({ items, current, onGo }: { items: readonly ContentsItem[]; current: string | null; onGo?: () => void }) {
  return (
    <ul>
      {items.map((item) => {
        const on = item.id === current
        return (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              onClick={onGo}
              aria-current={on ? 'location' : undefined}
              className={cn(
                'flex min-h-11 items-center border-l-4 px-3 py-2 text-sm',
                item.sub && 'pl-6',
                on ? 'border-brand-navy bg-muted font-semibold text-ink' : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {item.label}
            </a>
          </li>
        )
      })}
    </ul>
  )
}

export function ContentsRail({ items, pdf, children }: {
  items: readonly ContentsItem[]
  /** The generated or uploaded PDF of the text, when there is one. */
  pdf?: { href: string; label: string } | null
  /** What the phone's sheet holds under the links, the change log. */
  children?: ReactNode
}) {
  const current = useCurrentSection(items.map((i) => i.id))
  const [open, setOpen] = useState(false)
  const pdfLink = pdf && (
    <a href={pdf.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-medium text-ink underline underline-offset-2">
      {pdf.label}
    </a>
  )
  return (
    <>
      <nav aria-label="Contents" className="sticky top-24 hidden w-52 flex-shrink-0 self-start lg:block">
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Contents</p>
        <Links items={items} current={current} />
        {pdfLink && <div className="mt-3 border-t pt-2">{pdfLink}</div>}
      </nav>
      <div className="sticky top-0 z-30 -mx-4 border-b bg-background px-4 py-1 sm:-mx-6 sm:px-6 lg:hidden [@media(max-height:500px)]:static">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-ink">
              <ListTree className="size-4" aria-hidden="true" />
              Contents
            </button>
          </DialogTrigger>
          <DialogContent className="top-auto bottom-0 max-h-[80vh] translate-y-0 overflow-y-auto rounded-t-xl sm:rounded-t-xl" data-testid="contents-sheet">
            <DialogTitle>Contents</DialogTitle>
            <DialogDescription className="sr-only">Jump to a part of the page, or open the change log and the PDF.</DialogDescription>
            <nav aria-label="Contents sheet">
              <Links items={items} current={current} onGo={() => setOpen(false)} />
            </nav>
            {children}
            {pdfLink}
            <DialogClose asChild>
              <button type="button" className="min-h-11 rounded-md border px-4 text-sm">Close</button>
            </DialogClose>
          </DialogContent>
        </Dialog>
      </div>
    </>
  )
}
