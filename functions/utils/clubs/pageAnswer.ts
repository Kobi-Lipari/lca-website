// functions/utils/clubs/pageAnswer.ts
//
// The new club page's answer, built once for both of its readers: the read
// behind the page the app draws, GET /api/clubs/:id/page (WS09 step 20), and
// the page the server writes before any script, functions/clubs/[id].ts
// (WS09 step 23). Both find the club by clubNamedBy and build the answer by
// clubPageAnswer, so the HTML a search engine reads and the page a visitor
// sees come from the same queries and the same listing rule. Who may read is
// each caller's own: this file reads no sign-in, and one constant only,
// CLUB_PAGES_ON, for the one key of WS09 step 31 (rep_wanted below) and the
// people who run the club (decision 19, people below).
//
// The address part is looked up in a fixed order: a current slug, then an
// old slug from club_slug_history, then a club's id. A slug and an old slug
// are matched as the slug rule writes them (domain/clubs/slug.ts), trimmed
// and in lower case; an id is matched as it came, then the same way. The
// answer names the club's current slug, or its id while it has none, so the
// page can put the right address in the bar.
//
// Today's club answer, GET /api/clubs/[id], reads the first two steps of the
// order (clubIdByShortAddress) after its own lookup by id, so a club's short
// address finds today's club page too (choice 8 (a)).
//
// The answer is built from named columns, never a spread of a row, and
// carries no email address, roster, member's id, count of members,
// keeper's id or name, told_by, confirmed_by, stored stamp or column of the
// approval wait. Who keeps the club is not in it at all (decision 12):
// where a message from the Contact form goes is one word of a closed list,
// read by relayKind in ./relay.ts (WS09 step 26), never a name or an address.
// Where a suggestion from Suggest an update goes is one word of a closed list
// too, read by suggestionGoesTo in ./suggestions.ts (WS09 step 28).
// The told line comes as words, "Last checked" and a month
// (functions/utils/clubs/authorLine.ts). The events are the club's listed
// events, through listedWhere, with the keys a visitor's event answers
// already carry; the news rows are today's club answer's, by its rule.
// While CLUB_PAGES_ON is set it also carries the people who run the club
// (club_officers, decision 19), each by role and full name alone, in the
// order they were added; with it unset it carries none of them and reads
// none. The club's photos (WS09 step 36, migration 0077) come the same way,
// each by its address and caption, photo 1 first, while CLUB_PAGES_ON is set
// or, for the keepers' preview, while CLUB_KEEPERS_ON and CLUB_PHOTOS_ON are
// both set; otherwise the table is not read and the answer is as it was. A
// table not there yet gives no photos and one log line (./photos.ts).
import { clubToldLine } from './authorLine'
import { listPublicClubPeople } from './memberView'
import { CLUB_KEEPERS_ON, CLUB_PAGES_ON } from './pages'
import { CLUB_PHOTOS_ON } from './photoSwitch'
import { pagePhotos } from './photos'
import { nearestClubs } from './nearest'
import { relayKind } from './relay'
import { suggestionGoesTo } from './suggestions'
import { listedWhere } from '../events/listing'
import { CANCEL_TIME_COLUMN, listedRow } from '../../../domain/events/cancelled'
import { louisianaToday } from '../news/dates'
import { clubNewsActiveWhere } from '../../../domain/news/activeWindow'
import { clubPageSections, filled } from '../../../domain/clubs/sections'
import type { ClubPageEvent, ClubPageResponse } from '../../../domain/contracts/clubPage'

/** Navy, the colour a club with none of its own is drawn in (LCA.navy in src/lib/brand.ts). */
export const PAGE_NAVY = '#1a2744'

/** The database's default colour (migration 0009), brand gold: a club that still has it has not picked one. */
const DEFAULT_GOLD = '#c8a94a'

/** The longest address part looked up; anything longer names no club. */
export const ADDRESS_MAX = 200

/** The club's columns this answer reads, by name. The two stamps and told_by are read for the told line's month and never answered. */
const PAGE_COLUMNS = `id, name, city, region, color, image_url, slug, about_text, how_we_meet_text, cost_text, welcome_text,
  weekend_play, scholastic_friendly, contact_name_public, facebook_url, website_url, other_url, told_updated_at, told_by, last_confirmed_at`

/** A club as the page's answer reads it. */
export interface PageClub {
  id: string
  name: string
  city: string
  region: string | null
  color: string | null
  image_url: string | null
  slug: string | null
  about_text: string | null
  how_we_meet_text: string | null
  cost_text: string | null
  welcome_text: string | null
  weekend_play: number
  scholastic_friendly: number
  contact_name_public: string | null
  facebook_url: string | null
  website_url: string | null
  other_url: string | null
  told_updated_at: string | null
  told_by: string | null
  last_confirmed_at: string | null
}

/** The address part as the slug rule writes a slug: trimmed and in lower case. */
export function asSlug(value: string): string {
  return value.trim().toLowerCase()
}

/** The address part as it came, decoded when it was sent encoded. */
export function addressAsGiven(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/** The address part trimmed, and as a slug; null when it is empty or longer than ADDRESS_MAX. */
function addressPart(raw: string): { given: string; slug: string } | null {
  const given = addressAsGiven(raw).trim()
  const slug = asSlug(given)
  if (slug === '' || given.length > ADDRESS_MAX) return null
  return { given, slug }
}

/** The club a slug names: its current slug first, then an old slug. */
async function byShortAddress<T>(db: D1Database, columns: string, slug: string): Promise<T | null> {
  const bySlug = await db.prepare(`SELECT ${columns} FROM clubs WHERE slug = ?`).bind(slug).first<T>()
  if (bySlug) return bySlug
  return db
    .prepare(`SELECT ${columns} FROM clubs WHERE id = (SELECT club_id FROM club_slug_history WHERE old_slug = ?)`)
    .bind(slug)
    .first<T>()
}

/** The club an address part names, by the fixed order: a current slug, an old slug, an id. */
export async function clubNamedBy(db: D1Database, raw: string): Promise<PageClub | null> {
  const part = addressPart(raw)
  if (!part) return null
  const { given, slug } = part
  const short = await byShortAddress<PageClub>(db, PAGE_COLUMNS, slug)
  if (short) return short
  const byId = await db.prepare(`SELECT ${PAGE_COLUMNS} FROM clubs WHERE id = ?`).bind(given).first<PageClub>()
  if (byId || given === slug) return byId ?? null
  return (await db.prepare(`SELECT ${PAGE_COLUMNS} FROM clubs WHERE id = ?`).bind(slug).first<PageClub>()) ?? null
}

/** The id of the club whose current slug, or else an old slug, the address part is, matched as clubNamedBy matches them. */
export async function clubIdByShortAddress(db: D1Database, raw: string): Promise<string | null> {
  const part = addressPart(raw)
  if (!part) return null
  return (await byShortAddress<{ id: string }>(db, 'id', part.slug))?.id ?? null
}

/** The address the club's page goes by: its current slug, or its id while it has none. */
export function clubAddress(club: Pick<PageClub, 'id' | 'slug'>): string {
  return club.slug ?? club.id
}

/** Stored text, or null when it has nothing in it. */
const text = (value: string | null): string | null => (filled(value) ? value : null)

/** The colour the page is drawn in: the club's own, or navy when it has none or still has the default gold. */
function pageColour(color: string | null): string {
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return PAGE_NAVY
  const lower = color.toLowerCase()
  return lower === DEFAULT_GOLD ? PAGE_NAVY : lower
}

/** The club's logo as the page may draw it: the path the logo upload stores on this site, or null. */
function pageLogo(imageUrl: string | null): string | null {
  return imageUrl && imageUrl.startsWith('/api/clubs/') ? imageUrl : null
}

/** The page's answer for a club found and admitted. */
export async function clubPageAnswer(db: D1Database, club: PageClub): Promise<ClubPageResponse> {
  const { results: places } = await db
    .prepare('SELECT name, street, note, latitude, longitude FROM club_places WHERE club_id = ? ORDER BY sort, id LIMIT 2')
    .bind(club.id)
    .all<{ name: string; street: string | null; note: string | null; latitude: number | null; longitude: number | null }>()

  const { results: events } = await db
    .prepare(
      `SELECT t.id, t.name, t.date, t.end_date, t.status, t.registration_status, t.max_players, ${CANCEL_TIME_COLUMN},
              (SELECT COUNT(*) FROM registrations r
                WHERE r.tournament_id = t.id AND r.withdrawn_at IS NULL AND r.waitlisted_at IS NULL) AS registered_count
         FROM tournaments t
        WHERE t.club_id = ? AND ${listedWhere('t')}
        ORDER BY t.date DESC, t.id`,
    )
    .bind(club.id)
    .all<ClubPageEvent>()

  // Today's club answer's rule for its news, as GET /api/clubs/[id] reads it: a post past its
  // last day to show (domain/news/activeWindow.ts) is left off.
  const { results: news } = await db
    .prepare(`SELECT id, title, excerpt, news_date FROM club_news WHERE club_id = ? AND ${clubNewsActiveWhere()} ORDER BY news_date DESC LIMIT 10`)
    .bind(club.id, louisianaToday())
    .all<{ id: string; title: string; excerpt: string; news_date: string }>()

  // The people who run the club (decision 19), only while CLUB_PAGES_ON is set: role and name, never an email or an id.
  // A row whose member is a child's profile or a walk-in row is left out (listPublicClubPeople), so a row added from
  // a roster before the club pages were on never puts a child's name on a public page; the keepers' list still shows it.
  const people = CLUB_PAGES_ON
    ? (await listPublicClubPeople(db, club.id)).map((p) => ({ role: p.role, name: p.full_name }))
    : null

  // The club's photos (WS09 step 36), only while the page or the keepers' photos are on; each constant read here.
  const photos = CLUB_PAGES_ON || (CLUB_KEEPERS_ON && CLUB_PHOTOS_ON) ? await pagePhotos(db, club.id) : null

  const told = clubToldLine(club)
  const nearest = await nearestClubs(db, club.id)
  // Where the Contact form's message goes, as one word: never who, never an address (WS09 step 26).
  const goesTo = await relayKind(db, club.id)
  // Where Suggest an update's suggestion goes, as one word: never who, never an address (WS09 step 28).
  const suggestionTo = await suggestionGoesTo(db, club.id)

  const about = {
    text: text(club.about_text),
    cost: text(club.cost_text),
    welcome: text(club.welcome_text),
    facebook: text(club.facebook_url),
    website: text(club.website_url),
    other: text(club.other_url),
    weekend_play: club.weekend_play === 1,
    scholastic_friendly: club.scholastic_friendly === 1,
  }
  const statement = text(club.how_we_meet_text)
  const placeRows = (places ?? []).map((p) => ({ name: p.name, street: text(p.street), note: text(p.note), latitude: p.latitude, longitude: p.longitude }))
  const eventRows = (events ?? []).map((e) => listedRow({
    id: e.id,
    name: e.name,
    date: e.date,
    end_date: e.end_date,
    status: e.status,
    registration_status: e.registration_status,
    max_players: e.max_players,
    registered_count: e.registered_count,
    cancelled_at: e.cancelled_at,
  }))
  const newsRows = (news ?? []).map((n) => ({ id: n.id, title: n.title, excerpt: n.excerpt, news_date: n.news_date }))

  return {
    club: {
      id: club.id,
      slug: clubAddress(club),
      name: club.name,
      city: club.city,
      region: text(club.region),
      color: pageColour(club.color),
      logo: pageLogo(club.image_url),
    },
    sections: clubPageSections({
      aboutText: about.text,
      costText: about.cost,
      welcomeText: about.welcome,
      links: [about.facebook, about.website, about.other],
      weekendPlay: about.weekend_play,
      scholasticFriendly: about.scholastic_friendly,
      statement,
      places: placeRows.length,
      events: eventRows.length,
      news: newsRows.length,
      photos: photos?.length ?? 0,
    }),
    about,
    statement: { text: statement, told },
    places: placeRows,
    contact: { name: text(club.contact_name_public), goes_to: goesTo },
    suggestion: { goes_to: suggestionTo },
    // Whether the club still wants its first rep (WS09 step 31): true while it has none, which is exactly while the
    // suggestion does not go to the club's rep, so no query more is made. Never who. A club may have as many reps as
    // it needs (decision 114), so the page invites a member to ask either way, and this chooses the invitation's words.
    // Sent only while CLUB_PAGES_ON is set, read here at each call, so with it unset the keepers' preview is the
    // base's answer to the byte.
    ...(CLUB_PAGES_ON ? { rep_wanted: suggestionTo !== 'club_rep' } : {}),
    ...(people ? { people } : {}),
    ...(photos ? { photos } : {}),
    events: eventRows,
    news: newsRows,
    nearest,
  }
}
