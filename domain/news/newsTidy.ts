// domain/news/newsTidy.ts
//
// The tidier news feed (the newsTidy switch): which posts the News page and the homepage's news band show, in what
// order, and the words on each card. Pure: nothing here fetches or draws, so test/unit/news-tidy.test.ts holds every
// rule.
//
//   kept      a post with words of its own. A post that is only a link, only a bare web address ("facebook.com"), or
//             has no words at all is left out.
//   order     posts LCA wrote itself (no link shared) before posts that share a link with a comment; newest first
//             within each.
//   title     the post's own first sentence, trimmed; a run of "!" or "?" at the start or end is taken off, and
//             words in all capitals are set in sentence case.
//   date      a plain day with its weekday, "Saturday, December 12", with the year only when it is not this year
//             or the next.
import { LONG_MONTHS, LONG_WEEKDAYS, zonedParts } from '../format/date'
import { sourceName, type SocialPost, type SocialSource } from './socialFeed'

/** A web address written without "https://": "facebook.com", "www.example.org/page". */
const BARE_DOMAIN = /^(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:\/\S*)?[.,;:!?)]*$/i

/** Whether a word is a web address with no other words around it. */
export function isBareDomain(word: string): boolean {
  return BARE_DOMAIN.test(word.trim())
}

/** The post's words with every bare web address taken out, on one line. */
export function ownWords(text: string): string {
  return text.split(/\s+/).filter((w) => w && !isBareDomain(w)).join(' ').trim()
}

/** The fewest letters a post needs to count as having words of its own. */
const MIN_LETTERS = 6

/** Whether a post has words of its own: more than a bare address, a symbol or a few letters. */
export function hasRealText(post: Pick<SocialPost, 'text'>): boolean {
  const letters = ownWords(post.text).replace(/[^A-Za-z]/g, '')
  return letters.length >= MIN_LETTERS
}

/** A post LCA wrote itself: words, with no shared link. */
export function isOwnPost(post: Pick<SocialPost, 'linkTitle' | 'linkUrl'>): boolean {
  return !post.linkTitle && !post.linkUrl
}

const newestFirst = (a: SocialPost, b: SocialPost) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.key.localeCompare(b.key)

/** The posts to show: those with words of their own, LCA's own posts first, each group newest first. */
export function tidyFeed(posts: readonly SocialPost[]): SocialPost[] {
  const kept = posts.filter(hasRealText)
  return [...kept.filter(isOwnPost).sort(newestFirst), ...kept.filter((p) => !isOwnPost(p)).sort(newestFirst)]
}

/** Words that stay in capitals when a shouted post is set in sentence case. */
const KEEP_CAPS = new Set(['LCA', 'US', 'USA', 'FIDE', 'LA', 'NOLA', 'LSU', 'UNO', 'K-12', 'II', 'III', 'IV'])

/** Letters of a text that are capitals, as a share of its letters. */
function capitalShare(text: string): number {
  const letters = text.replace(/[^A-Za-z]/g, '')
  return letters.length === 0 ? 0 : letters.replace(/[^A-Z]/g, '').length / letters.length
}

/** A shouted line (nearly all capitals) in sentence case; any other line as it is. */
export function unshout(text: string): string {
  if (text.replace(/[^A-Za-z]/g, '').length < MIN_LETTERS || capitalShare(text) < 0.8) return text
  const lower = text.toLowerCase().split(/(\s+)/).map((part) => (KEEP_CAPS.has(part.toUpperCase().replace(/[^A-Z0-9-]/g, '')) ? part.toUpperCase() : part)).join('')
  return lower.replace(/(^|[.!?]\s+)([a-z])/g, (_m, lead: string, c: string) => `${lead}${c.toUpperCase()}`)
}

/** A run of two or more "!" or "?" at the end becomes nothing for "!" and one "?" for "?"; at the start it goes. */
function trimRuns(line: string): string {
  return line
    .replace(/^[\s!?]+/, '')
    .replace(/[!?]{2,}\s*$/, (run) => (run.trim().endsWith('?') && !run.includes('!') ? '?' : ''))
    .trim()
}

/** The longest a card's title runs, in letters. */
export const TITLE_MAX = 90

/** The first sentence of the words: up to the first full stop, "!" or "?" run, or line break. */
function firstSentence(text: string): string {
  const m = /^(.+?[.!?]+)(?=\s|$)/.exec(text)
  return (m ? m[1] : text).trim()
}

/**
 * A card's title and what follows it. The title is the post's own first sentence with its shouting and runs of "!"
 * softened, cut at a whole word past TITLE_MAX letters; `rest` is the words after it (the whole post's words when
 * nothing was left to say, never the title twice).
 */
export function cardTitle(text: string): { title: string; rest: string } {
  // A run of ! or ? at the very start goes first, so it is never taken for the first sentence.
  const words = ownWords(text).replace(/^[\s!?]+/, '')
  if (!words) return { title: '', rest: '' }
  let sentence = firstSentence(words)
  let rest = words.slice(sentence.length).trim()
  if (sentence.length > TITLE_MAX) {
    const room = sentence.slice(0, TITLE_MAX)
    const space = room.lastIndexOf(' ')
    const cut = space > TITLE_MAX / 2 ? space : TITLE_MAX
    rest = `${sentence.slice(cut).trim()} ${rest}`.trim()
    sentence = `${room.slice(0, cut).replace(/[\s,;:.\-–—]+$/, '')}…`
  }
  const title = unshout(trimRuns(sentence)).replace(/\.+$/, '')
  return { title: title || trimRuns(sentence), rest: trimRuns(rest) === '' ? '' : rest.replace(/[!?]{3,}/g, '!') }
}

/**
 * A post's day in plain words with its weekday: "Saturday, December 12". The year follows only when it is not this
 * year or the next. An unreadable time gives "".
 */
export function plainDay(createdAt: string, now: Date | number = Date.now()): string {
  const parts = zonedParts(createdAt)
  const today = zonedParts(now)
  if (!parts || !today) return ''
  const weekday = LONG_WEEKDAYS[new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay()]
  const text = `${weekday}, ${LONG_MONTHS[parts.month - 1]} ${parts.day}`
  return parts.year === today.year || parts.year === today.year + 1 ? text : `${text}, ${parts.year}`
}

/** The small tag's words for a source, said to a screen reader; the tag itself shows the source's mark. */
export function sourceTag(source: SocialSource): string {
  return source === 'facebook' ? 'Facebook' : 'Instagram'
}

// ── Posts with too few words to be a card ────────────────────────────────────────────────────────────────────────

/** The fewest words of its own a post needs to be drawn as a card on the News page. */
export const MIN_CARD_WORDS = 12

/** The words of a post's own text, not counting a bare web address or the title of a link it shares. */
export function wordCount(post: Pick<SocialPost, 'text'>): number {
  const words = ownWords(post.text)
  return words === '' ? 0 : words.split(/\s+/).length
}

/** Whether a post has too few words of its own to stand as a card: a photo with a caption of a few words, or a bare title. */
export function isThin(post: Pick<SocialPost, 'text'>): boolean {
  return wordCount(post) < MIN_CARD_WORDS
}

/** The posts to draw as cards and the posts that are left out of the cards, each in the order given. */
export function splitThin<T extends Pick<SocialPost, 'text'>>(posts: readonly T[]): { cards: T[]; thin: T[] } {
  return { cards: posts.filter((p) => !isThin(p)), thin: posts.filter(isThin) }
}

/** The one line under the cards that says how many posts are only on their own site: "2 photo posts are on Facebook." */
export function thinLine(thin: ReadonlyArray<Pick<SocialPost, 'source' | 'images' | 'video'>>): string {
  const n = thin.length
  if (n === 0) return ''
  const pictures = thin.every((p) => p.images.length > 0 || p.video)
  const kind = `${pictures ? 'photo' : 'short'} ${n === 1 ? 'post' : 'posts'}`
  const places = (['facebook', 'instagram'] as const).filter((s) => thin.some((p) => p.source === s)).map(sourceName)
  return `${n} ${kind} ${n === 1 ? 'is' : 'are'} on ${places.join(' and ')}.`
}

// ── The short list under the association's own posts (the newsLead switch) ────────────────────────────────────────

/** The words of a row in the short list: the post's first sentence, else a shared link's title, else what the post is. */
export function listTitle(post: Pick<SocialPost, 'text' | 'linkTitle' | 'video' | 'images'>): string {
  const own = cardTitle(post.text).title
  if (own) return own
  if (post.linkTitle) return post.linkTitle
  return post.video ? 'Video post' : 'Photo post'
}
