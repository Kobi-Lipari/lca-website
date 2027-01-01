// src/areas/admin/adminGuide.ts
//
// The words of the admin guide (work list W26), in one place so they are easy to edit. DRAFT wording for the owner to
// read and change: each entry is written from what the screen does, and nothing here changes what a screen does.
//
// One entry per admin screen:
//   about  The first sentence: what the screen is for. Shown under the page's title on the page itself.
//   when   When to use it. Behind "More about this page" on the page, and in the guide.
//   check  What to check afterward. Behind "More about this page" on the page, and in the guide.
//
// Keep each part to a sentence or two. Plain words, American spelling, sentence case, no dashes inside sentences, and
// "US Chess" never "USCF". An entry's key is the section's address after /admin (the guide's own is `guide`).

import { FEATURES } from '@/lib/features'

export interface GuideEntry {
  /** The name of the screen, as the sidebar shows it. */
  title: string
  about: string
  when: string
  check: string
}

export type GuideId =
  | 'home' | 'needs-attention' | 'members' | 'tournaments' | 'external-events' | 'clubs' | 'news' | 'announcements'
  | 'champions' | 'sponsors' | 'board-seats' | 'support' | 'email' | 'newsletter' | 'meeting' | 'mail-archive' | 'site' | 'site-health'
  | 'site-photos' | 'site-settings' | 'activity' | 'minutes' | 'documents' | 'payments' | 'hand-over'

/** The order the guide lists them in: the way the sidebar groups them. */
export const GUIDE_ORDER: GuideId[] = [
  'home', 'needs-attention',
  'members',
  'tournaments', 'external-events', 'payments',
  'clubs',
  'news', 'announcements', 'champions', 'sponsors', 'meeting', 'minutes', 'documents',
  'board-seats', 'hand-over', 'support',
  'email', 'newsletter', 'mail-archive',
  'site-health', 'site', 'site-photos', 'site-settings',
  'activity',
]

export const ADMIN_GUIDE: Record<GuideId, GuideEntry> = {
  home: {
    title: 'Admin home',
    about: 'Admin home shows what needs you today and the jobs people do most.',
    when: 'Start here each time you sign in. The buttons open the common jobs, and the list below them shows the oldest things waiting.',
    check: 'If the Needs attention list is empty and no scheduled job is marked Check or Missed, nothing is waiting.',
  },
  'needs-attention': {
    title: 'Needs attention',
    about: 'Needs attention is one list of everything waiting on an LCA admin, the oldest first.',
    when: 'Use it to work through waiting items: support tickets, club reports, listing problems, failed emails and scheduled jobs that went wrong. Open sends you to the screen where the item is handled.',
    check: 'An item stays in the list until it is resolved where it lives, so open it, finish the job there, and come back to see it gone.',
  },
  members: {
    title: 'Members and export',
    about: 'Members is where you find a member, change their role, club or membership, and export the list.',
    when: 'Use it to fix a role after a board change, move a member to a club, look at what a member sees by logging in as them, or download a list.',
    check: 'After a change, search for the member again and read their row. Deleting a member cannot be undone, and the screen says when something blocks it.',
  },
  tournaments: {
    title: 'Tournaments',
    about: 'Tournaments lists the events the LCA runs and lets you create a new one.',
    when: 'Use it to start a new tournament, change an event, choose its organizing club or name its directors.',
    check: 'Open the public Tournaments page and look for the event.',
  },
  'external-events': {
    title: 'External tournaments',
    about: 'External tournaments lets you add an event that the US Chess feed does not carry.',
    when: 'Use it for a partner or club event that should appear on the site but is missing from the feed. The same page shows events that were merged into one card, with a button to split a wrong merge.',
    check: 'Look at the public Tournaments page to confirm the event shows once, with the right date and link.',
  },
  clubs: {
    title: 'Clubs',
    about: 'Clubs lists every club on the site and lets you add one or change its details.',
    when: 'Use it to add a new club, fix a name or region, or remove a club that has closed. Club representatives can edit their own club, but renaming, the region and deleting stay with admins.',
    check: 'Open the club on the public Clubs page and read its card. Deleting a club cannot be undone.',
  },
  news: {
    title: 'News posts',
    about: 'News posts is where you write, publish and pin the association\'s own announcements.',
    when: 'Use it for results, notices and anything members should read. A published post gets its own page that can be shared to Facebook.',
    check: 'Open the News page and the post itself. A post stops showing on the public lists after its Show until day, and the list says Expired when that has happened.',
  },
  announcements: {
    title: 'Site banners',
    about: 'Site banners are short notices shown across the top of every page.',
    when: 'Use one for something visitors must see now, such as a meeting or a weather closure. Choose a color, add an optional link, and set start and end times if the banner should come and go by itself.',
    check: 'Open the public site and look at the top of the page. A banner marked Off, Scheduled or Expired does not show.',
  },
  champions: {
    title: 'State champions',
    about: 'State champions is the honor roll shown on the public State champions page.',
    when: 'Use it after a state championship to add the new champion, or to add past years in bulk. Each row belongs to the state champions or to the scholastic section winners.',
    check: 'Open the State champions page and find the new name in the right list, with its photo if you added one.',
  },
  sponsors: {
    title: 'Sponsors',
    about: 'Sponsors controls the sponsors shown on the home page and the link to the sponsorship package.',
    when: 'Use it when a sponsor joins or leaves, when a level or logo changes, or when the package link is replaced.',
    check: 'Open the home page and read the sponsor panel. Check each logo shows and the package link opens.',
  },
  meeting: {
    title: 'Annual meeting',
    about: 'Annual meeting holds the details shown on the public Annual meeting page and the email that asks everyone to join.',
    when: 'Use it once the date is set: fill in the time, the join link, the meeting ID and passcode. A blank box keeps its part off the page. The email part builds an invitation or a reminder.',
    check: 'Open the public Annual meeting page and read it as a visitor would. Send yourself a test of the email before it is scheduled.',
  },
  'board-seats': {
    title: 'Board seats',
    about: 'Board seats shows who holds each board seat and for how long.',
    when: 'Use it after an election or a resignation to change who holds a seat. It is the only place a seat\'s holders change, and some tools open for the person who holds a seat.',
    check: 'Open the Board page and check the name and dates. Ask the new holder to sign in and confirm they can reach what their seat allows.',
  },
  'hand-over': {
    title: 'Hand over a role',
    about: 'Handing over a role moves a board seat and its site access from one person to the next.',
    when: 'On Board seats, assign or replace the holder. Then change the old holder\'s site role where the page offers it, and set the new holder\'s role on Members.',
    check: 'Open the Board page for the new name. Search Members for both people and read each role.',
  },
  minutes: {
    title: 'Minutes',
    about: 'Minutes holds the board meeting records and the treasurer\'s reports that the public reads.',
    when: 'Use it after a meeting to add the minutes, or when a report is ready. A document needs a title and its text.',
    check: 'Read the page as a visitor would and open the new document.',
  },
  documents: {
    title: 'Bylaws and documents',
    about: 'Bylaws and documents holds the bylaws, rules and policies that the public reads.',
    when: 'Use it when the board adopts or amends a document.',
    check: 'Open the page and read the new text, and try the download button if the bylaws have one.',
  },
  payments: {
    title: 'Card payments to check',
    about: 'Card payments to check lists card payments the site could not settle by itself.',
    when: 'Use it when Needs attention names a payment, or after an event is canceled.',
    check: 'Come back and see that the payment has left the list.',
  },
  support: {
    title: 'Support tickets',
    about: 'Support tickets are the messages members send for help, with your replies.',
    when: 'Use it to read new tickets and answer them. Open tickets also show up in Needs attention.',
    check: 'After you reply, the ticket moves to Answered. Read your reply once more to be sure it answers the whole question.',
  },
  email: {
    title: 'Email',
    about: 'Email is where you write messages to members and see what was sent.',
    when: 'Use Write for the newsletter or a letter to chosen people, Requests for clubs that ask you to announce an event, and Sent for every send and the addresses that no longer receive mail.',
    check: 'Send a test to yourself first. Afterward, open Sent and look for messages that did not send. A failed email also appears in Needs attention.',
  },
  newsletter: {
    title: 'Newsletter',
    about: 'Newsletter is where you write and send the LCA newsletter.',
    when: 'Use it for the regular newsletter. It goes to every account with an active membership, except those who turned the newsletter off.',
    check: 'Send a test to yourself, read it on a phone, and check the links before you schedule it.',
  },
  'mail-archive': {
    title: 'Mail archive',
    about: 'Mail archive keeps every message sent to an LCA address, so a new volunteer can read the history.',
    when: 'Use Messages to find an old message by address, sender, words or date. Use Forwarding addresses to set which people an LCA address is passed on to. Every look and every change is written to Admin activity.',
    check: 'After you change a forwarding address, send a test message to it from an outside account and open it here. It should say Passed on to everyone.',
  },
  'site-health': {
    title: 'Site health',
    about: 'Site health shows how the website is doing, what is paused, and how the association is doing in numbers.',
    when: 'Use it for a quick check that all is well, or when something seems wrong. The Summary lists only what needs a look, and each line opens the place with the whole story and how to fix it.',
    check: 'After a fix, come back and see that the line has gone from the Summary. A change to a pause shows in the audit log with your reason.',
  },
  site: {
    title: 'Scheduled jobs',
    about: 'Scheduled jobs shows the last run of each automatic job and how it went.',
    when: 'Use it when Needs attention names a job, or to check that the daily emails and the event sync ran. OK means it ran well, Check means it ran with some failures, Failed or Missed means it needs a look.',
    check: 'Press Mark seen on a Check or Failed job once you have looked at it, which takes it out of Needs attention. A Missed job clears itself when the job runs again.',
  },
  'site-photos': {
    title: 'Site photos',
    about: 'Site photos lets you choose the pictures the site shows in named places.',
    when: 'Use it to change a picture such as the one on the home page without asking for a code change.',
    check: 'Open the page that shows the picture, on a phone and a computer, and check that it is cropped well.',
  },
  'site-settings': {
    title: 'Site settings',
    about: 'Site settings turns parts of the site on and off while the site runs.',
    when: 'Use it to pause email sending or to turn a feature on or off. Each setting shows its state and who changed it last.',
    check: 'Read the change log at the bottom to confirm your change was recorded. Pausing email asks for a reason, and turning sending back on asks again.',
  },
  activity: {
    title: 'Audit log',
    about: 'The audit log shows who changed what: roles, memberships, events, payments and club pages.',
    when: 'Use it to answer "who changed this?" or to confirm that a change you made was recorded.',
    check: 'Look for your own change at the top of the list. The log is read only.',
  },
}


/** The address of each screen the guide describes. */
export const GUIDE_PATH: Record<GuideId, string> = {
  home: '/admin',
  'needs-attention': '/admin/needs-attention',
  members: '/admin/members',
  tournaments: '/admin/tournaments',
  'external-events': '/admin/external-events',
  clubs: '/admin/clubs',
  news: '/admin/news',
  announcements: '/admin/announcements',
  champions: '/admin/champions',
  sponsors: '/admin/sponsors',
  meeting: '/admin/meeting',
  'board-seats': '/admin/board-seats',
  'hand-over': '/admin/board-seats',
  minutes: FEATURES.recordsPage ? '/about/records#manage' : '/about/minutes',
  documents: FEATURES.recordsPage ? '/about/records#manage' : '/about/bylaws',
  payments: '/admin/payments',
  support: '/admin/support',
  email: '/admin/email',
  newsletter: '/admin/newsletter',
  'mail-archive': '/admin/mail-archive',
  'site-health': '/admin/site-health',
  site: '/admin/site',
  'site-photos': '/admin/site-photos',
  'site-settings': '/admin/site-settings',
  activity: '/admin/activity',
}

/** The guide's entry for a screen, if it has one. */
export function guideFor(id: string): GuideEntry | undefined {
  return Object.prototype.hasOwnProperty.call(ADMIN_GUIDE, id) ? ADMIN_GUIDE[id as GuideId] : undefined
}
