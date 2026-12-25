// src/areas/clubs/components/DirectoryLoading.tsx
//
// The Clubs directory while its list is on its way (and when it could not be
// asked for): the page's header at once, the place for the controls, the map
// and the first cards held by quiet blocks of the height the real ones have,
// and under the header one line in words. It is drawn by src/pages/ClubsIndexPage.tsx
// before the directory's own chunk is fetched, so it takes nothing from it.
import { DIRECTORY_TITLE } from '@/areas/clubs/directoryWords'
import { mapSource } from '@/areas/clubs/directoryPins'
import { useNarrowScreen } from '@/areas/clubs/narrowScreen'
import { PageHero } from '@/components/PageHero'
import { LOADING_BLOCK, LoadingBar, LoadingRows } from '@/components/layout/LoadingRows'
import { PageHold } from '@/components/layout/PageHold'
import { FEATURES } from '@/lib/features'
import { pageTrail } from '@/lib/pageNames'
import { cn } from '@/lib/utils'

const TRAIL = pageTrail('clubs')
const SUBTITLE = 'Find the nearest club, or look around the whole state.'
const FRAME = 'mx-auto max-w-[1480px] px-4 py-6 sm:px-6'

/** The header, then the words (and a button once it is slow or has failed), then, while it waits, the blocks. */
export function DirectoryLoading({ words, button, failed = false }: { words: string; button?: React.ReactNode; failed?: boolean }) {
  const narrow = useNarrowScreen()
  // The directory's own rule: the phone layout (the small header) and the map's place come only where there is a map.
  const hasMap = FEATURES.clubsOwnMap || mapSource() !== null
  const phone = narrow && hasMap
  const status = (
    <div role="status" className="flex min-h-11 flex-wrap items-center gap-3 text-sm text-ink">
      <p>{words}</p>
      {button}
    </div>
  )
  const hero = <PageHero photo="clubs" size="compact" wide dense={phone} title={DIRECTORY_TITLE} subtitle={SUBTITLE} trail={TRAIL} />
  if (failed) {
    return (
      <div data-slot="club-directory">
        {hero}
        <section className={FRAME}>{status}</section>
      </div>
    )
  }
  const controls = (
    <div aria-hidden="true">
      <LoadingBar className="rounded-full" />
      <div className="mt-3 flex flex-wrap gap-2">
        <LoadingBar className="w-24" />
        <LoadingBar className="w-24" />
        <LoadingBar className="w-28" />
      </div>
    </div>
  )
  const map = <div aria-hidden="true" data-loading-block="" className={cn(LOADING_BLOCK, 'h-[420px] lg:h-[min(780px,calc(100vh-7rem))]')} />
  return (
    <div data-slot="club-directory">
      {hero}
      {/* The place is held at the window's height and the footer waits (PageHold), as for any page that waits for its data. */}
      <PageHold as="section" className={FRAME}>
        <div aria-busy="true" className={!phone && hasMap ? 'grid grid-cols-1 gap-6 lg:grid-cols-[460px_minmax(0,1fr)]' : undefined}>
          <div className="min-w-0">
            {status}
            {controls}
            <LoadingRows count={5} rowClass="h-28" className="mt-4" />
          </div>
          {hasMap && map}
        </div>
      </PageHold>
    </div>
  )
}
