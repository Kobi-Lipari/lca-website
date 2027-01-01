// functions/utils/fixedPage.ts
//
// The public pages with one fixed address (Tournaments, Clubs, About and so
// on), each served as the app's shell with its own title, description,
// canonical link and share tags in the head, so a search engine or a link
// preview that runs no script does not read the same words on every page.
// The words and the address come from src/lib/pageNames.ts, the table the
// app itself draws them from.
//
// Each page has a file of its own under functions/ rather than one catch-all,
// so no other address, a picture's or an unknown one's, runs a function for
// this. The home page (functions/index.ts) is left as it is. The canonical
// link is the page's own address, whatever case, slash or query was asked.
// Nothing here reads the database, a cookie or a sign-in. Anything that goes
// wrong gives the plain shell.
import type { Env } from '../types'
import { PAGES, type PageInfo, type PageKey } from '../../src/lib/pageNames'
import { withLinkPreview } from './events/linkPreview'
import { shellForPage, withoutShellValidators } from './pageShell'

/** Every page in the table but the home page. */
export type FixedPageKey = Exclude<PageKey, 'home'>

/** The addresses the sitemap lists: every fixed page but those whose place another page has taken and those that ask search engines to leave them out. */
export function fixedPagePaths(): string[] {
  return Object.entries<PageInfo>(PAGES)
    .filter(([key, page]) => key !== 'home' && !page.noIndex && !page.movedTo)
    .map(([, page]) => page.path)
}

/** The GET handler of one fixed page. */
export function fixedPage(key: FixedPageKey): PagesFunction<Env> {
  return async (context) => {
    const shell = await shellForPage(context)
    try {
      if (!shell.ok || !(shell.headers.get('Content-Type') ?? '').includes('text/html')) return shell
      const { name, path, description } = PAGES[key]
      const pageRequest = new Request(new URL(path, context.request.url))
      return withoutShellValidators(withLinkPreview(shell, { title: name, description }, context.env, pageRequest))
    } catch (err) {
      console.error('fixed page head failed', err)
      return shell
    }
  }
}
