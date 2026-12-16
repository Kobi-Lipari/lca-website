// functions/api/me/event-mode.ts
//
// GET /api/me/event-mode (WS02 step 13): where the events the signed-in person
// is involved in stand, for the strip, the event bar and the banner. Private,
// never stored, with an ETag, 204 when there is nothing to show. What it
// reads and who sees what are in functions/utils/events/eventModeAnswer.ts;
// this file is the page alone. No page asks it anything until the hook of
// WS02 step 14 does.
import type { Env } from '../../types'
import { handleOptions } from '../../utils/response'
import { answerEventMode } from '../../utils/events/eventModeAnswer'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = (context) => answerEventMode(context)
