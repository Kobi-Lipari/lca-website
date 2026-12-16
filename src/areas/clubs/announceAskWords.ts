// src/areas/clubs/announceAskWords.ts
//
// The words of "Ask LCA to announce this" on a tournament's manage page
// (WS16 part 3, change G) that change F does not give: the panel's heading,
// its buttons and what they say while a call runs and once it went
// through, the confirm before a withdrawal, the lines for an announcement
// LCA is writing or sending, what a refused press says about the words the
// person typed, and a failed read. The request's state, why
// one cannot be asked for, and every refusal are change F's words, from
// domain/mail/announceRequests.ts and the server's answers.

/** Every word the panel draws that change F does not give. */
export const askWords = {
  heading: 'Ask LCA to announce this',
  intro: "Write the email you would like LCA to send about this event. LCA's senders check it, may change it, and send it.",
  ask: 'Ask LCA to announce this',
  asking: 'Asking…',
  askingLine: 'Asking LCA to announce this…',
  asked: "Your request is with LCA. Nothing goes out until LCA's senders check it and send it.",
  askedIntro: 'You can change your words until LCA starts on them.',
  save: 'Save changes',
  saving: 'Saving…',
  savingLine: 'Saving your changes…',
  saved: 'Your changes were saved.',
  withdraw: 'Withdraw the request',
  withdrawing: 'Withdrawing…',
  withdrawingLine: 'Withdrawing the request…',
  withdrawn: 'The request was withdrawn.',
  savedFirst: 'Someone else saved this request first, so your words were not saved. They are still in the box: check them, then save again.',
  keptAfterAsk: (why: string) => `${why} Your words are still in the box.`,
  notSaved: 'Your words that were not saved',
  confirmWithdraw: (eventName: string) => `Withdraw the request that LCA announce ${eventName}? LCA's senders will no longer see it.`,
  beingWritten: "LCA's senders are writing the announcement now, starting from your words. They may change them before it goes out.",
  beingSent: 'LCA is sending the announcement now.',
  savedWords: 'Your words as you saved them',
  sendingWords: 'The announcement LCA is sending',
  sentWords: 'The announcement as it was sent',
  failed: (why: string) => `The request could not be loaded: ${why}`,
  tryAgain: 'Try again',
  loading: 'Loading…',
} as const

/**
 * The words of the asker's view of the one Email page (src/pages/AnnounceAskPage.tsx, only while mailOnePage is on,
 * choices 5, 6 and 8 of the plan for one letter page): the same request as the panel, written beside the email members
 * will get, with no test and no list, and one button that sends it to LCA to check.
 */
export const askPageWords = {
  title: (eventName: string) => `Ask LCA to announce ${eventName}`,
  titleNoName: 'Ask LCA to announce this event',
  back: 'Back to the event',
  intro: "Write the email you would like LCA to send about this event. What members will get is shown beside it, in the email's own look. LCA's senders check it, may change it, and send it; nothing goes out before that.",
  introNarrow: "Write the email you would like LCA to send about this event. See the email shows what members will get. LCA's senders check it, may change it, and send it; nothing goes out before that.",
  send: 'Send to LCA to check',
  sending: 'Sending…',
  askedLine: 'You sent this to LCA to check. You can change it or withdraw it until LCA starts on it.',
  change: 'Change it',
  saveChanges: 'Save the changes',
  keep: 'Keep it as it was',
  withdraw: 'Withdraw it',
  seeEmail: 'See the email',
  yourWords: 'Your email as LCA has it',
  willGet: 'What members will get',
  notFound: 'This event has no request you can see, or asking LCA is not open right now.',
  toEvent: 'Open the event',
  panelAsk: "Write the email you would like LCA to send about this event, beside the email members will get. LCA's senders check it, may change it, and send it.",
  panelAskLink: 'Write it for LCA to check',
  panelOpen: 'See your email to LCA as members will get it.',
  panelOpenLink: 'Open your email to LCA',
} as const
