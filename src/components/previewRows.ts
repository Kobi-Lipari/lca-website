// src/components/previewRows.ts
//
// The classes of the homepage's three preview columns, Tournaments, Facebook
// and Clubs, which HomePage.tsx and FacebookFeed.tsx both draw: one head and
// one row style in all three, with no tint and no dot (decision 119).

/** The head of each column: its icon and name, and its link on the right. */
export const PREVIEW_HEAD = 'flex items-center justify-between border-b border-border bg-muted/30 px-4 py-2'

/** One row of any column: a line under each but the last. */
export const PREVIEW_ROW = 'block border-b border-border px-4 py-3 transition-colors last:border-b-0 hover:bg-muted/40'
