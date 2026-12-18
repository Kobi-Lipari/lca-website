// functions/news/[slug].ts
//
// Serves the app shell for /news/:slug with the post's own link preview —
// title, summary and picture — so sharing a post to Facebook shows it
// properly. Drafts and unknown slugs keep the site-wide default preview.
import type { Env } from '../types'
import { orgHeldWhere, pagePostWhere } from '../utils/news/readers'
import { withLinkPreview } from '../utils/events/linkPreview'

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const shell = await context.next()
  try {
    const post = await context.env.DB.prepare(
      `SELECT title, summary, body_html, image_url FROM lca_posts WHERE slug = ? AND ${pagePostWhere()}`,
    ).bind(context.params.slug as string).first<{
      title: string
      summary: string
      body_html: string
      image_url: string | null
    }>()
    if (!post) {
      // A mirrored Facebook post that was never promoted, or any hidden post, has no page: the address answers 404
      // (the shell still carries the app, whose own page says the post is not available). With the orgNews switch off,
      // so does a post written on the site.
      const held = await context.env.DB.prepare(
        `SELECT 1 AS held FROM lca_posts WHERE slug = ? AND (hidden_at IS NOT NULL OR (source = 'facebook' AND promoted_at IS NULL)${orgHeldWhere()})`,
      ).bind(context.params.slug as string).first<{ held: number }>()
      return held ? new Response(shell.body, { status: 404, headers: shell.headers }) : shell
    }

    const description = post.summary ||
      post.body_html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()

    return withLinkPreview(
      shell,
      { title: post.title, description: description || 'News from the Louisiana Chess Association', image: post.image_url, type: 'article' },
      context.env,
      context.request,
    )
  } catch (err) {
    console.error('news link preview failed', err)
    return shell
  }
}
