// src/areas/live/api.ts
//
// The live area's calls to the site's API: pairings and results, with the
// game, pairing and standings types. The scoresheet scanner's call moved to
// src/areas/scanner/api.ts with Scanner 2.0 (WS15).
//
// Moved whole from src/lib/api.ts by scripts/split-api.ts, following
// scripts/moves/api-split.json. src/lib/api.ts re-exports everything here,
// so pages and components may keep importing from '@/lib/api'. A type
// another area owns is imported from that area's api.ts, never from
// '@/lib/api', which re-exports this file.

import { authHeaders, handleResponse } from '@/lib/http'

export interface ApiTournamentPairing {
  id: string
  tournament_id: string
  round: number
  board: number
  section: string
  white_member_id: string | null
  black_member_id: string | null
  result: string
  white_name?: string
  black_name?: string
  white_rating?: number | null
  black_rating?: number | null
}

export interface ApiStanding {
  member_id: string
  full_name: string
  section: string
  rating: number | null
  score: number
  wins: number
  draws: number
  losses: number
  /** Place in the section; tied players share it. */
  place: number
  /** "3" or "3-5" for a shared place. */
  placeLabel: string
  tiebreaks: {
    modifiedMedian: number
    solkoff: number
    cumulative: number
    oppCumulative: number
    blacks: number
  }
}

export interface ApiTournamentGame {
  id: string
  tournament_id: string
  round: number
  board: number
  section: string
  white_member_id: string | null
  black_member_id: string | null
  result: string
  white_name?: string
  black_name?: string
}

// Follows (WS07, followerAlerts): what the signed-in person follows. Private to the follower. The types come from the
// contracts with `import type`, so zod stays out of the site bundle.

/** The signed-in person's follows, oldest first. */
export async function getFollows(): Promise<FollowsResponse['follows']> {
  const response = await fetch('/api/me/follows', { headers: await authHeaders() })
  return (await handleResponse<FollowsResponse>(response)).follows
}

/** Follows a player (by US Chess ID), a club or an event (by id); answers the whole list. */
export async function addFollow(kind: FollowsResponse['follows'][number]['kind'], key: string): Promise<FollowsResponse['follows']> {
  const response = await fetch('/api/me/follows', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ kind, key }),
  })
  return (await handleResponse<FollowsResponse>(response)).follows
}

/** Stops following; answers the whole list. */
export async function removeFollow(kind: FollowsResponse['follows'][number]['kind'], key: string): Promise<FollowsResponse['follows']> {
  const response = await fetch('/api/me/follows', {
    method: 'DELETE',
    headers: await authHeaders(),
    body: JSON.stringify({ kind, key }),
  })
  return (await handleResponse<FollowsResponse>(response)).follows
}

export async function adminCreatePairings(
  tournamentId: string,
  body: {
    round: number
    section: string
    pairings: Array<{
      board?: number
      whiteMemberId?: string | null
      blackMemberId?: string | null
    }>
    confirmReplace?: boolean
  },
) {
  const response = await fetch(`/api/admin/tournaments/${tournamentId}/games`, {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  return handleResponse<{ games: ApiTournamentGame[]; warnings: string[] }>(response)
}

export async function adminGeneratePairings(
  tournamentId: string,
  body: { round: number; section: string; onlyCheckedIn?: boolean; allowExtraRound?: boolean },
) {
  const response = await fetch(
    `/api/admin/tournaments/${tournamentId}/generate-pairings`,
    {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify(body),
    },
  )
  return handleResponse<{
    round: number
    section: string
    pairings: ApiTournamentGame[]
    count: number
    /** Plain-language notes for the director (rematch, repeat bye, skipped players). */
    warnings: string[]
  }>(response)
}

export async function adminDeleteRoundPairings(
  tournamentId: string,
  round: number,
  section: string,
): Promise<{ deleted: number; round: number; section: string }> {
  const response = await fetch(
    `/api/admin/tournaments/${tournamentId}/rounds/${round}?section=${encodeURIComponent(section)}`,
    {
      method: 'DELETE',
      headers: await authHeaders(),
    },
  )
  return handleResponse(response)
}

export async function adminUpdateGameResult(
  tournamentId: string,
  gameId: string,
  result: string,
) {
  const response = await fetch(
    `/api/admin/tournaments/${tournamentId}/games/${gameId}`,
    {
      method: 'PATCH',
      headers: await authHeaders(),
      body: JSON.stringify({ result }),
    },
  )
  return handleResponse<{ game: ApiTournamentGame }>(response)
}
// Result reports (WS07, resultReports): a player's report of a game and the director's queue and confirm.
// The types come from the contracts with `import type`, so zod stays out of the site bundle.
import type {
  ConfirmResponse,
  FollowsResponse,
  GameReportResponse,
  ReportQueueResponse,
  ReportedResult,
} from '@domain/contracts'

/** The signed-in player's view of their game's reports. */
export async function getGameReport(tournamentId: string, gameId: string): Promise<GameReportResponse> {
  const response = await fetch(`/api/tournaments/${tournamentId}/games/${gameId}/report`, { headers: await authHeaders() })
  return handleResponse<GameReportResponse>(response)
}

/** Sends or changes the signed-in player's report of their game. */
export async function reportGameResult(tournamentId: string, gameId: string, result: ReportedResult): Promise<GameReportResponse> {
  const response = await fetch(`/api/tournaments/${tournamentId}/games/${gameId}/report`, {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ result }),
  })
  return handleResponse<GameReportResponse>(response)
}

/** The director's open reports for an event. */
export async function adminReportQueue(tournamentId: string): Promise<ReportQueueResponse> {
  const response = await fetch(`/api/admin/tournaments/${tournamentId}/reports`, { headers: await authHeaders() })
  return handleResponse<ReportQueueResponse>(response)
}

/** The director confirms a game's result, which settles its open reports. */
export async function adminConfirmResult(tournamentId: string, gameId: string, result: ReportedResult): Promise<ConfirmResponse> {
  const response = await fetch(`/api/admin/tournaments/${tournamentId}/games/${gameId}/confirm`, {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ result }),
  })
  return handleResponse<ConfirmResponse>(response)
}
