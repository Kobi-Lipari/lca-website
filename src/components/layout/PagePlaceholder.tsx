// src/components/layout/PagePlaceholder.tsx
//
// The page while its code is on its way (switch loadingShapes, look and feel
// review change 6): the page's own header at once, with its name where the
// address gives it, and quiet shapes where the list or the words will land.
// src/App.tsx draws it as the pages' fallback, HeritageLayout for a move
// between the About pages, and the two sign-in guards while a session is
// read. It is drawn with the same PageHero the pages use, so the header has
// the height and the title the place they will have.
//
// It holds the window's height and carries data-loading-line, as the line it
// replaces did: the footer waits (src/index.css) and the focus is not moved
// to a heading until the page's own arrives (src/lib/routeFocus.ts). The tab
// says the page's name from the start, and the site's own when it goes, as
// usePageTitle leaves it. The shapes are still and hidden from a
// screen reader, which hears the one status line.
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { LoadingDetail, LoadingRows } from '@/components/layout/LoadingRows'
import { PageHero } from '@/components/PageHero'
import { HeritageLayoutContext } from '@/contexts/heritage-layout'
import { FEATURES } from '@/lib/features'
import { pagePlaceholder } from '@/lib/pagePlaceholders'
import { SITE_NAME, tabTitle } from '@/lib/pageNames'
import { cn } from '@/lib/utils'

/** A bar on the navy header, as tall as the line of words it stands for. */
function HeaderBar({ className }: { className: string }) {
  return <span aria-hidden="true" data-loading-bar="navy" className={cn('inline-block rounded align-middle', className)} />
}

export function PagePlaceholder() {
  const { pathname } = useLocation()
  const shape = pagePlaceholder(pathname, FEATURES)
  const { title } = shape
  useEffect(() => {
    if (!title) return
    document.title = tabTitle(title)
    return () => { document.title = SITE_NAME }
  }, [title])

  return (
    <div data-loading-line="" data-page-hold="" data-page-placeholder={shape.body} className="min-h-[calc(100vh-var(--header-h,64px))]">
      <p role="status" aria-live="polite" className="sr-only">{title ? `Loading ${title}…` : 'Loading…'}</p>
      {shape.header && (
        <HeritageLayoutContext.Provider value={shape.heritage ?? false}>
          <PageHero
            title={title ?? <><span className="sr-only">Loading</span><HeaderBar className="h-6 w-56 max-w-full" /></>}
            trail={shape.trail}
            subtitle={shape.line ? <HeaderBar className="h-3 w-72 max-w-full" /> : undefined}
            size={shape.wide ? 'compact' : 'default'}
            wide={shape.wide}
            photo={shape.photo}
          >
            {shape.filters ? <HeaderBar className="h-11 w-full max-w-md" /> : undefined}
          </PageHero>
        </HeritageLayoutContext.Provider>
      )}
      <div className={cn('mx-auto', shape.body === 'card' ? 'py-12' : 'py-8', shape.wide ? 'max-w-[1480px] px-4 sm:px-6' : 'max-w-6xl px-4 sm:px-6')}>
        {shape.body === 'list' && <LoadingRows count={6} />}
        {shape.body === 'detail' && <LoadingDetail />}
        {shape.body === 'card' && (
          <div aria-hidden="true" className="mx-auto max-w-md space-y-4 rounded-xl border border-hairline bg-surface p-6">
            <span data-loading-bar="" className="block h-5 w-1/3 rounded" />
            <span data-loading-bar="" className="block h-11 w-full rounded-md" />
            <span data-loading-bar="" className="block h-11 w-full rounded-md" />
            <span data-loading-bar="" className="block h-11 w-full rounded-lg" />
          </div>
        )}
      </div>
    </div>
  )
}
