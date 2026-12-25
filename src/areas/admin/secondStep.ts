// src/areas/admin/secondStep.ts
//
// Telling a refusal for want of the second sign-in step from any other failed call. The server answers 403 with
// mfaRequired for an LCA admin, or a seat's holder, whose session has no second step (functions/utils/auth.ts). A page
// that reads this says so and links to Account security, where it once said only that its data could not be loaded.
import { ApiError } from '@/lib/http'

/** True when the server said the second sign-in step is missing (mfaRequired in its 403). */
export function needsSecondStep(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403 && typeof error.body === 'object' && error.body !== null && (error.body as { mfaRequired?: unknown }).mfaRequired === true
}
