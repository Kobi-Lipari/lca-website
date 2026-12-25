// functions/tournaments/[id].ts
//
// Serves the normal app shell for /tournaments/:id, with the tournament's
// own link preview written into the <head> so a shared link shows the event
// name, date, place and spots left. Hidden drafts keep the generic preview.
// Nested paths (/tournaments/:id/pairings) are not matched by this file.
import type { Env } from '../types'
import { eventJsonLd } from '../../domain/events/jsonLd'
import { formatPreviewDate, pageAddress, withLinkPreview } from '../utils/events/linkPreview'
import { splitLocation } from '../utils/events/discovery'
import { registrationStatusAt } from '../utils/events/registrationState'

interface TournamentPreviewRow {
  name: string
  date: string
  end_date: string | null
  location: string | null
  venue: string | null
  rounds: number | null
  time_control: string | null
  max_players: number | null
  registration_status: string | null
  registration_closes_at: string | null
  status: string | null
  club_name: string | null
  registered: number
  organizer: string | null
  min_fee: number | null
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const shell = await context.next()
  try {
    const id = context.params.id as string
    const t = await context.env.DB.prepare(
      `SELECT t.name, t.date, t.end_date, t.location, t.venue, t.rounds, t.time_control,
              t.max_players, t.registration_status, t.registration_closes_at, t.status, c.name AS club_name, t.organizer,
              (SELECT MIN(COALESCE(s.fee_regular, t.entry_fee)) FROM tournament_sections s WHERE s.tournament_id = t.id AND s.archived_at IS NULL) AS min_fee,
              (SELECT COUNT(*) FROM registrations r
                WHERE r.tournament_id = t.id AND r.withdrawn_at IS NULL AND r.waitlisted_at IS NULL) AS registered
         FROM tournaments t
         LEFT JOIN clubs c ON c.id = t.club_id
        WHERE t.id = ? AND t.is_visible = 1`,
    ).bind(id).first<TournamentPreviewRow>()
    if (!t) return shell

    const when = t.end_date && t.end_date !== t.date
      ? `${formatPreviewDate(t.date)} – ${formatPreviewDate(t.end_date)}`
      : formatPreviewDate(t.date)
    const where = [t.venue, t.location].filter(Boolean).join(', ')
    const format = [t.rounds ? `${t.rounds} rounds` : null, t.time_control].filter(Boolean).join(', ')

    // Closed from the closing time itself, as the entry endpoints are, not from the next morning's job.
    const registration = registrationStatusAt(t.registration_status ?? '', t.registration_closes_at, Date.now())
    let status: string | null = null
    if (t.status === 'completed') status = 'Results posted'
    else if (registration === 'open') {
      status = t.max_players
        ? `Registration open · ${Math.max(t.max_players - t.registered, 0)} of ${t.max_players} spots left`
        : 'Registration open'
    }

    const description = [when, where, format, status, t.club_name ? `Hosted by ${t.club_name}` : null]
      .filter(Boolean)
      .join(' · ')

    // Structured data for a listed event (the query above reads listed events only): its place, organizer and entry.
    const place = splitLocation(t.location ?? '')
    const address = pageAddress(context.env, context.request)
    const open = registration === 'open'
    const jsonLd = eventJsonLd({
      name: t.name, start: t.date, end: t.end_date, venue: t.venue, city: place.city, state: place.state,
      organizer: t.organizer ?? t.club_name ?? 'Louisiana Chess Association', url: address,
      offer: t.min_fee !== null && t.status !== 'completed'
        ? { price: t.min_fee, availability: !open ? 'announced' : t.max_players && t.registered >= t.max_players ? 'full' : 'open', url: address }
        : null,
    })
    return withLinkPreview(shell, { title: t.name, description, type: 'article', jsonLd }, context.env, context.request)
  } catch (err) {
    console.error('tournament link preview failed', err)
    return shell
  }
}
