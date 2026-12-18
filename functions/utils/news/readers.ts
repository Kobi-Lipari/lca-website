// functions/utils/news/readers.ts
//
// What a public reader of lca_posts may show. Every public reader (the post
// list, one post, the post's link preview, search, the feed and the RSS
// file) builds its WHERE from here, so a hidden post is absent everywhere and
// a mirrored post that was never promoted has no page of its own: it links out
// to Facebook and `/news/fb-<id>` answers 404. With the orgNews switch off, the posts written on the site are left out
// of every one of them too (orgNewsWhere).

import { ORG_NEWS_ON } from './orgNews'

const ALIAS = /^[A-Za-z_][A-Za-z0-9_]*$/

function prefix(alias: string): string {
  if (alias !== '' && !ALIAS.test(alias)) throw new Error(`a table alias, not "${alias}"`)
  return alias === '' ? '' : `${alias}.`
}

/**
 * With the orgNews switch off (ORG_NEWS_ON in functions/utils/news/orgNews.ts), the association's own posts, the ones
 * written on the site, are not for the public to read: the clause is empty when they are, and leaves out source 'lca'
 * when they are not. Read at each call.
 */
export function orgNewsWhere(alias = ''): string {
  return ORG_NEWS_ON ? '' : ` AND ${prefix(alias)}source <> 'lca'`
}

/** Published and not hidden: a post the site may list. */
export function listablePostWhere(alias = ''): string {
  const p = prefix(alias)
  return `${p}status = 'published' AND ${p}hidden_at IS NULL${orgNewsWhere(alias)}`
}

/** Listable, and with a page of its own: written here, or mirrored and then promoted. */
export function pagePostWhere(alias = ''): string {
  const p = prefix(alias)
  return `${listablePostWhere(alias)} AND (${p}source = 'lca' OR ${p}promoted_at IS NOT NULL)`
}

/** What a held address adds to its test: with the orgNews switch off, a post written on the site has no page either. */
export function orgHeldWhere(alias = ''): string {
  return ORG_NEWS_ON ? '' : ` OR ${prefix(alias)}source = 'lca'`
}
