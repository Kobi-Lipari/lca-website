// domain/events/eventModeCopy.ts
// The one module that writes event mode's words (WS02 step 12): the line of
// the desktop strip, the phone's docked event bar (its two lines) and its
// banner, the buttons each carries and the "Players see:" echo a director or
// an admin gets. They all come from here, as section 3 of the phase 0 replan
// writes them, so the strip, the bar, the banner and the echo can never
// drift apart. The server calls it for `playersSee`; the site calls it for
// everything else, through src/lib/eventModeCopy.ts.
//
// Pure: it reads one item of GET /api/me/event-mode (domain/contracts/
// eventMode.ts) and returns words and the names of the places its buttons
// open. It reads no clock, so what it writes depends on the item alone, and
// the item's own fields say what moment it is (`phase`, `nextRoundStart`).
//
// The rules every line keeps (WS02 AC12 and the replan's notes):
// - no countdown and no word that changes by itself: a line changes only when
//   a new item arrives;
// - no shorthand: "Round 3" and "Board 6", never "R3" or "Bd 6";
// - every date carries its weekday ("Sat, Jun 12"); a range reads "Sat, Jun
//   12 to Sun, Jun 13", with no dash; times read "7:00 PM"; a half reads "½";
// - the buttons are named once here: "Event details", "Directions & details",
//   "TD console", "Open TD console" (banners), "Open check-in" and so on.
//
// Where the replan's table leaves a case open (a later playing day, a person
// with no section, an entry with no amount to show) the line follows the
// table's pattern; REDESIGN_STATUS.md lists each such line.
import type { EventModeItem, EventModePlayer } from '../contracts/eventMode'
import { formatDate, formatTime } from '../format'

/** Where a button goes. The site maps each to an address; the words are fixed here. */
export type EventTarget =
  | 'details'
  | 'directions'
  | 'console'
  | 'checkin'
  | 'standings'
  | 'pairings'
  | 'myBoard'
  | 'myPlayers'
  | 'seeBoards'
  | 'enterResults'
  | 'pairRound'
  | 'ratingReport'
  | 'support'
  | 'fixRoundTimes'

export interface EventAction {
  label: string
  to: EventTarget
}

/** The facts the words read: an item of the answer, before its echo and its key are set. */
export type EventModeFacts = Omit<EventModeItem, 'playersSee' | 'key'>

export interface EventModeWords {
  /** 'light' for the pre-event and final states, 'live' for a round that is posted, on or between rounds. */
  tint: 'light' | 'live'
  /** The strip's parts, in order; the strip is these joined by " · ". */
  parts: string[]
  /** The strip's line. */
  strip: string
  /** The strip's main button. */
  primary: EventAction
  /** Links beside it (they move into My LCA on tablets). */
  secondary: EventAction[]
  /** The phone's docked bar: a title and a second line. Absent where the table shows no bar. */
  bar?: { title: string; detail: string }
  /** The phone's banner, shown once for a new state. Absent where the table shows none. */
  banner?: { title: string; body: string; action?: EventAction }
  /** What players see, for a director or an admin: the player line of an entrant with nothing personal. */
  playersSee: string
  /** Each fix-it a director is shown, in words, with the button that mends it. */
  fixits: Array<{ text: string; action: EventAction }>
}

/** The button labels, by place. The banner's buttons read "Open ..." where the strip's do not. */
export const EVENT_ACTION_LABELS: Record<EventTarget, string> = {
  details: 'Event details',
  directions: 'Directions & details',
  console: 'TD console',
  checkin: 'Open check-in',
  standings: 'Final standings',
  pairings: 'Pairings',
  myBoard: 'My board',
  myPlayers: 'My players',
  seeBoards: 'See boards',
  enterResults: 'Enter results',
  pairRound: 'Pair the next round',
  ratingReport: 'Rating report',
  support: 'Something wrong? Tell the TD',
  fixRoundTimes: 'Add round times',
}

const act = (to: EventTarget, label?: string): EventAction => ({ label: label ?? EVENT_ACTION_LABELS[to], to })

/** Banner buttons: "Open TD console", "Open my board", "Dismiss" is the site's own. */
const BANNER_LABELS = {
  details: 'Event details',
  console: 'Open TD console',
  checkin: 'Open check-in',
  standings: 'Final standings',
  myBoard: 'Open my board',
  myPlayers: 'Open my players',
  enterResults: 'Enter results',
} as const

/** The three phases that read "Live": a round posted, on or between rounds (WS07). */
const ROUND_PHASES = new Set<EventModeFacts['phase']>(['roundPosted', 'roundInProgress', 'between'])

/** "Maya", "Maya and Theo", "Maya, Theo and Priya". */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** "Sat, Jun 12", or "Sat, Jun 12 to Sun, Jun 13" for a longer event. */
export function eventDays(startDate: string, endDate: string | null): string {
  const first = formatDate(startDate)
  return endDate && endDate > startDate ? `${first} to ${formatDate(endDate)}` : first
}

/** The clock of an instant written with Louisiana's offset: "2027-06-12T14:30:00-05:00" is "2:30 PM". */
function clockOf(instant: string): string {
  return formatTime(instant.slice(11, 16))
}

/** The calendar day of such an instant. */
function dayOf(instant: string): string {
  return instant.slice(0, 10)
}

/** "Half-point bye" wording of a bye's points: "½ point", "1 point", "0 points". */
function pointsWords(points: '½' | '1' | '0'): string {
  return points === '1' ? '1 point' : points === '0' ? '0 points' : '½ point'
}

const COLOR_WORDS = { white: 'White', black: 'Black' } as const

/** The round the next start belongs to, and when it is, as words: "Round 2 at 2:30 PM", with the day when it is not today. */
function roundAt(facts: EventModeFacts, withDay: boolean): string | null {
  // On the event day the round in the key is the day's first, which has started; only the next start is named.
  const n = facts.phase === 'eventDay' ? facts.nextRound : facts.nextRound ?? facts.round
  if (n === undefined) return null
  if (!facts.nextRoundStart) return `Round ${n}, time to be announced`
  const day = withDay ? `${formatDate(dayOf(facts.nextRoundStart))} ` : ''
  return `Round ${n} ${day}at ${clockOf(facts.nextRoundStart)}`
}

/** "Check in at the desk before Round 1 at 10:00 AM". */
function checkInBefore(facts: EventModeFacts): string {
  const at = roundAt(facts, false)
  return at ? `Check in at the desk before ${at}` : 'Check in at the desk'
}

/** Has the final standings' moment come: the event is marked completed, or every section's last round has a result. */
const isFinal = (facts: EventModeFacts) => facts.status === 'completed' || facts.resultsComplete

const noPersonal = (facts: EventModeFacts): EventModeFacts => ({ ...facts, players: [] })

function waitlistWords(p: EventModePlayer, you: boolean): string {
  return you ? `You're #${p.waitlistPosition ?? 1} on the waitlist` : `${p.firstName} is #${p.waitlistPosition ?? 1} on the waitlist`
}

/**
 * The word of the `dayBefore` phase, which runs on until 6:00 AM of the playing day: "Tomorrow", but "Today" for an
 * answer made after midnight on that day.
 */
function dayBeforeWord(facts: EventModeFacts): 'Today' | 'Tomorrow' {
  const playing = facts.nextRoundStart ? dayOf(facts.nextRoundStart) : facts.startDate
  return dayOf(facts.updatedAt) === playing && Number(facts.updatedAt.slice(11, 13)) < 6 ? 'Today' : 'Tomorrow'
}

/** A player's own parts before the event: where they are entered, any bye, and whether the entry is paid. */
function ownEntryParts(p: EventModePlayer): string[] {
  if (p.waitlistPosition !== undefined) return [waitlistWords(p, true)]
  const parts = [`You're in the ${p.section} section`]
  if (p.bye) parts.push(`Bye: Round ${p.bye.round}, ${pointsWords(p.bye.points)}`)
  parts.push(p.paid ? 'Entry paid' : 'Payment not finished')
  return parts
}

/** What a guardian reads of their children before the event: who is entered, who waits, whether the entries are paid. */
function childEntryParts(kids: readonly EventModePlayer[]): string[] {
  const waiting = kids.filter((k) => k.waitlistPosition !== undefined)
  const entered = kids.filter((k) => k.waitlistPosition === undefined)
  const parts: string[] = []
  if (entered.length > 0) parts.push(`${joinNames(entered.map((k) => k.firstName))} ${entered.length === 1 ? 'is' : 'are'} entered`)
  for (const k of waiting) parts.push(waitlistWords(k, false))
  const unpaid = entered.filter((k) => !k.paid)
  if (entered.length > 0) {
    parts.push(unpaid.length === 0 ? 'Entry paid' : `Payment not finished for ${joinNames(unpaid.map((k) => k.firstName))}`)
  }
  return parts
}

/** A director's counts: "42 registered · 3 unpaid · 2 waitlisted", leaving out a count that is zero. */
function directorCounts(facts: EventModeFacts, withCheckedIn = false): string[] {
  const td = facts.td
  if (!td) return []
  const parts = [`${td.registered} registered`]
  if (withCheckedIn) parts.push(`${td.checkedIn} checked in`)
  if (td.unpaid > 0) parts.push(`${td.unpaid} unpaid`)
  if (td.waitlisted > 0) parts.push(`${td.waitlisted} waitlisted`)
  return parts
}

/** "Maya: checked in 8:52 AM · Theo: not checked in yet". */
function childCheckIns(kids: readonly EventModePlayer[]): string[] {
  return kids
    .filter((k) => k.waitlistPosition === undefined)
    .map((k) => (k.checkedInAt ? `${k.firstName}: checked in ${clockOf(k.checkedInAt)}` : `${k.firstName}: not checked in yet`))
}

const enteredKids = (facts: EventModeFacts) => facts.players.filter((k) => k.waitlistPosition === undefined)

/** What the player line leads with: the phase's word and, where the table puts it, the event's name. */
function lead(word: string, facts: EventModeFacts, withName: boolean): string[] {
  return withName ? [word, facts.name] : [word]
}

/**
 * The player line's parts for the phase, for an entrant with `facts.players`
 * (own entry first). With `withName` false it is the echo's words: the same
 * line with the event's name left out, since the echo sits under it.
 */
function playerParts(facts: EventModeFacts, withName: boolean): string[] {
  const own = facts.players[0]
  const others = facts.players.slice(1).filter((k) => k.waitlistPosition === undefined).map((k) => k.firstName)
  const alsoEntered = others.length > 0 ? [`Also entered: ${joinNames(others)}`] : []
  switch (facts.phase) {
    case 'week':
      return [...lead('This week', facts, withName), eventDays(facts.startDate, facts.endDate), ...(own ? ownEntryParts(own) : []), ...alsoEntered]
    case 'dayBefore':
      return [
        ...lead(dayBeforeWord(facts), facts, withName),
        ...(own?.waitlistPosition !== undefined ? [waitlistWords(own, true)] : [checkInBefore(facts), ...(facts.venue ? [facts.venue] : [])]),
        ...alsoEntered,
      ]
    case 'checkin':
      return [
        ...lead('Today', facts, withName),
        ...(own?.waitlistPosition !== undefined
          ? [waitlistWords(own, true)]
          : [checkInBefore(facts), ...(own ? [own.checkedInAt ? `Checked in ${clockOf(own.checkedInAt)}` : 'Not checked in yet'] : [])]),
        ...alsoEntered,
      ]
    case 'eventDay':
      return [...lead('Today', facts, withName), roundAt(facts, false) ?? 'Rounds are under way', ...alsoEntered]
    case 'roundPosted': {
      const r = facts.round ?? 0
      const where = own?.bye?.round === r
        ? [`Round ${r}: ${pointsWords(own.bye.points)} bye`]
        : own?.board !== undefined
          ? [`Board ${own.board}`, `${own.color ? COLOR_WORDS[own.color] : 'Colors to be announced'}${own.opponent ? ` vs ${own.opponent}` : ''}`]
          : own ? [`Round ${r} pairings aren't posted yet for ${own.section}`] : []
      return ['Live', `Round ${r} of ${facts.roundsTotal}`, ...where, ...(facts.nextRoundStart ? [`starts ${clockOf(facts.nextRoundStart)}`] : []), `Updated ${clockOf(facts.updatedAt)}`]
    }
    case 'roundInProgress': {
      const r = facts.round ?? 0
      return ['Live', `Round ${r} in progress`, ...(own?.board !== undefined ? [`Board ${own.board}${own.color ? `, ${COLOR_WORDS[own.color]}` : ''}`] : []), `Updated ${clockOf(facts.updatedAt)}`]
    }
    case 'between': {
      const r = facts.round ?? 0
      const resultWord = own?.result === 'won' ? 'Won' : own?.result === 'lost' ? 'Lost' : own?.result === 'draw' ? 'Drew' : null
      const next = roundAt(facts, true)
      return [resultWord ? `Round ${r}: ${resultWord}` : `Round ${r} results are in`, ...(own?.score ? [`Your score ${own.score}`] : []), ...(next ? [`${next}, not paired yet`] : [])]
    }
    case 'final':
      return ['Final standings posted', ...(own ? finalScore(own, facts.roundsTotal) : [])]
    case 'after':
      return isFinal(facts)
        ? ['Final standings posted', ...(own ? finalScore(own, facts.roundsTotal) : [])]
        : [...(withName ? [facts.name] : []), 'Results are still coming in']
  }
}

/** A player's end of the event: "You scored 3½ of 5 in Open", or where they played when the score is not known. */
function finalScore(p: EventModePlayer, roundsTotal: number): string[] {
  if (p.waitlistPosition !== undefined) return []
  return p.score ? [`You scored ${p.score}${roundsTotal > 0 ? ` of ${roundsTotal}` : ''} in ${p.section}`] : [`You played in the ${p.section} section`]
}

/** The guardian line's parts: the phase's word, the event and what the children are doing. */
function guardianParts(facts: EventModeFacts): string[] {
  const kids = facts.players
  const names = joinNames(kids.map((k) => k.firstName))
  switch (facts.phase) {
    case 'week':
      return ['This week', facts.name, eventDays(facts.startDate, facts.endDate), ...childEntryParts(kids)]
    case 'dayBefore':
      return [dayBeforeWord(facts), facts.name, names, ...(enteredKids(facts).length > 0 ? [checkInBefore(facts)] : [])]
    case 'checkin':
      return ['Today', facts.name, ...childCheckIns(kids), ...kids.filter((k) => k.waitlistPosition !== undefined).map((k) => waitlistWords(k, false))]
    case 'eventDay':
      return ['Today', facts.name, names, roundAt(facts, false) ?? 'Rounds are under way']
    case 'roundPosted': {
      const r = facts.round ?? 0
      const paired = kids.filter((k) => k.board !== undefined)
      const says = paired.length >= 3
        ? [`${paired.length} of your players are paired`]
        : kids.map((k) => (k.board !== undefined
          ? `${k.firstName} plays ${k.color ? COLOR_WORDS[k.color] : 'a game'} on board ${k.board}`
          : `${k.firstName} is not paired yet`))
      return ['Live', `Round ${r} of ${facts.roundsTotal}`, ...says, ...(facts.nextRoundStart ? [`starts ${clockOf(facts.nextRoundStart)}`] : [])]
    }
    case 'roundInProgress': {
      const r = facts.round ?? 0
      return ['Live', `Round ${r} in progress`, ...kids.filter((k) => k.board !== undefined).map((k) => `${k.firstName}: board ${k.board}`)]
    }
    case 'between': {
      const r = facts.round ?? 0
      const word = (k: EventModePlayer) => (k.result === 'won' ? 'won' : k.result === 'lost' ? 'lost' : k.result === 'draw' ? 'drew (½)' : 'played')
      const next = roundAt(facts, true)
      return [`Round ${r}: ${kids.map((k) => `${k.firstName} ${word(k)}`).join(' · ')}`, ...(next ? [next] : [])]
    }
    case 'final':
      return ['Final standings posted', ...childScores(kids, facts.roundsTotal)]
    case 'after':
      return isFinal(facts)
        ? ['Final standings posted', ...childScores(kids, facts.roundsTotal)]
        : [facts.name, 'Results are still coming in']
  }
}

function childScores(kids: readonly EventModePlayer[], roundsTotal: number): string[] {
  const scored = kids.filter((k) => k.waitlistPosition === undefined)
  if (scored.every((k) => k.score)) {
    return scored.map((k) => `${k.firstName}: ${k.score}${roundsTotal > 0 ? ` of ${roundsTotal}` : ''}`)
  }
  return scored.length > 0 ? [`${joinNames(scored.map((k) => k.firstName))} played`] : []
}

/** The results a director is waiting on: "14 of 30 results in" and the boards still missing. */
function resultCounts(facts: EventModeFacts): string[] {
  const td = facts.td
  if (!td || td.resultsIn === undefined || td.resultsTotal === undefined) return []
  const parts = [`${td.resultsIn} of ${td.resultsTotal} results in`]
  if (td.missingBoards && td.missingBoards.length > 0) parts.push(`missing boards ${td.missingBoards.join(', ')}`)
  return parts
}

/** The director's line (an admin reads the same, with the same button): counts and the next round. */
function directorParts(facts: EventModeFacts): string[] {
  const td = facts.td
  switch (facts.phase) {
    case 'week':
      return ['This week', facts.name, ...directorCounts(facts), ...(roundAt(facts, true) ? [roundAt(facts, true) as string] : [])]
    case 'dayBefore':
      return [dayBeforeWord(facts), facts.name, ...directorCounts(facts), ...(roundAt(facts, false) ? [roundAt(facts, false) as string] : [])]
    case 'checkin':
      return ['Check-in', `${td?.checkedIn ?? 0} of ${td?.registered ?? 0} checked in`, ...(roundAt(facts, false) ? [roundAt(facts, false) as string] : [])]
    case 'eventDay':
      return ['Today', facts.name, `${td?.checkedIn ?? 0} checked in`, ...(roundAt(facts, false) ? [roundAt(facts, false) as string] : [])]
    case 'roundPosted': {
      const r = facts.round ?? 0
      return ['Live', `Round ${r} posted ${clockOf(facts.updatedAt)}`, ...resultCounts(facts)]
    }
    case 'roundInProgress':
      return ['Live', `Round ${facts.round ?? 0}`, ...resultCounts(facts)]
    case 'between': {
      const r = facts.round ?? 0
      const next = roundAt(facts, true)
      return [`All Round ${r} results are in`, ...(next ? [`${next.replace(/^Round (\d+)/, 'Round $1 set for')}`] : [])]
    }
    case 'final':
      return ['Final standings posted', ...(facts.status !== 'completed' ? ['Send the rating report'] : [])]
    case 'after':
      return isFinal(facts)
        ? ['Final standings posted', ...(facts.status !== 'completed' ? ['Send the rating report'] : [])]
        : [facts.name, ...(facts.status !== 'completed' ? ['Send the rating report'] : ['Results are still coming in'])]
  }
}

/** The title and second line of the phone's docked bar, where the table draws one. */
function barFor(facts: EventModeFacts): { title: string; detail: string } | undefined {
  const own = facts.players[0]
  const kids = facts.players
  const at = roundAt(facts, false)
  const r = facts.round ?? 0
  const board = (p: EventModePlayer | undefined) => (p?.board !== undefined ? `Board ${p.board}${p.color ? ` · ${COLOR_WORDS[p.color]}` : ''}` : '')
  const viewer = facts.viewer
  switch (facts.phase) {
    case 'week':
    case 'dayBefore':
      return undefined
    case 'checkin': {
      if (viewer === 'td' || viewer === 'admin') {
        return { title: `Check-in · ${facts.td?.checkedIn ?? 0} of ${facts.td?.registered ?? 0} checked in`, detail: '' }
      }
      const title = `Today · Check in before ${at ?? 'Round 1'}`
      if (viewer === 'guardian') {
        const waiting = kids.find((k) => k.waitlistPosition === undefined && !k.checkedInAt)
        return { title, detail: waiting ? `${waiting.firstName}: not checked in yet` : 'Everyone is checked in' }
      }
      return { title, detail: own?.checkedInAt ? `Checked in ${clockOf(own.checkedInAt)}` : 'Not checked in yet' }
    }
    case 'eventDay':
      return viewer === 'td' || viewer === 'admin'
        ? { title: `Today · ${at ?? 'Rounds are under way'}`, detail: '' }
        : { title: `Today · ${facts.name}`, detail: at ?? 'Rounds are under way' }
    case 'roundPosted':
      if (viewer === 'td' || viewer === 'admin') {
        return { title: `Round ${r} · ${facts.td?.resultsIn ?? 0} of ${facts.td?.resultsTotal ?? 0} results in`, detail: `Posted ${clockOf(facts.updatedAt)}` }
      }
      if (viewer === 'guardian') return { title: `Round ${r} · ${kids.map((k) => `${k.firstName}: board ${k.board ?? 'not paired'}`).join(' · ')}`, detail: facts.nextRoundStart ? `starts ${clockOf(facts.nextRoundStart)}` : '' }
      return { title: `Round ${r}${own?.board !== undefined ? ` · ${board(own)}` : ''}`, detail: `${own?.opponent ? `vs ${own.opponent} · ` : ''}${facts.nextRoundStart ? `starts ${clockOf(facts.nextRoundStart)}` : ''}`.trim() }
    case 'roundInProgress':
      if (viewer === 'td' || viewer === 'admin') return { title: `Round ${r} · ${facts.td?.resultsIn ?? 0} of ${facts.td?.resultsTotal ?? 0} results in`, detail: '' }
      return { title: `Round ${r} in progress`, detail: viewer === 'guardian' ? kids.filter((k) => k.board !== undefined).map((k) => `${k.firstName}: board ${k.board}`).join(' · ') : board(own) }
    case 'between':
      if (viewer === 'td' || viewer === 'admin') return { title: `All Round ${r} results in`, detail: at ? `Pair Round ${facts.nextRound ?? r + 1}` : '' }
      return { title: `Round ${r} done`, detail: at ?? '' }
    case 'final':
    case 'after': {
      if (!isFinal(facts)) return undefined
      if (viewer === 'td' || viewer === 'admin') return { title: 'Final standings posted', detail: facts.status !== 'completed' ? 'Send the rating report' : '' }
      return { title: 'Final', detail: viewer === 'guardian' ? childScores(kids, facts.roundsTotal).join(' · ') : own?.score ? `${own.score} of ${facts.roundsTotal}` : 'Final standings' }
    }
  }
}

/** The phone's banner, shown once when a state is new, where the table draws one. */
function bannerFor(facts: EventModeFacts): { title: string; body: string; action?: EventAction } | undefined {
  const own = facts.players[0]
  const kids = facts.players
  const viewer = facts.viewer
  const at = roundAt(facts, false)
  const r = facts.round ?? 0
  const staff = viewer === 'td' || viewer === 'admin'
  switch (facts.phase) {
    case 'checkin':
      if (staff) return undefined
      if (viewer === 'guardian') {
        const lines = kids.filter((k) => k.waitlistPosition === undefined).map((k) => (k.checkedInAt ? `${k.firstName} is checked in.` : `${k.firstName} is not checked in yet.`))
        return { title: 'Check-in is open', body: `${lines.join(' ')} ${at ? `${at.replace(/ at /, ' starts at ')}.` : ''}`.trim(), action: act('details', BANNER_LABELS.details) }
      }
      return { title: 'Check-in is open', body: `Check in at the TD table.${at ? ` ${at.replace(/ at /, ' starts at ')}.` : ''}`, action: act('details', BANNER_LABELS.details) }
    case 'roundPosted': {
      const title = `Round ${r} pairings are posted · ${clockOf(facts.updatedAt)}`
      if (staff) return { title: `Round ${r} pairings are posted · ${facts.td?.resultsTotal ?? 0} boards`, body: `${facts.td?.resultsIn ?? 0} of ${facts.td?.resultsTotal ?? 0} results in.`, action: act(viewer === 'td' ? 'enterResults' : 'console', viewer === 'td' ? BANNER_LABELS.enterResults : BANNER_LABELS.console) }
      if (viewer === 'guardian') {
        return { title, body: kids.map((k) => (k.board !== undefined ? `${k.firstName} is on board ${k.board}${k.color ? ` with ${COLOR_WORDS[k.color]}` : ''}${k.opponent ? ` against ${k.opponent}` : ''}.` : `${k.firstName} is not paired yet.`)).join(' '), action: act('myPlayers', BANNER_LABELS.myPlayers) }
      }
      return {
        title,
        body: own?.board !== undefined
          ? `You're on board ${own.board}${own.color ? ` with ${COLOR_WORDS[own.color]}` : ''}${own.opponent ? ` against ${own.opponent}` : ''}.${facts.nextRoundStart ? ` Round ${r} starts at ${clockOf(facts.nextRoundStart)}.` : ''}`
          : `Your pairing for Round ${r} is not posted yet.`,
        action: act('myBoard', BANNER_LABELS.myBoard),
      }
    }
    case 'between':
      return staff
        ? { title: `All Round ${r} results are in`, body: `Pair Round ${facts.nextRound ?? r + 1} when you're ready.${facts.nextRoundStart ? ` It's set for ${formatDate(dayOf(facts.nextRoundStart))} at ${clockOf(facts.nextRoundStart)}.` : ''}`, action: act('console', BANNER_LABELS.console) }
        : undefined
    case 'final':
    case 'after': {
      if (!isFinal(facts)) return undefined
      if (staff) return viewer === 'td' ? { title: 'Final standings are posted', body: 'The standings are ready for the rating report.', action: act('console', BANNER_LABELS.console) } : undefined
      if (viewer === 'guardian') return { title: 'Final standings are posted', body: childScores(kids, facts.roundsTotal).map((s) => `${s}.`).join(' '), action: act('standings', BANNER_LABELS.standings) }
      return { title: 'Final standings are posted', body: own?.score ? `You scored ${own.score} of ${facts.roundsTotal} in the ${own.section} section.` : `The ${own?.section ?? ''} section's standings are posted.`.replace('The  section', 'The'), action: act('standings', BANNER_LABELS.standings) }
    }
    default:
      return undefined
  }
}

/** The buttons: one main button for each viewer and phase, and the links beside it. */
function actionsFor(facts: EventModeFacts): { primary: EventAction; secondary: EventAction[] } {
  const { viewer, phase } = facts
  const final = isFinal(facts)
  if (viewer === 'td' || viewer === 'admin') {
    if (phase === 'roundPosted' || phase === 'roundInProgress') return { primary: viewer === 'td' ? act('enterResults') : act('console'), secondary: [] }
    if (phase === 'between' && viewer === 'td') return { primary: act('pairRound', `Pair Round ${facts.nextRound ?? (facts.round ?? 0) + 1}`), secondary: [] }
    if ((phase === 'final' || phase === 'after') && viewer === 'td' && facts.status !== 'completed') return { primary: act('ratingReport'), secondary: [] }
    if (phase === 'checkin' && viewer === 'td') return { primary: act('console'), secondary: [] }
    return { primary: act('console'), secondary: [] }
  }
  switch (phase) {
    case 'week':
      return { primary: act('details'), secondary: viewer === 'player' ? [act('support')] : [] }
    case 'dayBefore':
      return { primary: act('directions'), secondary: [] }
    case 'checkin':
      return { primary: act('details'), secondary: [] }
    case 'eventDay':
      return { primary: act('details'), secondary: [act('pairings')] }
    case 'roundPosted':
    case 'roundInProgress':
      return viewer === 'guardian'
        ? { primary: act('myPlayers'), secondary: [act('pairings'), act('standings', 'Standings')] }
        : { primary: act('myBoard'), secondary: [act('pairings'), act('standings', 'Standings')] }
    case 'between':
      return { primary: act('standings', 'Standings'), secondary: [] }
    case 'final':
      return { primary: act('standings'), secondary: [] }
    case 'after':
      return { primary: final ? act('standings') : act('details'), secondary: [] }
  }
}

/** The line a director shown a missing round time is also told. */
function fixitsFor(facts: EventModeFacts): EventModeWords['fixits'] {
  return (facts.td?.fixits ?? []).map((f) => ({ text: f.text, action: act('fixRoundTimes') }))
}

/**
 * What players see: the player line of an entrant with nothing personal (no
 * section, no bye, no payment state), without the event's name. A director's
 * strip echoes it after "Players see:".
 */
export function playersSeeLine(facts: EventModeFacts): string {
  return playerParts(noPersonal({ ...facts, viewer: 'player' }), false).join(' · ')
}

/** Every word of event mode for one item: the strip, the bar, the banner, the buttons and the echo. */
export function eventModeWords(facts: EventModeFacts): EventModeWords {
  const staff = facts.viewer === 'td' || facts.viewer === 'admin'
  const parts = staff ? directorParts(facts) : facts.viewer === 'guardian' ? guardianParts(facts) : playerParts(facts, true)
  const { primary, secondary } = actionsFor(facts)
  return {
    tint: ROUND_PHASES.has(facts.phase) ? 'live' : 'light',
    parts,
    strip: parts.join(' · '),
    primary,
    secondary,
    bar: barFor(facts),
    banner: bannerFor(facts),
    playersSee: playersSeeLine(facts),
    fixits: staff ? fixitsFor(facts) : [],
  }
}
