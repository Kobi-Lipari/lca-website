// test/unit/facebook-album-pictures.test.ts
//
// functions/api/facebook-posts.ts: the pictures of an album post (each
// picture over https, the same one once, four at most, for the feed's
// gallery card) and which posts are videos (a post's own upload or a live
// video, not a shared link to one). Every attachment here is made up.
import { describe, expect, it } from 'vitest'
import { albumPictures, isVideoPost } from '../../functions/api/facebook-posts'

const picture = (src: string) => ({ media: { image: { src } } })

describe('albumPictures', () => {
  it('keeps each album picture over https, once, first first, four at most', () => {
    const attachments = [{ type: 'album', subattachments: { data: [
      picture('https://example.org/1.jpg'), picture('http://example.org/2.jpg'), picture('https://example.org/1.jpg'),
      picture('https://example.org/3.jpg'), picture('https://example.org/4.jpg'), picture('https://example.org/5.jpg'),
      picture('https://example.org/6.jpg'),
    ] } }]
    expect(albumPictures(attachments as never)).toEqual([
      'https://example.org/1.jpg', 'https://example.org/3.jpg', 'https://example.org/4.jpg', 'https://example.org/5.jpg',
    ])
  })

  it('finds none for a post with no album or no attachments', () => {
    expect(albumPictures(undefined)).toEqual([])
    expect(albumPictures([{ type: 'photo', media: { image: { src: 'https://example.org/1.jpg' } } }] as never)).toEqual([])
    expect(albumPictures([{ type: 'album', subattachments: { data: [{ media: {} }, { type: 'photo' }] } }] as never)).toEqual([])
  })
})

describe('isVideoPost', () => {
  it.each(['video_inline', 'video_autoplay', 'video_direct_response', 'animated_image_video'])('calls %s a video', (type) => {
    expect(isVideoPost([{ type }] as never)).toBe(true)
  })

  it.each(['share', 'photo', 'album', 'native_templates', 'external_video'])('does not call %s a video', (type) => {
    expect(isVideoPost([{ type }] as never)).toBe(false)
  })

  it('is false with no attachments', () => {
    expect(isVideoPost(undefined)).toBe(false)
    expect(isVideoPost([])).toBe(false)
  })
})
