// src/areas/scanner/index.ts
//
// The scanner area's library code (WS15, Scanner 2.0): the capture's
// corners, straightening and photo check, the page's words, the reading
// job's polling, and the review's parts through review.ts. Re-exports this
// area's own modules only, so importing it never pulls in another area, and
// never api.ts: the scanner's calls are reached through src/lib/api.ts or
// the area's api.ts.
export * from './capture'
export * from './captureWords'
export * from './jobPolling'
export * from './review'
