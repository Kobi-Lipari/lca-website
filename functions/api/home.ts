// functions/api/home.ts
//
// GET /api/home: what the homepage draws, chosen by the calendar (hero ladder,
// upcoming events, champions, news). Public, the same for every visitor, so
// nothing in it is personal. Kept at the edge for a minute, fifteen seconds
// while an LCA event is being played. The contract is domain/contracts/home.ts.
import type { Env } from '../types'
import { answerHome } from '../utils/events/home'
import { handleOptions } from '../utils/response'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = (context) => answerHome(context)
