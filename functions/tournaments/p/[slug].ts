// functions/tournaments/p/[slug].ts
//
// Serves the normal app shell for /tournaments/p/:slug, a partner listing's
// page (WS04), with its link preview and its Event structured data written
// into the <head>: the listing's name, its dates with weekdays, its city and
// organizer, and where it registers. A date nobody can pin down is said so
// in the preview and gets no structured data. A listing that is not in the
// clearinghouse keeps the generic preview, which is the shell as it is.
import type { Env } from '../../types'
import { isLcaOrganizer, LCA_EMAIL } from '../../../domain/events/lcaListing'
import { eventJsonLd } from '../../../domain/events/jsonLd'
import { dateIsConfirmed, partnerDates } from '../../../domain/events/partnerPage'
import { MANUAL_EVENTS_ON, readManualListing } from '../../utils/events/external'
import { pageAddress, withLinkPreview } from '../../utils/events/linkPreview'
import { settingOn } from '../../utils/siteSettings'

interface PartnerPreviewRow {
  name: string
  start_date: string
  end_date: string | null
  organizer: string | null
  city: string | null
  state: string | null
  venue: string | null
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const shell = await context.next()
  try {
    const slug = context.params.slug as string
    const p = await context.env.DB.prepare(
      `SELECT name, start_date, end_date, organizer, city, state, venue
         FROM clearinghouse
        WHERE (slug = ? OR id = ?) AND is_lca = 0`,
    ).bind(slug, slug).first<PartnerPreviewRow>()
    const found = p ?? (MANUAL_EVENTS_ON && (await settingOn(context.env.DB, 'repEvents')) ? ((await readManualListing(context.env.DB, slug)) as PartnerPreviewRow | null) : null)
    if (!found) return shell

    const where = [found.venue, [found.city, found.state].filter(Boolean).join(', ')].filter(Boolean).join(', ')
    const description = [partnerDates(found), where, found.organizer ? `Organized by ${found.organizer}` : null, isLcaOrganizer(found.organizer) ? `Run by LCA · questions: ${LCA_EMAIL}` : "Partner event · registers on the organizer's site"]
      .filter(Boolean)
      .join(' · ')
    const jsonLd = dateIsConfirmed(found)
      ? eventJsonLd({ name: found.name, start: found.start_date, end: found.end_date, venue: found.venue, city: found.city, state: found.state, organizer: found.organizer, url: pageAddress(context.env, context.request) })
      : null
    return withLinkPreview(shell, { title: found.name, description, type: 'article', jsonLd }, context.env, context.request)
  } catch (err) {
    console.error('partner link preview failed', err)
    return shell
  }
}
