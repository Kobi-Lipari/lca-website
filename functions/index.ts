// functions/index.ts
//
// Serves the normal app shell for `/`, with the hero picture's preload written
// into the head when the hero draws the hall photo, so the browser asks for the
// picture while it reads the first HTML and not after its script has run
// (Lighthouse: "Request is discoverable in initial document"). The rung comes
// from the same cached answer as GET /api/home. This writes only the preload,
// which changes nothing a visitor sees: a function cannot read the site's
// switches (src/lib/features.ts is built for the site), and today's still hero
// draws the same picture. With a site photo chosen for the top (sitePhotos) it writes that photo's preload and a note naming
// it instead, and the page is not cached for others. Anything that goes wrong returns the shell untouched.
import { HERO_PRELOAD_FILE, heroPreloadTag, type HeroPreloadManifest } from '../domain/events/heroPicture'
import type { HomeResponse } from '../domain/contracts/home'
import type { Env } from './types'
import { answerHome } from './utils/events/home'
import { heroShowsHallPhoto } from './utils/events/homeHero'
import { choosePhoto, photoNote, photoPreloadTag } from './utils/sitePhotoHead'
import { readPublic } from './utils/sitePhotos'
import { SITE_PHOTOS_ON, SITE_SETTINGS_ON } from './utils/siteSettingsSwitch'

async function heroManifest(context: Parameters<PagesFunction<Env>>[0]): Promise<HeroPreloadManifest | null> {
  if (!context.env.ASSETS) return null
  const res = await context.env.ASSETS.fetch(new Request(new URL(`/${HERO_PRELOAD_FILE}`, context.request.url)))
  if (!res.ok || !(res.headers.get('Content-Type') ?? '').includes('json')) return null
  const body = (await res.json()) as Partial<HeroPreloadManifest>
  return Array.isArray(body.avif) ? { avif: body.avif } : null
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const shell = await context.next()
  try {
    if (!shell.ok || !(shell.headers.get('Content-Type') ?? '').includes('text/html')) return shell
    // A site photo chosen for the home page's top (sitePhotos): its preload and a note naming it, in place of the built-in
    // picture's preload. Chosen here, once for this request, so a random pick is the one the preload fetches.
    if (SITE_SETTINGS_ON && SITE_PHOTOS_ON) {
      const photo = choosePhoto((await readPublic(context.env.DB)).homeTop ?? null)
      if (photo) {
        const out = new Response(
          new HTMLRewriter()
            .on('head', { element(el) { el.append(`    ${photoPreloadTag(photo)}\n    ${photoNote('homeTop', photo)}\n  `, { html: true }) } })
            .transform(shell).body,
          shell,
        )
        // Each visitor may be given another photo, so no one is handed a page chosen for someone else.
        out.headers.set('Cache-Control', 'private, no-cache')
        return out
      }
    }
    const home = (await (await answerHome(context)).json()) as HomeResponse
    if (!heroShowsHallPhoto(home.hero)) return shell
    const manifest = await heroManifest(context)
    const tag = manifest ? heroPreloadTag(manifest) : null
    if (!tag) return shell
    return new HTMLRewriter()
      .on('head', { element(el) { el.append(`    ${tag}\n  `, { html: true }) } })
      .transform(shell)
  } catch (err) {
    console.error('home preload failed', err)
    return shell
  }
}
