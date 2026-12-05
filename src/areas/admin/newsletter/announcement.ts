// src/areas/admin/newsletter/announcement.ts
//
// The Newsletter page's small rules and words for a club tournament
// announcement (WS16 part 3, change E), kept apart from the parts that draw
// them: the kind's address, the event step's choice, the From row's sender
// and club, the Send question's words about the event, and the lasting
// cause's words. Pure, but for the site's own date words.

import { LIST_SENDERS, SENDER_NAME } from '@domain/mail/addresses'
import { TOURNAMENTS_LIST_ID } from '@domain/mail/lists'
import { ANNOUNCEMENT_SEND_WORDS, type AnnouncementCause } from '@domain/mail/sendLater'
import { eventDates } from '@domain/mail/tournamentLayout'
import type { ApiAnnouncementEvent, ApiNewsletterAnnouncement } from '@/lib/api'
import { FEATURES } from '@/lib/features'
import type { LetterKind } from './kindWords'

/** The kind's address: the page with no query for the newsletter, and ?kind=tournament for tournament announcements. */
export function kindPath(kind: LetterKind): string {
  // Under the one Email page (mailOnePage) the newsletter page has its own address there.
  if (FEATURES.mailOnePage) return kind === 'tournament' ? '/admin/mail/newsletter?kind=tournament' : '/admin/mail/newsletter'
  return kind === 'tournament' ? '/admin/newsletter?kind=tournament' : '/admin/newsletter'
}

/** What the event step holds: the event chosen, and for a partner listing the club chosen ('' for none yet). */
export interface EventChoice {
  event: ApiAnnouncementEvent | null
  clubId: string
}

export const NO_EVENT_CHOSEN: EventChoice = { event: null, clubId: '' }

/** Whether the choice names everything a Start needs: an event, and a club for a partner listing. */
export function eventChosen(choice: EventChoice): boolean {
  return choice.event !== null && (choice.event.kind !== 'listing' || choice.clubId !== '')
}

/** The line under the starters while a Start cannot be made yet, or '' once it can. */
export function chooseFirstWords(choice: EventChoice): string {
  if (choice.event === null) return 'Choose an event first.'
  return choice.event.kind === 'listing' && choice.clubId === '' ? 'Choose a club first.' : ''
}

/** An event's dates, city and club in one line: "Sat, Jan 9 to Sun, Jan 10, 2027 · Sample City · Example Chess Club". */
export function eventLine(event: Pick<ApiAnnouncementEvent, 'startDate' | 'endDate' | 'city' | 'clubName' | 'kind'>): string {
  const whose = event.clubName ?? (event.kind === 'listing' ? 'Partner listing' : "LCA's own event")
  return [eventDates(event.startDate, event.endDate), event.city, whose].filter((part): part is string => part !== null && part !== '').join(' · ')
}

/** A club tournament announcement's sender as the From box shows it (change E): its name alone, never an address. */
export const TOURNAMENT_FROM_WORDS = LIST_SENDERS[TOURNAMENTS_LIST_ID]?.name ?? SENDER_NAME

/** Where replies to an announcement go, in one plain line under the row: LCA's mailbox (decision 79, 4.2 a). */
export const REPLIES_WORDS = "Replies go to LCA's mailbox."

/** The club an announcement is for, in words beside its sender: read only, since a save never changes the club. */
export function forClubWords(clubName: string | null): string {
  return clubName === null ? "For LCA's own event" : `For ${clubName}`
}

/** What a tournament announcement's question names: its sender, its event and the event's dates, and its club (none for LCA's own). */
export interface AnnouncementAbout {
  sender: string
  event: string
  dates: string
  club: string | null
}

/** "It announces Sample Winter Open, Sat, Jan 9, 2027, for Example Chess Club." */
export function announcesWords(about: AnnouncementAbout): string {
  const what = [about.event, about.dates].filter((part) => part !== '').join(', ')
  const whose = about.club === null ? "one of LCA's own events" : `for ${about.club}`
  return what === '' ? `It is ${whose}.` : `It announces ${what}, ${whose}.`
}

/** The lasting cause's words, or null for a key this page does not know. */
export function faultWords(fault: string | null): string | null {
  if (fault === null || !Object.prototype.hasOwnProperty.call(ANNOUNCEMENT_SEND_WORDS, fault)) return null
  return ANNOUNCEMENT_SEND_WORDS[fault as AnnouncementCause]
}

/** Whether the announcement holds a refusal the server would give a send or a time now: changed details, or a lasting cause. */
export function heldNow(announcement: ApiNewsletterAnnouncement | null): boolean {
  return announcement !== null && (announcement.factsChanged || faultWords(announcement.eventFault) !== null)
}
