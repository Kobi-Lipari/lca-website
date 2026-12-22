// src/areas/clubs/directoryWords.ts
//
// The Clubs directory's own words (WS09 step 33), written once, so the page
// and its tests read one wording. Every count is counted from the clubs
// given, never typed in: the regions are those of REGIONS (five, by
// decision 14) that have a club in the answer.
import { PAGES } from '@/lib/pageNames'
import { CLUB_REQUEST_TITLES } from '@domain/clubs/newClub'
import { regionChoices } from '@domain/clubs/order'
import { SUGGEST_LINK } from '@domain/clubs/suggestion'

/** The page's one heading. */
export const DIRECTORY_TITLE = PAGES.clubs.name

/** "1 club" or "{N} clubs". */
const clubsWord = (count: number) => (count === 1 ? '1 club' : `${count} clubs`)

/** How many of the regions have a club among the clubs given. */
export function regionsWithClubs(clubs: ReadonlyArray<{ region: string | null }>): number {
  return regionChoices(clubs).filter((choice) => choice.count > 0).length
}

/** The line under the heading: "25 clubs · 5 regions · Find the nearest, or look around the whole state." */
export function stripLine(clubs: number, regions: number): string {
  return `${clubsWord(clubs)} · ${regions === 1 ? '1 region' : `${regions} regions`} · Find the nearest, or look around the whole state.`
}

/** The second sentence of the caption over the list, which a visitor needs before a first visit. */
export const CONFIRM_FIRST = 'Meeting times are as each club states them; confirm before a first visit.'

/** The caption over the whole list: "All 25 clubs, A to Z. Meeting times are as each club states them; confirm before a first visit." */
export function listCaption(clubs: number): string {
  return `${clubs === 1 ? 'The 1 club' : `All ${clubs} clubs`}, A to Z. ${CONFIRM_FIRST}`
}

/** A card's one gray line for a club that states no meeting time. The words are plain, and no link is in the row. */
export const THIN_CARD = 'Meeting times not listed yet'

/** Once above the list, after the count line: where a visitor who knows a club's times can say so. */
export const SUGGEST_HINT = 'Know when a club meets? Open its page and press Suggest an update.'

/** The one line where there is no map, and the list stands alone. */
export const NO_MAP = 'There is no map on this page. Every club is in the list below.'

/** The map's one caption line: what its marks mean, in words. A circle holds clubs of one town or, since decision 18, clubs whose marks would touch. */
export const MAP_KEY = 'Solid pin: meeting times listed · Hollow pin: not listed yet · Circle: clubs close together'

/** The same line with clubsOwnMap, whose pins are numbered. */
export const OWN_MAP_KEY = 'Each number is how many clubs are in that town. Press one to see them.'

/** With clubsOwnMap: the button that opens the street map of what is in view. */
export const STREET_MAP = 'Street map'

/** The button that brings the map back to the whole state. */
export const WHOLE_STATE = 'All of Louisiana'

/** The map's name, for a screen reader. */
export const MAP_NAME = 'Map of the clubs'
/** The placeholder's button, before the map's script is fetched. */
export const LOAD_MAP = 'Show the map'

/** The link before the list that goes straight to the map. */
export const SKIP_TO_MAP = 'Skip to the map'

/** The one sentence when the answer holds no club. */
export const NO_CLUBS = 'No clubs are listed yet.'

/** While the list loads. */
export const LOADING = 'Loading the clubs...'

/** When the list is slow to come. */
export const SLOW = 'The list of clubs is taking longer than usual.'

/** When the list could not be loaded. */
export const FAILED = 'The list of clubs could not be loaded.'

/** The button that asks for the list again. */
export const TRY_AGAIN = 'Try again'

/** How long the list may take before the page says it is slow, in milliseconds. */
export const SLOW_AFTER_MS = 8000

// The place, Near me, the two orders and the filters (WS09 step 34).

/** The one field's label. */
export const FIELD_LABEL = 'City, ZIP or club name'

/** The hint inside the search field while it is empty. */
export const FIELD_HINT = 'Town, ZIP or club name'

/** What the field's small question mark says: how the field is used, and what becomes of a place. */
export const FIELD_HELP = 'Type a city or ZIP to list the nearest clubs first, or part of a club\'s name to find it. Near me finds the nearest ZIP on this device: your device\'s exact position never leaves it, and only that ZIP is kept in the page\'s address.'

/** The button that asks the device where it is, once, on its press. */
export const NEAR_ME = 'Near me'

/** While the device is asked. */
export const FINDING = 'Finding the nearest ZIP...'

/** The pill once a place is known: "Near you: Baton Rouge 70808", or "Near you: 70352" for a ZIP code area with no town. */
export function nearYou(town: string | null, zip: string): string {
  return town ? `Near you: ${town} ${zip}` : `Near you: ${zip}`
}

/** The pill's button, which goes back to A to Z and the whole state. */
export const CLEAR_PLACE = 'Clear location'

/** When the device would not say, or could not. */
export const NOT_FOUND = 'We couldn\'t get your location. Type a city or ZIP.'

/** When the browser has no way to ask the device. */
export const NO_SUPPORT = 'This browser can\'t share a location. Type a city or ZIP.'

/** When the device has not answered in time. */
export const TOO_LONG = 'Finding your location took too long. Type a city or ZIP.'

/** How long the page waits for the device, in milliseconds, before it says so. */
export const DEVICE_WAIT_MS = 10000

/** A place typed or found outside Louisiana. */
export const OUTSIDE = 'That\'s outside Louisiana. Type a Louisiana city or ZIP.'

/** A typed town with no club of its own: "No club in Natchitoches yet. The nearest are listed first." */
export function noClubIn(town: string): string {
  return `No club in ${town} yet. The nearest are listed first.`
}

/** The link after it, to the form that starts a club. */
export const START_A_CLUB = 'Start a club?'

/** The two orders' group, and each order's button. */
export const ORDER_LABEL = 'Order'
export const A_TO_Z = 'A to Z'
export const NEAREST = 'Nearest'

/** Beside Nearest while no place is known: why it cannot be chosen yet. */
export const NEAREST_WHY = 'Press Near me, or type a place'

/** The thin divider before the clubs with no point, after the last club with a distance. */
export const NO_DISTANCE = 'Distance not known'

/** The list's name in each order. */
export const LIST_A_TO_Z = 'Clubs, A to Z'
export const LIST_NEAREST = 'Clubs, nearest first'

/** The caption over the whole list, nearest first: "All 25 clubs, nearest first. Meeting times are as each club states them; confirm before a first visit." */
export function nearestCaption(clubs: number): string {
  return `${clubs === 1 ? 'The 1 club' : `All ${clubs} clubs`}, nearest first. ${CONFIRM_FIRST}`
}

/** The Filters button, with how many filters are on: "Filters" or "Filters · 2 on". */
export function filtersButton(on: number): string {
  return on === 0 ? 'Filters' : `Filters · ${on} on`
}

/** How many filters are on: the region and each tick. */
export function filtersOn(filters: { region: string | null; weekends: boolean; scholastic: boolean }): number {
  return (filters.region === null ? 0 : 1) + (filters.weekends ? 1 : 0) + (filters.scholastic ? 1 : 0)
}

/** With clubsListFirst, on a phone: the menu's button ("A to Z · Filters", "Nearest · Filters · 2 on") and its sheet's title. */
export function orderMenuButton(order: string, on: number): string {
  return `${order} · ${filtersButton(on)}`
}
export const ORDER_MENU_TITLE = 'Order and filters'

/** With clubsListFirst, on a phone: the two views' group and chips. */
export const VIEW_LABEL = 'Show clubs as'
export const LIST_VIEW = 'List'
export const MAP_VIEW = 'Map'

/** The panel's parts. */
export const REGION = 'Region'
export const OWN_WORD = 'Only clubs that say so themselves'
export const WEEKENDS = 'Plays on weekends'
export const SCHOLASTIC = 'Scholastic friendly'
export const CLEAR = 'Clear'
export const DONE = 'Done'

// Phones and what sits under the list (WS09 step 35).

/** The link before the map, on a phone, that goes straight to the list. */
export const SKIP_TO_LIST = 'Skip to the list'

/** The sheet's name, for a screen reader. */
export const LIST_SHEET = 'List of clubs'

/** The sheet's button at its low rest, which raises it to the whole list. */
export const SHOW_LIST = 'Show the list'

/** The sheet's button at its full rest, which lowers it to show the map. */
export const SHOW_MAP = 'Map'

/** The Filters sheet's title and its own Close. */
export const FILTERS_TITLE = 'Filters'
export const CLOSE = 'Close'

/** The three tiles under the list. */
export const NOT_HERE = 'Not here?'
export const MISSING_CLUB = 'Missing a club?'
export const SUGGEST_A_CLUB = CLUB_REQUEST_TITLES.new_club
export const NO_CLUB_NEAR = 'No club near you?'
export const START_ONE = CLUB_REQUEST_TITLES.start_club
export const OUT_OF_DATE = 'Something out of date?'
export const OUT_OF_DATE_HOW = `Open the club's own page and press ${SUGGEST_LINK}.`

/** How long the field waits for the typing to pause before it reads what was typed, in milliseconds. */
export const TYPING_PAUSE_MS = 600

/** A town's name as the points file keeps it ("st francisville") written for the page ("St. Francisville"). */
export function townWords(key: string): string {
  return key
    .split(' ')
    .filter(Boolean)
    .map((word) => (word === 'st' ? 'St.' : word.replace(/(^|[-'])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase())))
    .join(' ')
}
