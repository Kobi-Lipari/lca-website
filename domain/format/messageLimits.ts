// domain/format/messageLimits.ts
//
// The most the public message forms take in each field, in characters, counted after the ends are trimmed. Written once
// for the server, which refuses a longer value (functions/utils/formLimits.ts), and for the Contact page, which says so
// in words before anything is sent. This file imports nothing.

export const MESSAGE_LIMITS = { name: 200, email: 254, subject: 200, body: 10_000 } as const
