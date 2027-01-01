// functions/api/site-settings.ts
//
// GET /api/site-settings
//
// What the site's pages need to know of Admin's Site settings (siteSettings): each setting the browser draws, as it
// works now, with its build switch applied. For anyone, kept by browsers and the edge for SETTINGS_TTL_MS, the time
// the server itself keeps them. The pause of email and the roster names are left out: the server applies both and no
// page needs them. The server enforces every setting on its own paths; this answer only keeps the pages in step.
// Answers 404 while SITE_SETTINGS_ON is unset.
import type { Env } from '../types'
import type { PublicSiteSettingsResponse } from '../../domain/contracts/siteSettings'
import { switchOn } from '../../domain/settings/siteSettings'
import { visitorWords } from '../utils/pauses'
import { PAUSES_ON } from '../utils/admin/controlRoomSwitch'
import { errorResponse, handleOptions, jsonResponse } from '../utils/response'
import { readNextMeeting } from '../utils/nextMeeting'
import { readPageNotes } from '../utils/pageNotes'
import { SETTINGS_TTL_MS, buildSwitch, currentValue, readSiteSettings } from '../utils/siteSettings'
import { GOVERNANCE_TIDY_ON, SITE_SETTINGS_ON, SPONSORS_ON } from '../utils/siteSettingsSwitch'
import { publicSponsors } from '../../domain/settings/sponsors'
import { readSponsors } from '../utils/sponsors'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!SITE_SETTINGS_ON) return errorResponse('Not found', 404)
  const settings = await readSiteSettings(context.env.DB)
  const on = (name: 'repEvents' | 'memberImport' | 'feedStaleNote' | 'instagram' | 'tournamentResults') => switchOn(name, buildSwitch(name), settings.stored[name])
  const perEvent = (name: 'eventDayCard' | 'live') => {
    if (!buildSwitch(name)) return { value: 'off', events: [] }
    const { value, events } = currentValue(settings, name)
    return { value, events: value === 'chosen' ? events : [] }
  }
  const answer: PublicSiteSettingsResponse = {
    repEvents: on('repEvents'),
    memberImport: on('memberImport'),
    feedStaleNote: on('feedStaleNote'),
    instagram: on('instagram'),
    tournamentResults: on('tournamentResults'),
    eventDayCard: perEvent('eventDayCard'),
    live: perEvent('live'),
  }
  // Only while the authenticator switch is on, so the pages can tell the people it asks how to set the code up.
  if (switchOn('seatSecondStep', true, settings.stored.seatSecondStep)) answer.seatSecondStep = true
  if (switchOn('joinAndEnter', true, settings.stored.joinAndEnter)) answer.joinAndEnter = true
  if (GOVERNANCE_TIDY_ON) {
    try {
      answer.nextMeeting = (await readNextMeeting(context.env.DB))?.value ?? null
    } catch (err) {
      console.error('site settings: the next annual meeting could not be read', err)
    }
  }
  // New sign-ups paused on Admin (sitePauses): the words for the sign-up pages, only while paused.
  if (PAUSES_ON && switchOn('signupsPaused', true, settings.stored.signupsPaused)) answer.signupsPaused = await visitorWords(context.env.DB, 'signupsPaused')
  if (SPONSORS_ON) {
    // Only while at least one sponsor is active today; with none the answer is exactly what it was.
    try {
      const saved = (await readSponsors(context.env.DB))?.value ?? null
      const sponsors = publicSponsors(saved)
      if (sponsors) answer.sponsors = sponsors
      // The sponsorship package's PDF, for the Become a sponsor page, whether or not a sponsor is showing.
      if (saved?.packageUrl) answer.sponsorPackage = saved.packageUrl
    } catch (err) {
      console.error('site settings: the sponsors could not be read', err)
    }
  }
  // The page notes, only once the owner has filled one; with none the answer is what it was before them.
  const { notes } = await readPageNotes(context.env.DB)
  if (Object.values(notes).some((text) => text !== '')) answer.pageNotes = notes
  return jsonResponse(answer, 200, { 'Cache-Control': `public, max-age=${SETTINGS_TTL_MS / 1000}` })
}
