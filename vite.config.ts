import { readFileSync } from 'node:fs'
import path from 'path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { PREPAINT_SCRIPT } from './src/lib/colorScheme.ts'
import { MOVED_ADDRESSES_FILE, movedAddresses } from './domain/site/movedAddresses.ts'
import { HERO_PICTURES, HERO_PRELOAD_FILE, type HeroKind, type HeroPreloadManifest } from './domain/events/heroPicture.ts'

/** The mode of the accessibility test build, the only mode that reads VITE_FLAGS (FLAG_OVERRIDE_MODE in src/lib/features.ts). */
const FLAG_OVERRIDE_MODE = 'a11y'

/** The switches the build itself reads: newLook for the color scheme script, and newNav with it for the viewport tag. */
export type BuildSwitch = 'newLook' | 'newNav' | 'newAbout' | 'newMembership' | 'championsPage' | 'recordsPage'

/**
 * Whether a switch is on in this build. src/lib/features.ts cannot be
 * imported here, because it reads import.meta.env, which only exists inside
 * the site's own bundle; so this reads the value written in that file and,
 * in the accessibility test build only, the names in VITE_FLAGS, the same
 * rule as applyFlagOverrides. A file that sets the switch other than once,
 * as true or false, stops the build. test/unit/prepaint-gate.test.ts checks
 * the two agree, for each switch read here.
 */
export function switchInBuild(name: BuildSwitch, featuresSource: string, mode: string, flags: string | undefined): boolean {
  const written = [...featuresSource.matchAll(new RegExp(`^\\s*${name}:\\s*(true|false),`, 'gm'))]
  if (written.length !== 1) {
    throw new Error(`src/lib/features.ts should set ${name} once, as true or false; found ${written.length} settings.`)
  }
  let on = written[0][1] === 'true'
  if (mode !== FLAG_OVERRIDE_MODE) return on
  // As applyFlagOverrides reads the list: a name turns its switch on, a name after a minus turns it off.
  for (const flag of (flags ?? '').split(',').map((f) => f.trim())) {
    if (flag === name) on = true
    else if (flag === `-${name}`) on = false
  }
  return on
}

/** Whether the newLook switch is on in this build. */
export function newLookInBuild(featuresSource: string, mode: string, flags: string | undefined): boolean {
  return switchInBuild('newLook', featuresSource, mode, flags)
}

/** Whether the newNav switch is on in this build. */
export function newNavInBuild(featuresSource: string, mode: string, flags: string | undefined): boolean {
  return switchInBuild('newNav', featuresSource, mode, flags)
}

/** The viewport tag of today's index.html, byte for byte. */
export const TODAYS_VIEWPORT = '<meta name="viewport" content="width=device-width, initial-scale=1.0" />'

/**
 * The same tag with viewport-fit=cover, which lets the page reach under a
 * phone's notch and its home indicator, where the new chrome's bars keep
 * their words and controls inside the safe area (env(safe-area-inset-*)).
 */
export const COVER_VIEWPORT = '<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />'

/**
 * The page with today's viewport tag given viewport-fit=cover. It writes
 * nothing new into the page: a page that does not hold today's tag exactly
 * once stops the build, so a changed index.html is found here and not on a
 * phone.
 */
export function withCoverViewport(html: string): string {
  const found = html.split(TODAYS_VIEWPORT).length - 1
  if (found !== 1) throw new Error(`index.html should hold today's viewport tag once; found ${found}.`)
  return html.replace(TODAYS_VIEWPORT, COVER_VIEWPORT)
}

/**
 * Puts the color scheme script (PREPAINT_SCRIPT in src/lib/colorScheme.ts)
 * at the top of the page head when newLook is on, so the new look and dark
 * mode are applied before the first paint. With newLook off it adds nothing:
 * a build without the switch can never add .dark to the page. With the
 * chrome on, newNav and newLook both (chromeOn in src/lib/nav.ts), it also
 * gives the page's viewport tag viewport-fit=cover, since only the new
 * chrome pads for a phone's notch; with either switch off the tag is today's.
 * Both switches are read from one reading of the file.
 */
export function prepaintPlugin(featuresFile = path.resolve(__dirname, 'src/lib/features.ts')): Plugin {
  let newLook = false
  let cover = false
  return {
    name: 'lca-prepaint',
    configResolved(config) {
      const source = readFileSync(featuresFile, 'utf8')
      newLook = newLookInBuild(source, config.mode, config.env.VITE_FLAGS)
      cover = newNavInBuild(source, config.mode, config.env.VITE_FLAGS) && newLook
    },
    transformIndexHtml(html) {
      if (!newLook) return undefined
      const tags = [{ tag: 'script', children: PREPAINT_SCRIPT, injectTo: 'head-prepend' as const }]
      return cover ? { html: withCoverViewport(html), tags } : tags
    },
  }
}

/**
 * The new footer's two sized copies of the logo (src/assets/lca-logo-56.webp
 * and lca-logo-112.webp), by their path.
 */
export const SIZED_LOGO = /[\\/]src[\\/]assets[\\/]lca-logo-(?:56|112)\.webp$/

/**
 * Whether an imported file is written into the script that imports it as a
 * data address: never for the logo's two sized copies, which stay files of
 * their own, fetched only by the page that draws them, rather than riding in
 * the main script every visitor loads (the 56 pixel copy is under Vite's
 * 4,096 byte line); every other file by Vite's own rule (undefined).
 */
export function inlineAsset(file: string): false | undefined {
  return SIZED_LOGO.test(file) ? false : undefined
}

/**
 * Which hero a build draws. The new top (HomeTopV2) is drawn when homeTopV2, newHome and newLook are all on, and the site
 * ships it: homeV2 with newLook turns homeTopV2 on (homeV2Parts in src/lib/features.ts). Anything else draws the older still
 * hero. src/lib/features.ts cannot be imported here (it reads import.meta.env), so, as for the other switches read in this
 * file, this reads the values written in it and, in the accessibility test build only, VITE_FLAGS, by the rule of
 * applyFlagOverrides: that build holds homeV2 off unless a name turns it on (A11Y_UNLESS_NAMED), and naming homeV2 or newLook takes
 * the part switches back to as declared and brings them on again when both are on, except a part named with a minus.
 * test/unit/hero-preload.test.ts holds this equal to the real switches for a list of builds.
 */
export function heroPictureInBuild(featuresSource: string, mode: string, flags: string | undefined): HeroKind {
  const declared = (name: string): boolean => {
    const found = [...featuresSource.matchAll(new RegExp(`^\\s*${name}:\\s*(true|false),`, 'gm'))]
    if (found.length !== 1) throw new Error(`src/lib/features.ts should set ${name} once, as true or false; found ${found.length} settings.`)
    return found[0][1] === 'true'
  }
  const on = { newLook: declared('newLook'), newHome: declared('newHome'), homeV2: declared('homeV2'), homeTopV2: declared('homeTopV2') }
  const declaredTop = on.homeTopV2
  const a11y = mode === FLAG_OVERRIDE_MODE
  if (a11y) on.homeV2 = false
  // homeV2Parts: with homeV2 and newLook on, the new top is on.
  if (on.homeV2 && on.newLook) on.homeTopV2 = true
  if (a11y) {
    const names = (flags ?? '').split(',').map((n) => n.trim()).filter(Boolean)
    const bare = names.map((n) => (n.startsWith('-') ? n.substring(1) : n))
    for (const flag of names) {
      const off = flag.startsWith('-')
      const name = off ? flag.substring(1) : flag
      if (name in on) on[name as keyof typeof on] = !off
    }
    if (bare.includes('homeV2') || bare.includes('newLook')) {
      if (!bare.includes('homeTopV2')) on.homeTopV2 = declaredTop
      if (on.homeV2 && on.newLook && !names.includes('-homeTopV2')) on.homeTopV2 = true
    }
  }
  return on.homeTopV2 && on.newHome && on.newLook ? 'hall' : 'still'
}

/**
 * The hero picture's AVIF files in a build, by width, with the addresses the
 * build gave them: every asset named <slide>-<width>-<hash>.avif of the hero
 * the build draws, at a width that hero offers, and the `sizes` it draws them
 * with. The page function for `/` writes these into a preload, so the first
 * HTML names the picture the script would only ask for once it ran.
 */
export function heroPreloadManifest(fileNames: readonly string[], kind: HeroKind = 'hall'): HeroPreloadManifest {
  const picture = HERO_PICTURES[kind]
  const pattern = new RegExp(`(?:^|/)${picture.name}-(\\d+)(?:-[^/]*)?\\.avif$`)
  const avif = fileNames.flatMap((name) => {
    const m = pattern.exec(name)
    return m && picture.widths.includes(Number(m[1])) ? [{ src: `/${name.replace(/^\//, '')}`, width: Number(m[1]) }] : []
  })
  return { avif: avif.sort((a, b) => a.width - b.width), sizes: picture.sizes }
}

/** Writes HERO_PRELOAD_FILE beside the build's pages, from the files the bundle holds for the hero the build draws; nothing when it holds none. */
export function heroPreloadPlugin(featuresFile = path.resolve(__dirname, 'src/lib/features.ts')): Plugin {
  let kind: HeroKind = 'hall'
  return {
    name: 'lca-hero-preload',
    configResolved(config) {
      kind = heroPictureInBuild(readFileSync(featuresFile, 'utf8'), config.mode, config.env.VITE_FLAGS)
    },
    generateBundle(_options, bundle) {
      const manifest = heroPreloadManifest(Object.keys(bundle), kind)
      if (manifest.avif.length === 0) return
      this.emitFile({ type: 'asset', fileName: HERO_PRELOAD_FILE, source: JSON.stringify(manifest) })
    },
  }
}

/**
 * Writes MOVED_ADDRESSES_FILE beside the build's pages: the old addresses the server redirects, by this build's switches.
 * The accessibility test build writes none, since it holds switches off by rules of its own; there the app's redirects are all there is.
 */
export function movedAddressesPlugin(featuresFile = path.resolve(__dirname, 'src/lib/features.ts')): Plugin {
  let moved: Record<string, string> | null = null
  return {
    name: 'lca-moved-addresses',
    configResolved(config) {
      if (config.mode === FLAG_OVERRIDE_MODE) return
      const source = readFileSync(featuresFile, 'utf8')
      const on = (name: BuildSwitch) => switchInBuild(name, source, config.mode, config.env.VITE_FLAGS)
      moved = movedAddresses({ newAbout: on('newAbout'), newMembership: on('newMembership'), championsPage: on('championsPage'), recordsPage: on('recordsPage'), chrome: on('newNav') && on('newLook') })
    },
    generateBundle() {
      if (moved) this.emitFile({ type: 'asset', fileName: MOVED_ADDRESSES_FILE, source: JSON.stringify(moved) })
    },
  }
}

/** A style sheet with the older .woff source of each font face taken off; the .woff2 before it stays. */
export function withoutWoff(sheet: string): string {
  return sheet.replace(/,\s*url\(["']?[^"')]+\.woff["']?\)\s*format\(["']woff["']\)/g, '')
}

/**
 * Leaves the .woff copies of the fonts out of the build. Every browser that runs the site reads .woff2, so they were
 * never fetched, and each took one of the files scripts/check-chunks.ts counts.
 */
export function woff2OnlyPlugin(): Plugin {
  return {
    name: 'lca-woff2-only',
    enforce: 'post',
    generateBundle(_options, bundle) {
      for (const [name, file] of Object.entries(bundle)) {
        if (file.type !== 'asset') continue
        if (name.endsWith('.woff')) delete bundle[name]
        else if (name.endsWith('.css')) file.source = withoutWoff(String(file.source))
      }
    },
  }
}

/**
 * The public routes whose page file is asked for as soon as the page's
 * address is known: the page's own file and the shared files it needs that
 * the first script does not already bring. Each is a route written in
 * src/App.tsx; the address is matched as the router matches it.
 */
export const ROUTE_PRELOADS: ReadonlyArray<{ pattern: RegExp; page: string }> = [
  { pattern: /^\/tournaments\/?$/, page: 'TournamentsPage' },
  { pattern: /^\/tournaments\/[^/]+\/?$/, page: 'TournamentDetailPage' },
  { pattern: /^\/tournaments\/[^/]+\/pairings\/?$/, page: 'TournamentPairingsPage' },
]

/**
 * Writes, into the page head of a build, a short script that adds a
 * modulepreload for the route's page file (and the shared files only it
 * needs) when the address is one of ROUTE_PRELOADS, so the browser fetches
 * them beside the first script instead of after it has run. It adds nothing
 * to any other address, and nothing when a build holds no such file.
 */
export function routePreloadPlugin(featuresFile = path.resolve(__dirname, 'src/lib/features.ts')): Plugin {
  // Written only where the color scheme script is (newLook on): a build with
  // the switch off serves today's page, whose head holds no script of ours.
  let newLook = false
  return {
    name: 'lca-route-preload',
    configResolved(config) {
      newLook = newLookInBuild(readFileSync(featuresFile, 'utf8'), config.mode, config.env.VITE_FLAGS)
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const bundle = ctx.bundle
        if (!newLook || !bundle) return undefined
        const chunks = Object.values(bundle).filter((o): o is Extract<typeof o, { type: 'chunk' }> => o.type === 'chunk')
        const byName = new Map(chunks.map((c) => [c.fileName, c]))
        // What the page's own head already preloads.
        const already = new Set([...html.matchAll(/<link rel="modulepreload"[^>]*href="\/([^"]+)"/g)].map((m) => m[1]))
        for (const c of chunks) if (c.isEntry) already.add(c.fileName)
        const filesOf = (chunk: (typeof chunks)[number]): string[] => {
          const files: string[] = []
          const seen = new Set<string>()
          const visit = (name: string) => {
            if (seen.has(name)) return
            seen.add(name)
            const c = byName.get(name)
            if (!c) return
            for (const dep of c.imports) visit(dep)
            if (!already.has(name)) files.push(`/${name}`)
          }
          visit(chunk.fileName)
          return files
        }
        const table: Array<[string, string[]]> = []
        for (const { pattern, page } of ROUTE_PRELOADS) {
          const chunk = chunks.find((c) => c.facadeModuleId?.replace(/\\/g, '/').endsWith(`/src/pages/${page}.tsx`))
          if (chunk) table.push([pattern.source, filesOf(chunk)])
        }
        // The sign-in library, for a visitor whose browser holds a session
        // (a name starting "sb-" in localStorage): it is fetched beside the
        // first script, not after it has run.
        const library = chunks.find((c) => c.name === 'supabase' || c.moduleIds.some((id) => id.replace(/\\/g, '/').endsWith('/src/lib/supabase.ts')))
        const libraryFiles = library ? filesOf(library) : []
        if (table.length === 0 && libraryFiles.length === 0) return undefined
        const rows = table.map(([source, files]) => `[new RegExp(${JSON.stringify(source)}),${JSON.stringify(files)}]`).join(',')
        const add = 'function a(h){var l=document.createElement("link");l.rel="modulepreload";l.href=h;document.head.appendChild(l)}'
        const script =
          `(function(){${add}var p=location.pathname,t=[${rows}];` +
          `for(var i=0;i<t.length;i++)if(t[i][0].test(p)){for(var j=0;j<t[i][1].length;j++)a(t[i][1][j]);break}` +
          (libraryFiles.length
            ? `try{for(var k=0;k<localStorage.length;k++)if((localStorage.key(k)||"").indexOf("sb-")===0){var f=${JSON.stringify(libraryFiles)};for(var m=0;m<f.length;m++)a(f[m]);break}}catch(e){}`
            : '') +
          `})()`
        return [{ tag: 'script', children: script, injectTo: 'head' as const }]
      },
    },
  }
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    prepaintPlugin(),
    heroPreloadPlugin(),
    routePreloadPlugin(),
    movedAddressesPlugin(),
    woff2OnlyPlugin(),
  ],
  build: {
    // The logo's sized copies stay files of their own (inlineAsset).
    assetsInlineLimit: inlineAsset,
    rolldownOptions: {
      output: {
        // The switches keep a chunk of their own (features-[hash].js) now
        // that src/main.tsx reads one, so the accessibility tests can load
        // the very switches a build was made with (test/a11y/builds.spec.ts).
        // utils-[hash].js holds tslib, the small helper library the sign-in
        // library and the dialog parts both use, so tslib never becomes a file
        // of its own when the parts fetched on demand that ask for it differ
        // from those that ask for the sign-in library. The class helpers
        // (src/lib/utils.ts with clsx and tailwind-merge) land in the core
        // group below, as the build shows.
        codeSplitting: {
          groups: [
            { name: 'features', test: /[\\/]src[\\/]lib[\\/]features\.ts$/ },
            // Vite's loader for files fetched on demand stays a file of its own where several files use it.
            { name: 'preload-helper', priority: 20, minShareCount: 2, test: /vite[\\/]preload-helper/ },
            // React, the router and the small modules the first script and most pages share, as one file instead of fifteen:
            // a request costs a round trip on a slow line (scripts/check-chunks.ts keeps the count down). The Facebook and
            // Instagram marks are here too: the header, the footer and the news feed all draw them. So is what the phone's dock
            // shares (dockParts), which the first script and the event page's register bar both read. So are the site settings
            // and the member card's two calls, which the header's My card shares with other pages. The event row's few words are here for the same reason.
            { name: 'core', test: /([\\/]node_modules[\\/](react|react-dom|react-router|scheduler)[\\/])|([\\/]src[\\/](lib[\\/](brand|authClient|http|nav|drawsNothing|badgeStatus|eventRowWords|leaveGuard|siteSettings)|hooks[\\/](useNow|useColorScheme)|areas[\\/]live[\\/]api|areas[\\/]clubs[\\/]newClubStart|areas[\\/]membership[\\/]cardApi|contexts[\\/]auth-context|components[\\/](LcaMark|StatusBadge|layout[\\/]dockParts|ui[\\/](FacebookIcon|SocialIcons))|areas[\\/]admin[\\/](roles|api))\.tsx?$)|([\\/]domain[\\/](mail[\\/]senders|members[\\/]pastMember|clubs[\\/]regions|format[\\/](searchText|centralTime|clock)|scanner[\\/]scanDay)\.ts$)/ },
            // The page header and the loading shapes: the first script draws them while a page's code is on its way (loadingShapes),
            // and nearly every page draws the header, so they are one file with the small modules and icons they read.
            { name: 'page-header', test: /([\\/]src[\\/](components[\\/](PageHero|PageSeal|PageHeaderPhoto|LcaLogo|home[\\/]topStyle|layout[\\/](PagePlaceholder|LoadingRows))|contexts[\\/]heritage-layout|lib[\\/](pageNames|pagePlaceholders|pageHeaderPhotos|typeSwitches))\.tsx?$)|([\\/]node_modules[\\/]lucide-react[\\/]dist[\\/]esm[\\/](createLucideIcon|Icon|icons[\\/](arrow-left|chevron-right))\.)/ },
            // The forms' error parts and the rules they share stay in one file, whichever pages draw them.
            { name: 'form-errors', test: /[\\/]src[\\/]components[\\/]forms[\\/]formError(s|Rules)\.tsx?$/ },
            // What Admin's pages share in small pieces stays in one file.
            { name: 'admin-shared', test: /[\\/]src[\\/](components[\\/]ScrollPanel|areas[\\/]admin[\\/](secondStep|components[\\/]SecondStepNeeded))\.tsx?$/ },
            // Which day it is for an event, and what reads it, stay in one file, whichever pages ask.
            // So does what says an event is already entered, which the Tournaments page and the event page both read.
            { name: 'event-days', test: /([\\/]domain[\\/]events[\\/]discovery|[\\/]src[\\/]areas[\\/]events[\\/](clearinghouse|myEntries|entryMarks))\.ts$/ },
            { name: 'utils', test: /([\\/]src[\\/]components[\\/]ui[\\/]button\.tsx$)|([\\/]src[\\/]lib[\\/]utils\.ts$)|([\\/]node_modules[\\/](clsx|tailwind-merge|tslib)[\\/])|([\\/]domain[\\/]events[\\/]cancelled\.ts$)|([\\/]domain[\\/]mail[\\/]helpReply\.ts$)/ },
          ],
        },
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@domain': path.resolve(__dirname, './domain'),
    },
  },
})
