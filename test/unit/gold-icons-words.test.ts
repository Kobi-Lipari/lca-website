// test/unit/gold-icons-words.test.ts
//
// Nothing relies on gold alone (WS01 step 25). Step 25 moved every gold
// text class on a light ground to text-gold-ink, and every one of them was
// an icon: a pin, a map marker, a calendar, a person, a trophy and the like.
// An icon in a colour is not a status in words, so each must sit beside
// words that say what it marks, in a colour of their own. This reads every
// text-gold-ink in the TSX files with the reader of
// test/unit/helpers/jsxClasses.ts and holds that:
// - each is on an icon (a lucide-react icon the file imports, or an icon
//   held in a variable or prop), except the word "Pinned" the News page
//   draws beside its pin under the new look;
// - each icon has words beside it, outside the icon itself: in the element
//   that holds it (78 of the 80 icons) or in the element around that (the
//   scanner's sign-in and camera cards), never past the component it is
//   drawn in;
// - the News page's pin is the one icon whose meaning was its colour and a
//   name for screen readers only, and under the new look it carries the word.
// The gold "State champions" link on the /tournaments hero, which colour
// alone set apart from the words around it until hovered, keeps its line as
// it is, and with newLook off it is today's; under the new look a rule in
// src/index.css underlines it (step 32). Both are pinned here, so a change
// to either means updating this test and the record together
// (REDESIGN_STATUS.md, Follow-ups).
import { describe, expect, it } from 'vitest'
import { tokensOf, tsxFiles } from '../../scripts/codemods/semantic-colours'
import { read, ROOT } from './helpers/cssTokens'
import { jsxTree, type JsxNode } from './helpers/jsxClasses'

/** The icon components a file can draw: the names it imports from lucide-react, and an icon held in a variable or a prop. */
function iconNames(source: string): Set<string> {
  const names = new Set<string>()
  for (const m of source.matchAll(/import\s*\{([^}]*)\}\s*from\s*'lucide-react'/g)) for (const n of m[1].split(',')) if (n.trim()) names.add(n.trim().split(/\s+as\s+/).pop()!)
  return names
}
const isIcon = (node: JsxNode, icons: Set<string>) => icons.has(node.tag) || /(?:^|\.)icon$/i.test(node.tag) || /Icon$/.test(node.tag)

/** Whether an element, or anything inside it, puts words on the page. */
const hasWords = (node: JsxNode): boolean => node.text || node.children.some(hasWords)

/** The words beside an icon: its holder, or the holder's holder, within its component, with words outside the icon. */
function wordsBeside(icon: JsxNode): JsxNode | null {
  let inner: JsxNode = icon
  for (let level = 0, holder = icon.parent; holder && level < 2; level++, inner = holder, holder = holder.parent) {
    if (holder.component !== icon.component) break
    if (holder.text || holder.children.some((c) => c !== inner && hasWords(c))) return holder
  }
  return null
}

interface GoldInkUse {
  where: string
  node: JsxNode
  icon: boolean
}

const uses: GoldInkUse[] = tsxFiles(ROOT).flatMap((file) => {
  const icons = iconNames(read(file))
  return jsxTree(file)
    .filter((n) => n.pieces.some((p) => tokensOf(p.text).some(({ token }) => token.utility === 'text-gold-ink' && token.variants === '')))
    .map((n) => ({ where: `${file}:${n.line} <${n.tag}>`, node: n, icon: isIcon(n, icons) }))
})

describe('every gold-ink mark on a light ground sits beside words (step 25)', () => {
  it('finds the uses: the icons step 25 moved, and the word "Pinned" beside the News page\'s pin', () => {
    // 82 classes were rewritten, 2 of them in commented-out code, which draws nothing: 80 icons were drawn, and the word.
    // The Menu sheet's tiles design (decision 118) adds four icons, each beside its words: the section icon of a tile
    // that opens a level, of a tile that is a link and of a level's heading, and the tab bar's current tab's icon.
    // Decision 119 takes the contact page's map pin away with its State row, and gives the Facebook mark the gold
    // ink on the homepage and the News page in place of News's building: 83.
    // The event page's venue block (WS05, behind newEventPage) adds one, its map pin beside the venue's words: 84.
    // The mixed Facebook and Instagram feed adds five, each beside its source's name: the Instagram mark in the
    // News page's feed heading, a card's Facebook or Instagram mark over its date, and the two in the feed's own
    // heading on the homepage: 89.
    // The Menu sheet's sections became rows, with no icon chips, which takes the two tile icons away: 87. Its second level's heading keeps its own.
    // The contact page's mailing address and Board and regions rows add two, each beside its words: 89.
    // The Records page's rows add the arrow beside each record's name: 90.
    // A tournament row that opens in place, and My LCA's next tournaments, each have a chevron beside the event's name: 92.
    expect(uses.filter((u) => u.icon)).toHaveLength(92)
    expect(uses.filter((u) => u.icon && /layout\/(MobileMenu|BottomTabs)\.tsx:/.test(u.where)).map((u) => u.where.replace(/:\d+ /, ' '))).toEqual([
      'src/components/layout/BottomTabs.tsx <Icon>',
      'src/components/layout/MobileMenu.tsx <Icon>',
    ])
    // The homepage's event list and side cards (homeSidePanel) add ten gold ink words, each a link or a date block's month
    // with its own words, and the Start here band and News section (homeDoorsV2, homeNewsV2) add six more (the doors' arrow, then the Follow links and the gold text links of News): and the honour roll and compact membership bands (homeChampionsV2, homeMembershipV2) add four more (the honour roll's big years, the membership band's ticks, its See everything link and its Renew link): and the lighter homepage's bands (homeLighter) add seven more, each a gold text link or year beside its own words (the honour roll's caps label and its See all state champions link, the Details and See all tournaments links of the lighter list, the lighter membership band's caps label, its Renew link and its See everything link): the News page's Pinned stays the last.
    // The event row's date tile (eventRow, DateBlock's monthFirst) adds the month's gold ink words, drawn in two elements (a day and a range).
    // The Records pages add a heading's number and a provision's number, each words of their own.
    expect(uses.filter((u) => !u.icon).map((u) => u.where.replace(/:\d+ /, ' '))).toEqual([
      'src/areas/governance/components/RecordBody.tsx <span>',
      'src/areas/governance/components/RecordBody.tsx <span>',
      'src/components/DateBlock.tsx <span>',
      'src/components/DateBlock.tsx <span>',
      'src/components/home/ChampionCard.tsx <Link>',
      'src/components/home/ChampionsBand.tsx <p>',
      'src/components/home/ChampionsBand.tsx <Link>',
      'src/components/home/ChampionsBand.tsx <p>',
      'src/components/home/DoorRows.tsx <span>',
      'src/components/home/HomeDateBlock.tsx <span>',
      'src/components/home/HomeDateBlock.tsx <span>',
      // The event rows' Details links are underlined ink links since the button roles, so only the "See all tournaments" line stays gold.
      'src/components/home/LighterEvents.tsx <Link>',
      'src/components/home/MembershipBand.tsx <span>',
      'src/components/home/MembershipBand.tsx <Link>',
      'src/components/home/MembershipBand.tsx <Link>',
      'src/components/home/MembershipBand.tsx <Link>',
      'src/components/home/MembershipBand.tsx <Link>',
      'src/components/home/NewsBand.tsx <a>',
      'src/components/home/NewsBand.tsx <Link>',
      'src/components/home/NewsBand.tsx <a>',
      'src/components/home/NewsBand.tsx <a>',
      'src/components/home/NewsBand.tsx <a>',
      'src/components/home/OrganizersCard.tsx <Link>',
      'src/components/home/ScholasticCard.tsx <Link>',
      'src/components/home/UpcomingList.tsx <a>',
      'src/components/home/UpcomingList.tsx <Link>',
      'src/components/home/UpcomingList.tsx <Link>',
      'src/components/home/UpcomingList.tsx <button>',
      'src/components/home/WeekendCard.tsx <Link>',
      'src/pages/NewsPage.tsx <span>',
    ])
    for (const u of uses.filter((w) => !w.icon && !w.where.includes('DoorRows'))) expect(hasWords(u.node), u.where).toBe(true)
  })

  it('each icon has words beside it, so its gold is never the only sign of what it marks', () => {
    expect(uses.filter((u) => u.icon && !wordsBeside(u.node)).map((u) => u.where)).toEqual([])
  })

  it('reads words beside an icon, and finds none beside a bare one', () => {
    const page = (body: string) => jsxTree('src/pages/Planted.tsx', `import { Pin, Trophy } from 'lucide-react'\nexport function Planted({ n }: { n: number }) {\n  return (\n    <main>\n      ${body}\n    </main>\n  )\n}\n`)
    const iconIn = (nodes: JsxNode[]) => nodes.find((n) => n.tag === 'Pin' || n.tag === 'Trophy')!
    expect(wordsBeside(iconIn(page('<h2><Trophy className="text-gold-ink" /> Champions</h2>')))).not.toBeNull()
    expect(wordsBeside(iconIn(page('<div><Trophy className="text-gold-ink" /><p>Champions</p></div>')))).not.toBeNull()
    expect(wordsBeside(iconIn(page('<p><Pin className="text-gold-ink" />{n}</p>')))).not.toBeNull()
    expect(wordsBeside(iconIn(page('<div><div><Pin className="text-gold-ink" /></div></div>')))).toBeNull()
    // Words three levels up are not beside the icon.
    expect(wordsBeside(iconIn(page('<section><div><div><Pin className="text-gold-ink" /></div></div><p>Elsewhere</p></section>')))).toBeNull()
    expect(wordsBeside(iconIn(page('<p><Pin className="text-gold-ink" aria-label="Pinned" /></p>')))).toBeNull()
  })
})

describe('the pins on the news pages', () => {
  it('the News page marks a pinned post with the word under the new look, and with the icon\'s name alone without it', () => {
    const news = read('src/pages/NewsPage.tsx')
    expect(news).toMatch(/FEATURES\.newLook \? \(\s*<span className="[^"]*text-gold-ink[^"]*">\s*<Pin className="size-3" aria-hidden="true" \/>\s*Pinned\s*<\/span>/)
    expect(news).toContain('<Pin className="size-3 text-gold-ink" aria-label="Pinned" />')
  })

  it('the post page on its navy hero already says Pinned in words, and keeps brand gold there', () => {
    const post = read('src/pages/NewsPostPage.tsx')
    expect(post).toMatch(/<Pin className="size-3\.5 text-lca-gold" \/> Pinned<\/span>/)
  })

  it('the admin list of posts keeps its pin with its name, the decision step 25 records for WS10 to revisit', () => {
    const panel = read('src/areas/admin/components/PostsPanel.tsx')
    expect(panel).toMatch(/<Pin className="[^"]*text-gold-ink[^"]*" aria-label="Pinned" \/>/)
    expect(read('docs/history/REDESIGN_STATUS-2026-11-18.md')).toContain('- **The pin in the admin list of posts (step 25).**')
  })
})

describe('the State champions link (step 25, underlined under the new look in step 32)', () => {
  // Brand gold on the navy hero at 6.51:1, set apart from the white words
  // around it by its colour until hovered, which the accessibility checker's
  // link-in-text-block finds. With newLook off it is today's link, underlined
  // on hover only; under the new look a rule underlines a brand gold link
  // that is a paragraph's own (PageHero draws the subtitle as a paragraph),
  // and test/a11y/scopes.spec.ts finds no link-in-text-block on the page.
  it('is brand gold on the /tournaments hero, underlined on hover with newLook off and always under the new look', () => {
    const page = read('src/pages/TournamentsPage.tsx')
    expect(page).toContain('<Link to="/champions" className="text-lca-gold hover:underline">State champions →</Link>')
    const css = read('src/index.css')
    expect(css).toMatch(/:root\[data-look="new"\] p > a\.text-lca-gold \{\s*text-decoration-line: underline;\s*\}/)
    const status = read('docs/history/REDESIGN_STATUS-2026-11-18.md')
    expect(status).toContain('- **The State champions link (step 25; older than the step).**')
    expect(status).toContain('Nothing relies on colour alone')
  })
})
