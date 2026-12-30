// domain/contracts/registry.ts
// Which contract each endpoint keeps, keyed the way Pages file routing names
// the handler file under functions/api: functions/api/tournaments.ts is
// 'tournaments', functions/api/tournaments/[id].ts is 'tournaments/[id]', and
// an index.ts takes its folder's name.
//
// A route lists only the methods its file exports (onRequestGet is GET, and
// so on). OPTIONS is never listed: handleOptions answers it with no body.
//
// test/unit/contract-coverage.test.ts holds this list against the handler
// files. An endpoint with no entry here must be named in
// test/unit/contracts-pending.ts; when you add a contract, take its line out
// of that list and lower the count pinned there.
import { adminSitePhotosRequestSchema, adminSitePhotosSchema, publicSitePhotosSchema, sitePhotoRemoveRequestSchema, sitePhotoRemoveResponseSchema, sitePhotoUploadResponseSchema } from './sitePhotos'
import type { ZodType } from 'zod'
import {
  announceRequestAskSchema,
  announceRequestCloseSchema,
  announceRequestClosedSchema,
  announceRequestEventSchema,
  announceRequestReadSchema,
  announceRequestSaveSchema,
} from './announceRequests'
import {
  adminSummaryResponseSchema,
  automationSeenRequestSchema,
  automationSeenResponseSchema,
  automationsResponseSchema,
  queueRecipientsRequestSchema,
  queueRecipientsResponseSchema,
  queueResponseSchema,
} from './adminHome'
import { controlRoomResponseSchema, controlRoomRunRequestSchema, controlRoomRunResponseSchema } from './controlRoom'
import { boardBioRequestSchema, boardBioSavedResponseSchema, boardPhotoRemovedResponseSchema, boardPhotoSavedResponseSchema } from './board'
import {
  campaignScheduleRequestSchema,
  campaignScheduleResponseSchema,
  campaignStoppedResponseSchema,
  campaignsResponseSchema,
  createCampaignRequestSchema,
  createCampaignResponseSchema,
} from './campaigns'
import { mailPeopleSearchResponseSchema } from './mailPeople'
import {
  mailArchiveListResponseSchema, mailArchiveMessageResponseSchema, mailArchiveRemoveRequestSchema, mailArchiveRemoveResponseSchema, mailArchiveRouteRemoveRequestSchema, mailArchiveRouteSaveRequestSchema, mailArchiveRoutesResponseSchema,
} from './mailArchive'
import {
  adminNewsPostResponseSchema,
  adminNewsResponseSchema,
  newsFeedResponseSchema,
  newsQuerySchema,
  promoteRequestSchema,
  resultsQuerySchema,
  resultsResponseSchema,
} from './news'
import { notDeliveredClearRequestSchema, notDeliveredClearResponseSchema, notDeliveredResponseSchema } from './notDelivered'
import {
  adminBannerRequestSchema,
  adminBannerResponseSchema,
  adminBannersResponseSchema,
  adminPostImageResponseSchema,
  adminPostRequestSchema,
  adminPostResponseSchema,
  adminPostsResponseSchema,
  adminRemovedResponseSchema,
} from './posts'
import {
  adminClubAnswerSchema,
  clubConfirmRequestSchema,
  clubConfirmResponseSchema,
  clubDetailResponseSchema,
  clubLinkConfirmRequestSchema,
  clubLinkConfirmResponseSchema,
  clubLinkResponseSchema,
  clubNewsActiveUntilRequestSchema,
  clubNewsActiveUntilResponseSchema,
  clubsAnswerSchema,
  clubPlacesRequestSchema,
  clubPlacesResponseSchema,
  monthlyCheckAnswerSchema,
  monthlyCheckRequestSchema,
  updateClubRequestSchema,
  updateClubResponseSchema,
  workspaceRegionResponseSchema,
  regionAddClubRequestSchema,
  regionAddClubResponseSchema,
} from './clubs'
import { homeResponseSchema } from './home'
import {
  confirmRequestSchema,
  confirmResponseSchema,
  gameReportResponseSchema,
  reportQueueResponseSchema,
  reportRequestSchema,
} from './resultReports'
import { liveNowResponseSchema, liveResponseSchema, publishRoundRequestSchema, roundPublicationResponseSchema } from './live'
import { adminSeriesResponseSchema, adminSeriesSaveRequestSchema, adminSeriesSaveResponseSchema, seriesStandingsResponseSchema } from './series'
import { clubContactRequestSchema, clubContactResponseSchema } from './clubContact'
import { clubReplyRequestSchema, clubReplyResponseSchema, clubReplySentResponseSchema } from './clubReply'
import { clubPageResponseSchema } from './clubPage'
import {
  clubPhotoRemoveRequestSchema, clubPhotosResponseSchema, clubPhotosUpdateRequestSchema, clubPhotoUploadQuerySchema,
} from './clubPhotos'
import {
  clubReportActionRequestSchema, clubReportActionResponseSchema, clubSuggestionRequestSchema, clubSuggestionResponseSchema,
} from './clubReports'
import {
  repDecisionRequestSchema, repDecisionResponseSchema, repRequestAskedSchema, repRequestResponseSchema, repRequestSchema,
} from './clubRepRequests'
import {
  clubRequestHandledRequestSchema, clubRequestHandledResponseSchema, clubRequestResponseSchema, clubRequestSchema,
} from './clubRequests'
import {
  adminTournamentResponseSchema,
  clearinghouseQuerySchema,
  clearinghouseResponseSchema,
  eventsQuerySchema,
  eventsResponseSchema,
  partnerEventResponseSchema,
  createTournamentRequestSchema,
  ratingReportResponseSchema,
  registrationSettingsRequestSchema,
  tournamentApprovalRequestSchema,
  tournamentApprovalResponseSchema,
  eventCancelAnswerSchema,
  eventCancelRequestSchema,
  eventCancelStateSchema,
  tournamentDetailResponseSchema,
  tournamentDirectorRequestSchema,
  tournamentDirectorsResponseSchema,
  tournamentManageResponseSchema,
  tournamentsListQuerySchema,
  tournamentsListResponseSchema,
  updateTournamentRequestSchema,
} from './events'
import {
  emailChoicesRequestSchema,
  emailChoicesResponseSchema,
  entrantSendLastResponseSchema,
  groupEmailStopResponseSchema,
  newsletterRequestSchema,
  newsletterResponseSchema,
  newsletterStopResponseSchema,
  newsletterSummaryResponseSchema,
  newsletterTestRequestSchema,
  newsletterTestResponseSchema,
  sesEventsResponseSchema,
  unsubscribeLinkResponseSchema,
  unsubscribeResponseSchema,
} from './mail'
import {
  adminMembersQuerySchema,
  adminMembersResponseSchema,
  changeMemberEmailRequestSchema, changeMemberEmailResponseSchema, memberImportRequestSchema,
  memberImportResponseSchema,
  nameChecksResponseSchema,
  namesSplitRequestSchema,
  namesSplitResponseSchema,
} from './members'
import { adminMeetingRequestSchema, adminMeetingResponseSchema, publicMeetingResponseSchema } from './meeting'
import { childPageResponseSchema, mediaManagerResponseSchema, payoutRequestRequestSchema, payoutRequestResponseSchema, tournamentCreationResponseSchema } from './me'
import {
  newsletterIssueResponseSchema,
  newsletterIssueSavedResponseSchema,
  newsletterIssueSaveRequestSchema,
  newsletterIssueRemoveRequestSchema,
  newsletterIssueRemovedResponseSchema,
  newsletterIssuesResponseSchema,
  newsletterIssueStartRequestSchema,
  newsletterEventsResponseSchema,
  newsletterPictureResponseSchema,
  newsletterScheduleRequestSchema,
  newsletterScheduleResponseSchema,
  newsletterSendRequestSchema,
  newsletterTemplateRemovedResponseSchema,
  newsletterTemplateRemoveRequestSchema,
  newsletterTemplateRenameRequestSchema,
  newsletterTemplateSavedResponseSchema,
  newsletterTemplateSaveRequestSchema,
  newsletterTemplatesResponseSchema,
  newsletterTestLetterRequestSchema,
  newsletterTestLetterResponseSchema,
  newsletterUnscheduleRequestSchema,
} from './newsletter'
import {
  batchRegistrationRequestSchema,
  batchRegistrationResponseSchema,
  createRegistrationRequestSchema,
  createRegistrationResponseSchema,
  updateRegistrationRequestSchema,
  updateRegistrationResponseSchema,
  waitlistOfferRequestSchema,
  waitlistOfferResponseSchema,
  walkInRequestSchema,
  walkInResponseSchema,
  householdCheckoutRequestSchema,
  householdCheckoutInfoResponseSchema,
  householdCheckoutResponseSchema,
  householdOrderCancelResponseSchema,
  householdReviewActionResponseSchema,
  householdReviewListResponseSchema,
  householdOrderResponseSchema,
  paymentsAttentionResponseSchema,
  paymentsCheckResponseSchema,
  tournamentPaymentCheckResponseSchema,
} from './registration'
import {
  eventMergePairRequestSchema, eventMergeSplitResponseSchema, eventMergesResponseSchema, inviteMemberRequestSchema,
  inviteMemberResponseSchema, resendSignInRequestSchema, resendSignInResponseSchema, manualEventRequestSchema, manualEventResponseSchema, manualEventsResponseSchema, okResponseSchema,
} from './selfServe'
import { adminSponsorsRequestSchema, adminSponsorsSchema, sponsorLogoRemoveRequestSchema, sponsorLogoRemoveResponseSchema, sponsorLogoUploadResponseSchema } from './sponsors'
import { adminNextMeetingRequestSchema, adminScheduleCancelRequestSchema, adminSiteSettingRequestSchema, adminSiteSettingsResponseSchema, publicSiteSettingsResponseSchema } from './siteSettings'
import { adminPageNoteRequestSchema } from './siteSettings'
import { feedStaleReportRequestSchema, feedStaleReportResponseSchema } from './feedStale'
import { membershipStatusRequestSchema, membershipStatusResponseSchema } from './membershipStatus'
import { donationCheckoutRequestSchema, donationCheckoutResponseSchema } from './donations'
import { instagramPostsQuerySchema, instagramPostsResponseSchema } from './instagram'
import { eventModeResponseSchema } from './eventMode'
import { checkInCardRequestSchema, checkInCardResponseSchema, memberCardResponseSchema } from './memberCard'
import { memberPaymentReceiptResponseSchema, memberPaymentsResponseSchema } from './memberPayments'
import { moneyResponseSchema } from './money'
import { searchQuerySchema, searchResponseSchema } from './search'
import {
  eventScannedGamesResponseSchema,
  myGamesResponseSchema,
  myTournamentGamesResponseSchema,
  scanJobCreatedResponseSchema,
  scanJobFormSchema,
  scanJobStateResponseSchema,
  scannedGamePatchRequestSchema,
  scannedGamePatchResponseSchema,
  scannedGameRemovedResponseSchema,
  scannedGameResponseSchema,
  scannedGameUnlinkedResponseSchema,
  sharedGameResponseSchema,
} from './scanner'
import {
  followRequestSchema,
  followsResponseSchema,
  roundAlertsLinkResponseSchema,
  roundAlertsRequestSchema,
  roundAlertsResponseSchema,
  roundAlertsUnsubscribedResponseSchema,
} from './liveAlerts'

export const CONTRACT_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const
export type ContractMethod = (typeof CONTRACT_METHODS)[number]

export interface MethodContract {
  /** The JSON body the handler accepts. Loose: unknown keys pass through. */
  request?: ZodType
  /** The query string, as an object of strings. */
  query?: ZodType
  /** The JSON body of a successful answer. Strict, and checked by contract tests only. */
  response: ZodType
}

export type RouteContracts = Partial<Record<ContractMethod, MethodContract>>

export const contracts = {
  tournaments: {
    GET: { query: tournamentsListQuerySchema, response: tournamentsListResponseSchema },
  },
  // A short bio on the Board page, set by an LCA admin for a seat holder or an unlinked seat; POST and DELETE wait in test/unit/contracts-pending.ts.
  'admin/officer-photo': {
    PUT: { request: boardBioRequestSchema, response: boardBioSavedResponseSchema },
  },
  // News posts and site banners: the eleven methods of the five files the Media manager seat writes with while the
  // mail tools' switch is set (decision 107).
  'admin/announcement': {
    GET: { response: adminBannersResponseSchema },
    POST: { request: adminBannerRequestSchema, response: adminBannerResponseSchema },
  },
  'admin/announcement/[id]': {
    PATCH: { request: adminBannerRequestSchema, response: adminBannerResponseSchema },
    DELETE: { response: adminRemovedResponseSchema },
  },
  // The News rebuild (WS10): Content › News and a mirrored Facebook post's three actions, LCA admins only.
  'admin/news': {
    GET: { response: adminNewsResponseSchema },
  },
  'admin/news/[id]/promote': {
    POST: { request: promoteRequestSchema, response: adminNewsPostResponseSchema },
  },
  'admin/news/[id]/hide': {
    POST: { response: adminNewsPostResponseSchema },
  },
  'admin/news/[id]/unhide': {
    POST: { response: adminNewsPostResponseSchema },
  },
  news: {
    GET: { query: newsQuerySchema, response: newsFeedResponseSchema },
  },
  results: {
    GET: { query: resultsQuerySchema, response: resultsResponseSchema },
  },
  'admin/posts': {
    GET: { response: adminPostsResponseSchema },
    POST: { request: adminPostRequestSchema, response: adminPostResponseSchema },
  },
  'admin/posts/[id]': {
    GET: { response: adminPostResponseSchema },
    PATCH: { request: adminPostRequestSchema, response: adminPostResponseSchema },
    DELETE: { response: adminRemovedResponseSchema },
  },
  'admin/posts/[id]/image': {
    POST: { response: adminPostImageResponseSchema },
    DELETE: { response: adminRemovedResponseSchema },
  },
  'admin/campaigns/[id]/stop': {
    POST: { response: groupEmailStopResponseSchema },
  },
  'admin/club-reports/[reportId]': {
    POST: { request: clubRequestHandledRequestSchema, response: clubRequestHandledResponseSchema },
  },
  'admin/clubs/[id]': {
    GET: { response: adminClubAnswerSchema },
    PATCH: { request: updateClubRequestSchema, response: updateClubResponseSchema },
  },
  'admin/clubs/[id]/confirm': {
    POST: { request: clubConfirmRequestSchema, response: clubConfirmResponseSchema },
  },
  'admin/clubs/[id]/photos': {
    GET: { response: clubPhotosResponseSchema },
    // The body is the JPEG itself, so the caption comes in the query.
    POST: { query: clubPhotoUploadQuerySchema, response: clubPhotosResponseSchema },
    PATCH: { request: clubPhotosUpdateRequestSchema, response: clubPhotosResponseSchema },
    DELETE: { request: clubPhotoRemoveRequestSchema, response: clubPhotosResponseSchema },
  },
  'admin/clubs/[id]/places': {
    PUT: { request: clubPlacesRequestSchema, response: clubPlacesResponseSchema },
  },
  // A club post's last day to show on the public lists (migration 0110); its DELETE waits in contracts-pending.ts.
  'admin/clubs/[id]/news/[newsId]': {
    PATCH: { request: clubNewsActiveUntilRequestSchema, response: clubNewsActiveUntilResponseSchema },
  },
  'admin/clubs/[id]/reports/[reportId]': {
    POST: { request: clubReportActionRequestSchema, response: clubReportActionResponseSchema },
  },
  'admin/clubs/[id]/rep-requests/[requestId]': {
    POST: { request: repDecisionRequestSchema, response: repDecisionResponseSchema },
  },
  'admin/clubs/monthly-check': {
    POST: { request: monthlyCheckRequestSchema, response: monthlyCheckAnswerSchema },
  },
  'admin/mail/announce-requests': {
    GET: { response: announceRequestReadSchema },
    POST: { request: announceRequestAskSchema, response: announceRequestEventSchema },
    PUT: { request: announceRequestSaveSchema, response: announceRequestEventSchema },
    DELETE: { request: announceRequestCloseSchema, response: announceRequestClosedSchema },
  },
  // The letter pickers' member search, by name, answering ids and names alone.
  'admin/mail/people-search': {
    GET: { response: mailPeopleSearchResponseSchema },
  },
  // The admin home (WS08, adminHome): the merged queue, the automations' health and the counts for WS13's Admin row.
  // The control room's read (controlRoom): the health of the site's parts and the wellness numbers.
  'admin/control-room': {
    GET: { response: controlRoomResponseSchema },
    POST: { request: controlRoomRunRequestSchema, response: controlRoomRunResponseSchema },
  },
  'admin/meeting': {
    GET: { response: adminMeetingResponseSchema },
    PATCH: { request: adminMeetingRequestSchema, response: adminMeetingResponseSchema },
  },
  'admin/queue': {
    GET: { response: queueResponseSchema },
  },
  // Who else gets the morning Needs attention email: read and set by an LCA admin alone.
  'admin/queue/recipients': {
    GET: { response: queueRecipientsResponseSchema },
    PUT: { request: queueRecipientsRequestSchema, response: queueRecipientsResponseSchema },
  },
  // Self-serve admin: external tournaments added by hand, the merged groups of external events, inviting a member.
  'admin/manual-events': {
    GET: { response: manualEventsResponseSchema },
    POST: { request: manualEventRequestSchema, response: manualEventResponseSchema },
  },
  'admin/manual-events/[id]': {
    PUT: { request: manualEventRequestSchema, response: manualEventResponseSchema },
    DELETE: { response: okResponseSchema },
  },
  'admin/manual-events/[id]/approve': {
    POST: { response: okResponseSchema },
  },
  'admin/members/invite/resend': {
    POST: { request: resendSignInRequestSchema, response: resendSignInResponseSchema },
  },
  'admin/event-merges': {
    GET: { response: eventMergesResponseSchema },
    POST: { request: eventMergePairRequestSchema, response: eventMergeSplitResponseSchema },
    DELETE: { response: okResponseSchema },
  },
  'admin/members/invite': {
    POST: { request: inviteMemberRequestSchema, response: inviteMemberResponseSchema },
  },
  'admin/automations': {
    GET: { response: automationsResponseSchema },
  },
  'admin/automations/[id]/seen': {
    POST: { request: automationSeenRequestSchema, response: automationSeenResponseSchema },
  },
  'admin/summary': {
    GET: { response: adminSummaryResponseSchema },
  },
  // The mail archive (mailArchive switch): the list, one message, and an LCA admin's remove of one. The downloads answer with the file, so they have no contract.
  'admin/mail-archive': {
    GET: { response: mailArchiveListResponseSchema },
  },
  'admin/mail-archive/[id]': {
    GET: { response: mailArchiveMessageResponseSchema },
    DELETE: { request: mailArchiveRemoveRequestSchema, response: mailArchiveRemoveResponseSchema },
  },
  // The forwarding addresses (rows of mail_archive_routes): an LCA admin or the President saves or removes one.
  'admin/mail-archive/routes': {
    PUT: { request: mailArchiveRouteSaveRequestSchema, response: mailArchiveRoutesResponseSchema },
    DELETE: { request: mailArchiveRouteRemoveRequestSchema, response: mailArchiveRoutesResponseSchema },
  },
  // The Not delivered list (decision 107), behind the mail tools' switch.
  'admin/mail/not-delivered': {
    GET: { response: notDeliveredResponseSchema },
  },
  'admin/mail/not-delivered/clear': {
    POST: { request: notDeliveredClearRequestSchema, response: notDeliveredClearResponseSchema },
  },
  'admin/mail/newsletter': {
    GET: { response: newsletterSummaryResponseSchema },
    POST: { request: newsletterRequestSchema, response: newsletterResponseSchema },
  },
  'admin/mail/newsletter/issue': {
    GET: { response: newsletterIssueResponseSchema },
    PUT: { request: newsletterIssueSaveRequestSchema, response: newsletterIssueSavedResponseSchema },
  },
  'admin/mail/newsletter/issue/start': {
    GET: { response: newsletterEventsResponseSchema },
    POST: { request: newsletterIssueStartRequestSchema, response: newsletterIssueResponseSchema },
  },
  'admin/mail/newsletter/issue/send': {
    POST: { request: newsletterSendRequestSchema, response: newsletterResponseSchema },
  },
  // Group email's letter to chosen people, sent now or later (migration 0090), and a waiting letter's time changed or
  // the letter stopped. GET admin/campaigns/[id] and POST admin/campaigns/test still wait in contracts-pending.ts.
  'admin/campaigns': {
    GET: { response: campaignsResponseSchema },
    POST: { request: createCampaignRequestSchema, response: createCampaignResponseSchema },
  },
  'admin/campaigns/[id]/schedule': {
    PUT: { request: campaignScheduleRequestSchema, response: campaignScheduleResponseSchema },
    DELETE: { response: campaignStoppedResponseSchema },
  },
  'admin/mail/newsletter/issue/schedule': {
    POST: { request: newsletterScheduleRequestSchema, response: newsletterScheduleResponseSchema },
    DELETE: { request: newsletterUnscheduleRequestSchema, response: newsletterScheduleResponseSchema },
  },
  'admin/mail/newsletter/issues': {
    GET: { response: newsletterIssuesResponseSchema },
    DELETE: { request: newsletterIssueRemoveRequestSchema, response: newsletterIssueRemovedResponseSchema },
  },
  'admin/mail/newsletter/stop': {
    POST: { response: newsletterStopResponseSchema },
  },
  'admin/mail/newsletter/picture': {
    // The body is the picture itself, a JPEG, so there is no request schema; the answer is its address and size.
    POST: { response: newsletterPictureResponseSchema },
  },
  'admin/mail/newsletter/templates': {
    GET: { response: newsletterTemplatesResponseSchema },
    POST: { request: newsletterTemplateSaveRequestSchema, response: newsletterTemplateSavedResponseSchema },
    PUT: { request: newsletterTemplateRenameRequestSchema, response: newsletterTemplateSavedResponseSchema },
    DELETE: { request: newsletterTemplateRemoveRequestSchema, response: newsletterTemplateRemovedResponseSchema },
  },
  'admin/mail/newsletter/test': {
    // Today's form, and the newsletter's own page's test of the stored letter, taken only while MAIL_PAGE_ON is set.
    POST: {
      request: newsletterTestRequestSchema.or(newsletterTestLetterRequestSchema),
      response: newsletterTestResponseSchema.or(newsletterTestLetterResponseSchema),
    },
  },
  'admin/members': {
    GET: { query: adminMembersQuerySchema, response: adminMembersResponseSchema },
  },
  'admin/members/[id]': {
    PATCH: { request: changeMemberEmailRequestSchema, response: changeMemberEmailResponseSchema },
  },
  'admin/members/import': {
    POST: { request: memberImportRequestSchema, response: memberImportResponseSchema },
  },
  'admin/members/names': {
    GET: { response: nameChecksResponseSchema },
    POST: { request: namesSplitRequestSchema, response: namesSplitResponseSchema },
  },
  'admin/tournaments': {
    POST: { request: createTournamentRequestSchema, response: adminTournamentResponseSchema },
  },
  'admin/tournaments/[id]': {
    PATCH: { request: updateTournamentRequestSchema, response: adminTournamentResponseSchema },
  },
  // The event's last send to its entrants; the send itself, POST, is still in test/unit/contracts-pending.ts.
  'admin/tournaments/[id]/announce': {
    GET: { response: entrantSendLastResponseSchema },
  },
  'admin/tournaments/[id]/approval': {
    POST: { request: tournamentApprovalRequestSchema, response: tournamentApprovalResponseSchema },
  },
  'admin/tournaments/[id]/cancel': {
    GET: { response: eventCancelStateSchema },
    POST: { request: eventCancelRequestSchema, response: eventCancelAnswerSchema },
    DELETE: { response: eventCancelStateSchema },
  },
  'admin/tournaments/[id]/directors': {
    GET: { response: tournamentDirectorsResponseSchema },
    POST: { request: tournamentDirectorRequestSchema, response: tournamentDirectorsResponseSchema },
    DELETE: { request: tournamentDirectorRequestSchema, response: tournamentDirectorsResponseSchema },
  },
  'admin/tournaments/[id]/manage': {
    GET: { response: tournamentManageResponseSchema },
  },
  'admin/tournaments/[id]/rating-report': {
    GET: { response: ratingReportResponseSchema },
  },
  // A scanned member card checks its member in, once (memberCardQr); answers a name and a membership status only.
  'admin/tournaments/[id]/checkin-card': {
    POST: { request: checkInCardRequestSchema, response: checkInCardResponseSchema },
  },
  'admin/tournaments/[id]/registration': {
    PATCH: { request: registrationSettingsRequestSchema, response: adminTournamentResponseSchema },
  },
  'admin/tournaments/[id]/waitlist': {
    POST: { request: waitlistOfferRequestSchema, response: waitlistOfferResponseSchema },
  },
  'admin/tournaments/[id]/walk-ins': {
    POST: { request: walkInRequestSchema, response: walkInResponseSchema },
  },
  // GET waits in test/unit/contracts-pending.ts; the two methods of decision 19, and PUT for the holder's own bio, came with their contracts.
  'board/my-seats': {
    POST: { response: boardPhotoSavedResponseSchema },
    PUT: { request: boardBioRequestSchema, response: boardBioSavedResponseSchema },
    DELETE: { response: boardPhotoRemovedResponseSchema },
  },
  clearinghouse: {
    GET: { query: clearinghouseQuerySchema, response: clearinghouseResponseSchema },
  },
  events: {
    GET: { query: eventsQuerySchema, response: eventsResponseSchema },
  },
  'events/partner/[slug]': {
    GET: { response: partnerEventResponseSchema },
  },
  clubs: {
    GET: { response: clubsAnswerSchema },
  },
  home: {
    GET: { response: homeResponseSchema },
  },
  // The live pages' data (WS07, newLive): one event's published pairings and confirmed standings, and the events being played now.
  'live/now': {
    GET: { response: liveNowResponseSchema },
  },
  'tournaments/[id]/live': {
    GET: { response: liveResponseSchema },
  },
  // A director's publish of one round (WS07, WS08), behind publishRounds.
  'admin/tournaments/[id]/rounds/[round]/publish': {
    GET: { response: roundPublicationResponseSchema },
    POST: { request: publishRoundRequestSchema, response: roundPublicationResponseSchema },
    DELETE: { request: publishRoundRequestSchema, response: roundPublicationResponseSchema },
  },
  // Grand Prix series list for admins (Phase 5, gpSeries).
  'admin/series': {
    GET: { response: adminSeriesResponseSchema },
    PUT: { request: adminSeriesSaveRequestSchema, response: adminSeriesSaveResponseSchema },
  },
  // Admin's Site settings page (siteSettings): the eight settings, the change log, and what the pages need.
  'admin/site-settings': {
    GET: { response: adminSiteSettingsResponseSchema },
    PATCH: { request: adminSiteSettingRequestSchema, response: adminSiteSettingsResponseSchema },
    DELETE: { request: adminScheduleCancelRequestSchema, response: adminSiteSettingsResponseSchema },
    // One page note for the Contact and Membership pages saved, or an empty text to clear it; the answer is the page again.
    PUT: { request: adminPageNoteRequestSchema, response: adminSiteSettingsResponseSchema },
  },
  // The "Next annual meeting" setting (governanceTidy): one value saved, or null to clear it; the answer is the page again.
  'admin/site-settings/next-meeting': {
    PUT: { request: adminNextMeetingRequestSchema, response: adminSiteSettingsResponseSchema },
  },
  // The Sponsors group (sponsors): the setting read, or saved whole (null clears it); the answer is the group again.
  'admin/site-settings/sponsors': {
    GET: { response: adminSponsorsSchema },
    PUT: { request: adminSponsorsRequestSchema, response: adminSponsorsSchema },
  },
  // The Sponsors logo upload: the picture's bytes in, the site's own address out; and a removal.
  'admin/site-settings/sponsors/logo': {
    POST: { response: sponsorLogoUploadResponseSchema },
    DELETE: { request: sponsorLogoRemoveRequestSchema, response: sponsorLogoRemoveResponseSchema },
  },
  'site-settings': {
    GET: { response: publicSiteSettingsResponseSchema },
  },
  // Site photos (sitePhotos): the admin page read and one place saved, the upload of one stored size (bytes in), the removal of an upload no place uses, and the public answer.
  'admin/site-photos': {
    GET: { response: adminSitePhotosSchema },
    PUT: { request: adminSitePhotosRequestSchema, response: adminSitePhotosSchema },
  },
  'admin/site-photos/files': {
    POST: { response: sitePhotoUploadResponseSchema },
    DELETE: { request: sitePhotoRemoveRequestSchema, response: sitePhotoRemoveResponseSchema },
  },
  'site-photos': {
    GET: { response: publicSitePhotosSchema },
  },
  // Grand Prix series standings (Phase 5, gpSeries).
  'series/[id]/standings': {
    GET: { response: seriesStandingsResponseSchema },
  },
  'clubs/[id]': {
    GET: { response: clubDetailResponseSchema },
  },
  'clubs/[id]/contact': {
    POST: { request: clubContactRequestSchema, response: clubContactResponseSchema },
  },
  'clubs/[id]/page': {
    GET: { response: clubPageResponseSchema },
  },
  'clubs/[id]/reports': {
    POST: { request: clubSuggestionRequestSchema, response: clubSuggestionResponseSchema },
  },
  'clubs/[id]/rep-requests': {
    GET: { response: repRequestAskedSchema },
    POST: { request: repRequestSchema, response: repRequestResponseSchema },
  },
  'clubs/confirm/[token]': {
    GET: { response: clubLinkResponseSchema },
    POST: { request: clubLinkConfirmRequestSchema, response: clubLinkConfirmResponseSchema },
  },
  'clubs/reply/[token]': {
    GET: { response: clubReplyResponseSchema },
    POST: { request: clubReplyRequestSchema, response: clubReplySentResponseSchema },
  },
  'clubs/reports': {
    POST: { request: clubRequestSchema, response: clubRequestResponseSchema },
  },
  'mail/preferences/[token]': {
    GET: { response: emailChoicesResponseSchema },
    PATCH: { request: emailChoicesRequestSchema, response: emailChoicesResponseSchema },
  },
  'mail/ses-events': {
    POST: { response: sesEventsResponseSchema },
  },
  'mail/unsubscribe/[token]': {
    GET: { response: unsubscribeLinkResponseSchema },
    POST: { response: unsubscribeResponseSchema },
  },
  'meeting': {
    GET: { response: publicMeetingResponseSchema },
  },
  'me/children/[id]': {
    GET: { response: childPageResponseSchema },
  },
  'me/follows': {
    GET: { response: followsResponseSchema },
    POST: { request: followRequestSchema, response: followsResponseSchema },
    DELETE: { request: followRequestSchema, response: followsResponseSchema },
  },
  // The signed-in member's own card and its signed token (memberCardQr).
  'me/card': {
    GET: { response: memberCardResponseSchema },
  },
  // What the signed-in member has paid, and their children's payments (memberPayments); one of them for its receipt.
  'me/payments': {
    GET: { response: memberPaymentsResponseSchema },
  },
  'me/payments/[id]': {
    GET: { response: memberPaymentReceiptResponseSchema },
  },
  // Where the person's events stand, for the event strip (WS02 step 13); 204 when there is none.
  'me/event-mode': {
    GET: { response: eventModeResponseSchema },
  },
  'me/media-manager': {
    GET: { response: mediaManagerResponseSchema },
  },
  'me/payout-request': {
    POST: { request: payoutRequestRequestSchema, response: payoutRequestResponseSchema },
  },
  'me/round-alerts': {
    GET: { response: roundAlertsResponseSchema },
    PUT: { request: roundAlertsRequestSchema, response: roundAlertsResponseSchema },
  },
  'me/tournament-creation': {
    GET: { response: tournamentCreationResponseSchema },
  },
  'round-alerts/unsubscribe/[token]': {
    GET: { response: roundAlertsLinkResponseSchema },
    POST: { response: roundAlertsUnsubscribedResponseSchema },
  },
  registrations: {
    POST: { request: createRegistrationRequestSchema, response: createRegistrationResponseSchema },
  },
  'registrations/batch': {
    POST: { request: batchRegistrationRequestSchema, response: batchRegistrationResponseSchema },
  },
  'admin/household-orders': {
    GET: { response: householdReviewListResponseSchema },
  },
  'admin/household-orders/[id]/settle': {
    POST: { response: householdReviewActionResponseSchema },
  },
  'admin/household-orders/[id]/release': {
    POST: { response: householdReviewActionResponseSchema },
  },
  // All payments and donations for the Money page; with ?format=csv the same records as a file.
  'admin/money': {
    GET: { response: moneyResponseSchema },
  },
  'admin/payments-attention': {
    GET: { response: paymentsAttentionResponseSchema },
  },
  'admin/payments-attention/check': {
    POST: { response: paymentsCheckResponseSchema },
  },
  'tournaments/[id]/payment-check': {
    POST: { response: tournamentPaymentCheckResponseSchema },
  },
  'registrations/household': {
    GET: { response: householdCheckoutInfoResponseSchema },
    POST: { request: householdCheckoutRequestSchema, response: householdCheckoutResponseSchema },
  },
  'registrations/household/[orderId]': {
    GET: { response: householdOrderResponseSchema },
    DELETE: { response: householdOrderCancelResponseSchema },
  },
  'registrations/[id]': {
    PATCH: { request: updateRegistrationRequestSchema, response: updateRegistrationResponseSchema },
  },
  'feed-stale-report': {
    POST: { request: feedStaleReportRequestSchema, response: feedStaleReportResponseSchema },
  },
  'membership/status-email': {
    POST: { request: membershipStatusRequestSchema, response: membershipStatusResponseSchema },
  },
  'donations/checkout': {
    POST: { request: donationCheckoutRequestSchema, response: donationCheckoutResponseSchema },
  },
  'instagram-posts': {
    GET: { query: instagramPostsQuerySchema, response: instagramPostsResponseSchema },
  },
  search: {
    GET: { query: searchQuerySchema, response: searchResponseSchema },
  },
  'tournaments/[id]': {
    GET: { response: tournamentDetailResponseSchema },
  },
  'tournaments/[id]/games/[gameId]/report': {
    GET: { response: gameReportResponseSchema },
    POST: { request: reportRequestSchema, response: gameReportResponseSchema },
  },
  'admin/tournaments/[id]/reports': {
    GET: { response: reportQueueResponseSchema },
  },
  'admin/tournaments/[id]/games/[gameId]/confirm': {
    POST: { request: confirmRequestSchema, response: confirmResponseSchema },
  },
  'workspace/region': {
    GET: { response: workspaceRegionResponseSchema },
    POST: { request: regionAddClubRequestSchema, response: regionAddClubResponseSchema },
  },
  // The scanner (WS15). POST scan/jobs takes a form, not JSON: its fields beside the photos are checked by
  // scanJobFormSchema. The photo address, games/[id]/photos/[page], answers with the image and is on the coverage
  // test's excluded list.
  'scan/jobs': {
    POST: { request: scanJobFormSchema, response: scanJobCreatedResponseSchema },
  },
  'scan/jobs/[id]': {
    GET: { response: scanJobStateResponseSchema },
  },
  'me/games': {
    GET: { response: myGamesResponseSchema },
  },
  'me/tournament-games': {
    GET: { response: myTournamentGamesResponseSchema },
  },
  'games/[id]': {
    GET: { response: scannedGameResponseSchema },
    PATCH: { request: scannedGamePatchRequestSchema, response: scannedGamePatchResponseSchema },
    DELETE: { response: scannedGameRemovedResponseSchema },
  },
  'games/shared/[slug]': {
    GET: { response: sharedGameResponseSchema },
  },
  'tournaments/[id]/scanned-games': {
    GET: { response: eventScannedGamesResponseSchema },
  },
  'admin/tournaments/[id]/scanned-games/[scannedGameId]/unlink': {
    POST: { response: scannedGameUnlinkedResponseSchema },
  },
} satisfies Record<string, RouteContracts>

export type ContractRoute = keyof typeof contracts
