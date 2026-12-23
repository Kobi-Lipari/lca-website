// functions/api/uscf/search.ts
import { searchUscfByName } from '../../utils/uscf'
import { jsonResponse, errorResponse } from '../../utils/response'
import type { Env } from '../../types'
import { tooBusy } from '../../utils/busy'

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const url = new URL(ctx.request.url)
  const lastName = url.searchParams.get('lastName')?.trim()
  const firstName = url.searchParams.get('firstName')?.trim()

  if (!lastName || lastName.length < 2) {
    return errorResponse('Last name required (min 2 characters)', 400)
  }

  // High enough for a whole club registering from one hall's network.
  const busy = await tooBusy(ctx.env, ctx.request, 'uscf-search', 600)
  if (busy) return busy

  const result = await searchUscfByName(lastName, firstName || undefined)

  return jsonResponse(result, result.upstreamUnavailable ? 503 : 200)
}
