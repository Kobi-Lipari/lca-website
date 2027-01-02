// src/areas/events/components/discovery/PreviewDrawer.tsx
//
// The panel a tournament's preview opens in where there is no column for it: the whole window on a phone, and a panel at
// the right from 640 pixels. It starts under the site's header and ends above the phone's bar, so Back and Close are always
// in sight. A notice above the header pushes the header down until the page scrolls, so the panel follows where the page's
// content starts as well as the height the header writes to --header-h.
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

const PANEL = 'fixed inset-x-0 top-[max(var(--header-h,0px),var(--page-top,0px))] bottom-[var(--bottom-chrome-h,0px)] z-40 scroll-pt-20 overflow-y-auto overscroll-contain bg-background p-3 sm:left-auto sm:w-[26rem] sm:border-l-2 sm:border-ink sm:shadow-[-12px_0_32px_-6px_rgb(0_0_0/0.28)]'
/** From 1280 pixels the List and the Table have a column beside them, and the preview sits in it. */
const COLUMN = 'xl:static xl:z-auto xl:w-auto xl:overflow-visible xl:border-l-0 xl:bg-transparent xl:p-0 xl:shadow-none'

export function PreviewDrawer({ column = false, children }: { column?: boolean; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = panel.current
    const page = el?.closest('main')
    if (!el || !page) return
    const write = () => el.style.setProperty('--page-top', `${Math.max(0, page.getBoundingClientRect().top)}px`)
    write()
    window.addEventListener('scroll', write, { passive: true })
    window.addEventListener('resize', write)
    const grows = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(write)
    grows?.observe(document.body)
    return () => {
      window.removeEventListener('scroll', write)
      window.removeEventListener('resize', write)
      grows?.disconnect()
    }
  }, [])
  return <div ref={panel} data-slot="preview-drawer" className={cn(PANEL, column && COLUMN)}>{children}</div>
}
