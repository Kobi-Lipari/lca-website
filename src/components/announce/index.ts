// src/components/announce/index.ts
//
// What the clubs stream's change G imports for asking LCA to announce an
// event (WS16 part 3, change F): the draft editor and the request's status
// line. The seven calls are in src/areas/admin/api.ts: getAnnounceRequest,
// askAnnounce, saveAnnounceRequest and withdrawAnnounceRequest for the
// event pages, and getOpenAnnounceRequests, getOpenAnnounceRequest and
// declineAnnounceRequest for LCA's senders. Nothing here imports from
// src/areas, so any area may import it.
export { AnnouncementDraftEditor, type AnnouncementDraftEditorProps } from './AnnouncementDraftEditor'
export { DRAFT_LABELS, type DraftLabels } from './draftLabels'
export { RequestStatusLine, type RequestStatusLineProps } from './RequestStatusLine'
