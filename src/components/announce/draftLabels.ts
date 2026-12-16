// src/components/announce/draftLabels.ts
//
// The words AnnouncementDraftEditor draws (WS16 part 3, change F), each a
// label or a short refusal; a page may give its own in the editor's
// `labels`. The link's refusal is the Newsletter page's own words.

/** The words the editor draws, each a label or a short refusal; the page may give its own. */
export interface DraftLabels {
  subject: string
  words: string
  tools: string
  heading: string
  bold: string
  italic: string
  link: string
  list: string
  linkAddress: string
  addLink: string
  removeLink: string
  cancel: string
  badLink: string
  loading: string
}

export const DRAFT_LABELS: DraftLabels = {
  subject: 'Subject',
  words: 'The announcement',
  tools: 'Text style',
  heading: 'Heading',
  bold: 'Bold',
  italic: 'Italic',
  link: 'Link',
  list: 'List',
  linkAddress: 'Link address',
  addLink: 'Add the link',
  removeLink: 'Remove the link',
  cancel: 'Cancel',
  badLink: 'The email cannot keep that address. Start it with https://, http:// or mailto: and leave out spaces and quote marks.',
  loading: 'Loading the editor',
}
