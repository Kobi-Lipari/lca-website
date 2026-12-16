// functions/api/results.ts
//
// The results index (WS10): the finished LCA events of one year, newest first,
// each with its section winners; the page links each to the event's own results
// page (its standings), so no standings or crosstable is sent here. ?year= picks
// a year (the newest year with a finished event when none is given) and
// ?type=championship keeps the State Championship events only.
// Never a hidden draft, and never a member-created event (functions/utils/results/archive.ts).
import { parseYear } from '../../domain/news/categories'
import type { Env } from '../types'
import { finishedEvents, finishedYears } from '../utils/results/archive'
import { handleOptions, jsonResponse } from '../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

/** Most events one year's list carries. */
const MOST_EVENTS = 100

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const params = new URL(ctx.request.url).searchParams
  const years = await finishedYears(ctx.env.DB)
  const asked = parseYear(params.get('year'))
  const year = asked ?? years[0] ?? null
  const events = year === null
    ? []
    : await finishedEvents(ctx.env.DB, { limit: MOST_EVENTS, year, championshipOnly: params.get('type') === 'championship' })
  return jsonResponse({ events, years, year })
}
