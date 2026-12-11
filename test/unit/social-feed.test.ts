// test/unit/social-feed.test.ts
//
// domain/news/socialFeed.ts, the one news feed from LCA's Facebook page and
// Instagram account: each post made one shape, the posts with nothing to
// show dropped, a post put on both feeds shown once, the two mixed by date
// with each held a share of the places, and each post given the card that
// suits what it has. Every post here is made up.
import { describe, expect, it } from 'vitest'
import {
  CAPTION_LIMIT,
  TEXT_CARD_LIMIT,
  cardLayout,
  cardText,
  cleanText,
  dedupe,
  fromFacebook,
  fromInstagram,
  isSamePost,
  isShortText,
  isUsable,
  linkHost,
  mixFeeds,
  trimText,
  type FacebookFeedItem,
  type InstagramFeedItem,
  type SocialPost,
} from '../../domain/news/socialFeed'

const fb = (id: string, over: Partial<FacebookFeedItem> = {}): FacebookFeedItem => ({
  id,
  message: `A made-up Facebook post ${id}`,
  createdAt: '2026-11-20T18:00:00+0000',
  permalinkUrl: `https://example.org/fb/${id}`,
  imageUrl: null,
  linkTitle: null,
  linkUrl: null,
  ...over,
})

const ig = (id: string, over: Partial<InstagramFeedItem> = {}): InstagramFeedItem => ({
  id,
  caption: `A made-up Instagram post ${id}`,
  createdAt: '2026-11-20T18:00:00+0000',
  permalinkUrl: `https://example.org/ig/${id}`,
  imageUrl: `https://example.org/ig/${id}.jpg`,
  kind: 'image',
  ...over,
})

const day = (n: number) => `2026-11-${String(n).padStart(2, '0')}T12:00:00+0000`
const LONG = 'Our fall scholastic championship drew more than two hundred players from across the state this weekend. '.repeat(5).trim()

describe('one shape for both feeds', () => {
  it('takes a Facebook post\'s words without links, its picture and album, its shared link and whether it is a video', () => {
    const post = fromFacebook(fb('1', {
      message: 'Results are up https://example.org/r  and\n\nphotos too',
      imageUrl: 'https://example.org/1.jpg',
      images: ['https://example.org/1.jpg', 'https://example.org/2.jpg', 'http://example.org/3.jpg'],
      linkTitle: 'Results',
      linkUrl: 'https://www.example.org/results',
      video: true,
    }))
    expect(post).toEqual({
      key: 'facebook:1',
      source: 'facebook',
      text: 'Results are up and photos too',
      createdAt: '2026-11-20T18:00:00+0000',
      permalinkUrl: 'https://example.org/fb/1',
      images: ['https://example.org/1.jpg', 'https://example.org/2.jpg'],
      video: true,
      linkTitle: 'Results',
      linkUrl: 'https://www.example.org/results',
    })
  })

  it('drops the title Facebook gives a share it will not show, and a link that is not https', () => {
    const post = fromFacebook(fb('1', { linkTitle: 'This content isn\'t available right now', linkUrl: 'javascript:alert(1)' }))
    expect(post.linkTitle).toBeNull()
    expect(post.linkUrl).toBeNull()
  })

  it('takes an Instagram post\'s caption, picture, album pictures (four at most) and video kind', () => {
    const album = fromInstagram(ig('a', { kind: 'album', images: ['https://example.org/a.jpg', 'https://example.org/b.jpg', 'https://example.org/c.jpg', 'https://example.org/d.jpg', 'https://example.org/e.jpg'] }))
    expect(album.key).toBe('instagram:a')
    expect(album.images).toEqual(['https://example.org/ig/a.jpg', 'https://example.org/a.jpg', 'https://example.org/b.jpg', 'https://example.org/c.jpg'])
    expect(fromInstagram(ig('v', { kind: 'video' })).video).toBe(true)
  })

  it('cleans words: links out, spaces single, ends trimmed', () => {
    expect(cleanText('  https://a.example  Hello\n\nthere  ')).toBe('Hello there')
    expect(cleanText(null)).toBe('')
  })
})

describe('posts with nothing to show', () => {
  it('keeps a post with words, a picture, or a link, and drops one with none, or with no https address or date', () => {
    expect(isUsable(fromFacebook(fb('1')))).toBe(true)
    expect(isUsable(fromFacebook(fb('2', { message: '', imageUrl: 'https://example.org/p.jpg' })))).toBe(true)
    expect(isUsable(fromFacebook(fb('3', { message: 'https://example.org/only-a-link', linkUrl: 'https://example.org/only-a-link' })))).toBe(true)
    expect(isUsable(fromFacebook(fb('4', { message: 'https://example.org/x' })))).toBe(false)
    expect(isUsable(fromFacebook(fb('5', { message: '', linkTitle: 'Content not available' })))).toBe(false)
    expect(isUsable(fromFacebook(fb('6', { permalinkUrl: 'http://example.org/fb/6' })))).toBe(false)
    expect(isUsable(fromFacebook(fb('7', { createdAt: 'not a date' })))).toBe(false)
  })
})

describe('the same post on both feeds', () => {
  const words = 'Registration is open for the Louisiana State Championship, March 6 to 8 in Baton Rouge.'

  it('is one post when its words start the same and it went up within two days', () => {
    const a = fromFacebook(fb('1', { message: words, createdAt: day(1) }))
    const b = fromInstagram(ig('1', { caption: `${words} #chess #louisiana`, createdAt: '2026-11-02T20:00:00+0000' }))
    expect(isSamePost(a, b)).toBe(true)
  })

  it('is two posts when they went up days apart, when the words differ, or when the words are too short to tell', () => {
    const a = fromFacebook(fb('1', { message: words, createdAt: day(1) }))
    expect(isSamePost(a, fromInstagram(ig('1', { caption: words, createdAt: day(5) })))).toBe(false)
    expect(isSamePost(a, fromInstagram(ig('2', { caption: 'Club night photos from Lafayette, thanks to all who came out!', createdAt: day(1) })))).toBe(false)
    expect(isSamePost(fromFacebook(fb('3', { message: 'Results are up!' })), fromInstagram(ig('3', { caption: 'Results are up!' })))).toBe(false)
  })

  it('never takes two posts of one feed for one', () => {
    expect(isSamePost(fromFacebook(fb('1', { message: words })), fromFacebook(fb('2', { message: words })))).toBe(false)
  })

  it('keeps the copy with more pictures, then more words, then Facebook\'s', () => {
    const plain = fromFacebook(fb('1', { message: words, createdAt: day(1) }))
    const photo = fromInstagram(ig('1', { caption: words, createdAt: day(1) }))
    expect(dedupe([plain, photo]).map((p) => p.key)).toEqual(['instagram:1'])
    const fbPhoto = fromFacebook(fb('2', { message: words, createdAt: day(1), imageUrl: 'https://example.org/x.jpg' }))
    expect(dedupe([photo, fbPhoto]).map((p) => p.key)).toEqual(['facebook:2'])
  })

  it('shows one post once even when a feed sends it twice', () => {
    const one = fromFacebook(fb('1'))
    expect(dedupe([one, one])).toHaveLength(1)
  })
})

describe('mixing the two feeds', () => {
  const fbRun = Array.from({ length: 10 }, (_, i) => fromFacebook(fb(`f${i}`, { message: `Facebook news number ${i} about a different chess event`, createdAt: day(20 - i) })))
  const igOld = Array.from({ length: 4 }, (_, i) => fromInstagram(ig(`i${i}`, { caption: `Instagram photo number ${i} of a different event`, createdAt: day(5 - i) })))

  it('puts the newest first and fills the places asked for', () => {
    const mixed = mixFeeds(fbRun, igOld, 6)
    expect(mixed).toHaveLength(6)
    const times = mixed.map((p) => Date.parse(p.createdAt))
    expect([...times].sort((a, b) => b - a)).toEqual(times)
  })

  it('holds each feed a third of the places, so a busy run on one does not leave the other out', () => {
    const mixed = mixFeeds(fbRun, igOld, 6)
    expect(mixed.filter((p) => p.source === 'instagram').map((p) => p.key)).toEqual(['instagram:i0', 'instagram:i1'])
    expect(mixed.filter((p) => p.source === 'facebook')).toHaveLength(4)
    expect(mixFeeds(igOld, fbRun, 9).filter((p) => p.source === 'instagram')).toHaveLength(3)
  })

  it('fills every place from one feed when the other has nothing (Instagram not set up)', () => {
    expect(mixFeeds(fbRun, [], 6).map((p) => p.key)).toEqual(fbRun.slice(0, 6).map((p) => p.key))
    expect(mixFeeds([], igOld, 6)).toHaveLength(4)
  })

  it('gives the newer posts the places beyond the shares, from either feed', () => {
    const newIg = [fromInstagram(ig('new', { caption: 'The newest post of all, from Instagram today', createdAt: day(28) }))]
    expect(mixFeeds(fbRun, newIg, 3)[0].key).toBe('instagram:new')
  })

  it('drops unusable posts and twins before mixing', () => {
    const words = 'Registration is open for the Louisiana State Championship, March 6 to 8 in Baton Rouge.'
    const mixed = mixFeeds(
      [fromFacebook(fb('t', { message: words, createdAt: day(10) })), fromFacebook(fb('bad', { message: '' }))],
      [fromInstagram(ig('t', { caption: words, createdAt: day(10) }))],
      6,
    )
    expect(mixed.map((p) => p.key)).toEqual(['instagram:t'])
  })

  it('answers nothing for no places', () => {
    expect(mixFeeds(fbRun, igOld, 0)).toEqual([])
  })
})

describe('the card each post gets', () => {
  const post = (over: Partial<SocialPost>): SocialPost => ({ ...fromFacebook(fb('x')), ...over })

  it('draws two or more pictures as a gallery, one as a photo (a video\'s cover too)', () => {
    expect(cardLayout(post({ images: ['https://example.org/1.jpg', 'https://example.org/2.jpg'] }))).toBe('gallery')
    expect(cardLayout(post({ images: ['https://example.org/1.jpg'] }))).toBe('photo')
    expect(cardLayout(post({ images: ['https://example.org/1.jpg'], video: true }))).toBe('photo')
  })

  it('draws a shared link with no picture as a link card', () => {
    expect(cardLayout(post({ text: 'Watch the round', linkTitle: 'Round 5 live' }))).toBe('link')
    expect(cardLayout(post({ text: '', linkUrl: 'https://example.org/v' }))).toBe('link')
  })

  it('draws words alone as a text card, long words as a cut one', () => {
    expect(cardLayout(post({ text: 'Club night is Thursday.' }))).toBe('text')
    expect(cardLayout(post({ text: LONG }))).toBe('long-text')
  })

  it('takes only a short text post for a quote', () => {
    expect(isShortText(post({ text: 'Club night is Thursday.' }))).toBe(true)
    expect(isShortText(post({ text: 'x'.repeat(200) }))).toBe(false)
    expect(isShortText(post({ text: 'Short', images: ['https://example.org/1.jpg'] }))).toBe(false)
  })

  it('cuts a long text card at a whole word with Read more, and a picture\'s words shorter', () => {
    const long = cardText(post({ text: LONG }))
    expect(long.cut).toBe(true)
    expect(long.text.length).toBeLessThanOrEqual(TEXT_CARD_LIMIT + 1)
    expect(long.text.endsWith('…')).toBe(true)
    expect(LONG.startsWith(long.text.slice(0, -1))).toBe(true)
    expect(LONG.charAt(long.text.length - 1)).toMatch(/[ .]/)

    const caption = cardText(post({ text: LONG, images: ['https://example.org/1.jpg'] }))
    expect(caption.cut).toBe(true)
    expect(caption.text.length).toBeLessThanOrEqual(CAPTION_LIMIT + 1)
  })

  it('leaves words that fit as they are, with no Read more', () => {
    expect(cardText(post({ text: 'Club night is Thursday.' }))).toEqual({ text: 'Club night is Thursday.', cut: false })
  })

  it('cuts a word longer than the room in the middle rather than show nothing', () => {
    expect(trimText('x'.repeat(50), 10)).toEqual({ text: `${'x'.repeat(10)}…`, cut: true })
  })

  it('names a shared link\'s site without www', () => {
    expect(linkHost(post({ linkUrl: 'https://www.youtube.com/watch?v=1' }))).toBe('youtube.com')
    expect(linkHost(post({ linkUrl: null }))).toBeNull()
  })
})
