// src/components/RouteFocus.tsx
//
// What happens when the address's path changes inside the site: the new page
// starts at the top, and the focus moves to the page's heading, so a screen
// reader reads the new page's name and the next Tab starts from the top of
// the page rather than from a link that is no longer there.
//
// The rules, all here:
// - Only a change of path counts. A change of the query alone (a tab, a
//   filter, a page of results) or of the hash alone leaves the page where it
//   is, and so does the first page a visit opens.
// - An address with a hash (/about/bylaws#tournament-rules) is left to the
//   page, which brings its section into view itself.
// - A path that keeps the same page on screen, with the same heading, is a
//   part of that page changing (the Admin panel's sections), so the scroll and
//   the focus stay where they are. A link can say so too, with
//   state: { keepFocus: true }.
// - The heading is the first h1 in the page's main. A page whose code or data
//   is still arriving has none yet: it is taken when it appears, for up to
//   ten seconds, unless the visitor has moved the focus themselves by then.
//   A page that draws no h1 in that time gives the focus to its main.
// - The heading takes the focus from script only: for as long as it holds
//   the focus it is given tabindex -1, data-route-focus and an outline of
//   none of its own, so it draws no ring (src/lib/routeFocus.ts). Tab never
//   reaches it, and every control a keyboard reaches keeps its ring.
import { Component } from 'react'
import { useLocation } from 'react-router-dom'
import { HEADING_WAIT_MS, focusFromScript, keepsFocus, loading, pageHeading, pageMain } from '@/lib/routeFocus'

type Seen = { node: HTMLElement; text: string } | null

function seen(): Seen {
  const node = pageHeading()
  return node ? { node, text: node.textContent ?? '' } : null
}

type Where = { pathname: string; hash: string; state: unknown }

/**
 * The work, as a class for its getSnapshotBeforeUpdate: React calls it as a
 * change of address is about to be put on screen, before any of the new page
 * is, so it reads the old page's heading; componentDidUpdate then sees the
 * new page and compares the two.
 */
class PathWatch extends Component<Where> {
  private stop: (() => void) | null = null

  getSnapshotBeforeUpdate(): Seen {
    return seen()
  }

  componentDidUpdate(was: Where, _state: unknown, old: Seen) {
    const { pathname, hash, state } = this.props
    // The same path with another query, hash or state: the page stays.
    if (was.pathname === pathname) return
    this.stop?.()
    this.stop = null
    if (hash || keepsFocus(state)) return
    // The same page is still on screen under the same heading: a part of it changed.
    const now = pageHeading()
    if (old && now && old.node === now && old.text === (now.textContent ?? '')) return

    window.scrollTo(0, 0)
    // Whatever holds the focus as the path changes (the link that was
    // followed, or nothing once the old page has gone) is not the visitor's
    // choice of where to be on the new page; anything they focus after it is.
    const focusedAtChange = document.activeElement
    const movedOn = (): boolean => {
      const active = document.activeElement
      return !!active && active !== focusedAtChange && active !== document.body && active.isConnected
    }
    const settle = (): boolean => {
      if (movedOn()) return true
      const target = loading() ? null : pageHeading()
      if (!target) return false
      focusFromScript(target)
      return true
    }
    if (settle()) return

    const observer = new MutationObserver(() => {
      if (settle()) stop()
    })
    const timer = window.setTimeout(() => {
      stop()
      if (movedOn()) return
      const main = pageMain()
      if (main) focusFromScript(main)
    }, HEADING_WAIT_MS)
    const stop = () => {
      observer.disconnect()
      window.clearTimeout(timer)
      if (this.stop === stop) this.stop = null
    }
    this.stop = stop
    observer.observe(document.body, { childList: true, subtree: true })
  }

  componentWillUnmount() {
    this.stop?.()
  }

  render() {
    return null
  }
}

export function RouteFocus() {
  const { pathname, hash, state } = useLocation()
  return <PathWatch pathname={pathname} hash={hash} state={state} />
}
