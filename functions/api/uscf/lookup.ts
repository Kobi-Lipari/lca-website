// functions/api/uscf/lookup.ts
import { fetchUscfById, isValidUscfId } from '../../utils/uscf'
import { jsonResponse, errorResponse } from '../../utils/response'
import type { Env } from '../../types'
import { tooBusy } from '../../utils/busy'

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const url = new URL(ctx.request.url)
  const id = url.searchParams.get('id')?.trim()

  // US Chess ids are 8 digits. Checking the shape here means a typo comes
  // back as a clear 400 instead of an upstream round trip and a vague miss.
  if (!isValidUscfId(id)) {
    return errorResponse('A valid 8-digit US Chess ID is required', 400)
  }

  // High enough for a whole club registering from one hall's network.
  const busy = await tooBusy(ctx.env, ctx.request, 'uscf-lookup', 600)
  if (busy) return busy

  const { player, upstreamUnavailable } = await fetchUscfById(id as string)

  if (upstreamUnavailable) {
    return jsonResponse({ upstreamUnavailable: true, player: null }, 503)
  }

  return jsonResponse({ upstreamUnavailable: false, player })
}
