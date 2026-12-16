// scripts/darkContrast.ts
//
// Contrast ratios of the dark look's key pairs, worked out from the tokens in
// src/index.css as a browser cascades them (decision 124, dark option A:
// navy continuity). It prints the table that REDESIGN_STATUS.md's decision
// 124 section records; test/unit/dark-contrast.test.ts holds every row to its
// floor and the recorded table to this script's output, so neither can drift.
//
//   node --no-warnings --experimental-strip-types scripts/darkContrast.ts
//
// The pairs are the ones the owner's brief names: body text on the page, the
// card and the raised surface, muted text on every surface and on each status
// tint, the words on each fixed navy band, on the gold button and on the map,
// and the lines (the borders of the status notices and badges, dividers, card and field borders, outlined controls, the
// white-on-navy lines) and the focus ring against the surface each sits on.
// Floors: body words 7:1 and never under 4.5:1, muted words 4.5:1, words on
// a navy band 7:1, lines, status borders and the ring 3:1, icons and fills 3:1.
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// The token reader of the unit tests is written for the test runner, which
// provides __dirname; give it the folder it expects.
const here = dirname(fileURLToPath(import.meta.url))
;(globalThis as { __dirname?: string }).__dirname = resolve(here, '../test/unit/helpers')
const { contrast, indexCssRules, rootTokens } = await import('../test/unit/helpers/cssTokens.ts')

export interface Row {
  group: string
  pair: string
  fg: string
  bg: string
  ratio: number
  floor: number
}

/** The brand navy of the header, the heroes and the footer, which dark mode leaves as it is. */
const NAVY = '#1a2744'
/** Brand gold, the gold button's fill. */
const GOLD = '#c8a94a'

export function rows(): Row[] {
  const t = rootTokens(indexCssRules(), { look: true, dark: true })
  const get = (name: string) => {
    const v = t.get(name)
    if (!v) throw new Error(`${name} is not set`)
    return v
  }
  const out: Row[] = []
  const add = (group: string, pair: string, fg: string, bg: string, floor: number) => out.push({ group, pair, fg, bg, ratio: contrast(fg, bg), floor })

  const surfaces: Array<[string, string]> = [['page', get('--ground')], ['card', get('--surface')], ['muted panel', get('--surface-2')], ['raised', get('--raised')]]
  for (const [name, bg] of surfaces) add('Body text', `text on ${name}`, get('--ink'), bg, 7)
  for (const [name, bg] of surfaces) add('Muted text', `muted text on ${name}`, get('--ink-muted'), bg, 4.5)
  for (const [name, bg] of surfaces) add('Gold and links', `gold on ${name}`, get('--gold-ink'), bg, 4.5)

  add('Navy bands', 'white on navy (header, heroes, footer)', get('--on-navy'), NAVY, 7)
  add('Navy bands', 'text on navy', get('--ink'), NAVY, 7)
  add('Navy bands', 'softer white (white at 30 to 65 per cent becomes this) on navy', get('--on-navy-muted'), NAVY, 7)
  add('Navy bands', 'muted text on navy', get('--ink-muted'), NAVY, 4.5)
  add('Navy bands', 'brand gold words on navy', get('--gold-on-dark'), NAVY, 4.5)
  add('Navy bands', 'light gold words on navy', get('--gold-on-dark-badge'), NAVY, 4.5)
  add('Gold button', 'navy words on the brand gold fill', NAVY, GOLD, 4.5)

  const tones: Array<[string, string, string]> = [
    ['open', '--status-open', '--status-open-tint'],
    ['soon', '--status-soon', '--status-soon-tint'],
    ['full and waitlist', '--status-full', '--status-full-tint'],
    ['partner and info', '--status-partner', '--status-partner-tint'],
    ['closed', '--status-closed', '--status-closed-tint'],
  ]
  for (const [name, words, tint] of tones) {
    add('Status', `${name}: words on its tint`, get(words), get(tint), 4.5)
    add('Status', `${name}: muted text on its tint`, get('--ink-muted'), get(tint), 4.5)
    add('Status', `${name}: body text on its tint`, get('--ink'), get(tint), 7)
  }
  const lines: Array<[string, string, string]> = [
    ['open and success', '--status-open-line', '--status-open-tint'],
    ['soon and warning', '--status-soon-line', '--status-soon-tint'],
    ['full, waitlist and error', '--status-full-line', '--status-full-tint'],
    ['partner and info', '--status-partner-line', '--status-partner-tint'],
  ]
  for (const [name, line, tint] of lines) {
    for (const [surface, bg] of surfaces) add('Status borders', `${name}: border on ${surface}`, get(line), bg, 3)
    add('Status borders', `${name}: border on its own tint`, get(line), get(tint), 3)
  }
  for (const [name, bg] of surfaces) add('Status', `ok words on ${name}`, get('--ok'), bg, 4.5)
  for (const [name, bg] of surfaces) add('Status', `error words on ${name}`, get('--bad'), bg, 4.5)
  add('Status', 'the live tag, white on its red', get('--status-live'), get('--status-live-tint'), 4.5)
  add('Status', 'the LCA tag, dark words on gold', get('--status-lca'), get('--status-lca-tint'), 4.5)
  add('Status', 'a checked check-in toggle, white on its green', '#ffffff', get('--ok-fill'), 4.5)
  add('Status', 'the toggle against the card', get('--ok-fill'), get('--surface'), 3)
  add('Status', 'ok words on the scanner\'s mark', get('--ok'), get('--mark-ok'), 4.5)
  add('Status', 'soon words on the scanner\'s mark', get('--status-soon'), get('--mark-warn'), 4.5)
  add('Status', 'Facebook link on the card', get('--facebook-link'), get('--surface'), 4.5)
  add('Status', 'Facebook link on the info tint', get('--facebook-link'), get('--status-partner-tint'), 4.5)

  for (const [name, bg] of surfaces) add('Lines', `divider and card border on ${name}`, get('--hairline'), bg, 3)
  add('Lines', 'divider and card border on navy', get('--hairline'), NAVY, 3)
  for (const [name, bg] of surfaces) add('Lines', `input border and outlined button on ${name}`, get('--field'), bg, 3)
  add('Lines', 'input border on navy', get('--field'), NAVY, 3)
  add('Lines', 'white lines under 30 per cent on navy (become this)', get('--line-on-navy'), NAVY, 3)
  add('Lines', 'gold lines under 80 per cent (become this) on navy', get('--gold-line'), NAVY, 3)
  add('Lines', 'gold lines under 80 per cent on the card', get('--gold-line'), get('--surface'), 3)
  for (const [name, bg] of surfaces) add('Focus ring', `ring on ${name}`, get('--focus'), bg, 3)
  add('Focus ring', 'ring on navy', get('--focus'), NAVY, 3)

  add('Map', 'state names on the land', get('--map-state-name'), get('--map-land'), 4.5)
  add('Map', 'state names on the abroad land', get('--map-state-name'), get('--map-abroad'), 4.5)
  add('Map', 'town names on Louisiana', get('--map-town-name'), get('--map-state'), 7)
  add('Map', 'town names on the land', get('--map-town-name'), get('--map-land'), 7)
  add('Map', 'town names on their halo', get('--map-town-name'), get('--map-halo'), 7)
  add('Map', 'town dots on Louisiana', get('--map-town-dot'), get('--map-state'), 3)
  add('Map', 'Louisiana\'s outline against the water', get('--map-state-edge'), get('--map-water'), 3)
  add('Map', 'Louisiana against the land', get('--map-state'), get('--map-land'), 1.2)
  add('Map', 'the land against the water', get('--map-land'), get('--map-water'), 1.2)
  add('Map', 'parish lines on Louisiana', get('--map-parish'), get('--map-state'), 1.5)
  add('Map', 'state lines on the land', get('--map-state-line'), get('--map-land'), 3)
  add('Map', 'the coast and lake edges against the water', get('--map-water-edge'), get('--map-water'), 3)
  add('Map', 'the water against the card around it', get('--map-water'), get('--surface'), 1.1)
  return out
}

/** The table as Markdown, the form REDESIGN_STATUS.md records. */
export function table(): string {
  // No leading pipe: the record's other tests read every line that starts with one as a row of the acceptance table.
  const lines = ['Group | Pair | Text or line | Ground | Ratio | Floor |', '---|---|---|---|---|---|']
  for (const r of rows()) lines.push(`${r.group} | ${r.pair} | \`${r.fg}\` | \`${r.bg}\` | ${r.ratio.toFixed(2)}:1 | ${r.floor}:1 |`)
  return lines.join('\n')
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(table())
  const failing = rows().filter((r) => r.ratio < r.floor)
  if (failing.length > 0) {
    console.error(`\n${failing.length} pair(s) under their floor:`)
    for (const r of failing) console.error(`  ${r.group}: ${r.pair}: ${r.ratio.toFixed(2)}:1, needs ${r.floor}:1`)
    process.exitCode = 1
  }
}
