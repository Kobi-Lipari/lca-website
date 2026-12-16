// src/areas/scanner/gamesApi.ts
//
// The scanner's calls about saved games (WS15 parts 5 to 7), each the
// endpoint of the same name in domain/contracts/scanner.ts:
// - My games and the tournament picker (GET /api/me/games and
//   GET /api/me/tournament-games);
// - one game, for its owner and the owner's guardians (GET, PATCH and
//   DELETE /api/games/:id), and its scoresheet photo while it is kept;
// - a game shared with Anyone with the link (GET /api/games/shared/:slug);
// - a guardian's OK to share a child's games
//   (PUT /api/me/children/:id/game-sharing);
// - the games linked from an event's crosstable
//   (GET /api/tournaments/:id/scanned-games), and a director or an LCA admin
//   taking one off (POST .../scanned-games/:scannedGameId/unlink).
//
// The area's api.ts re-exports everything here. Types come from the
// contracts as types only, so zod never reaches the bundle.

import type {
  EventScannedGamesResponse,
  GameSharingResponse,
  MyGamesResponse,
  ScannedGameDetail,
  ScannedGamePatchRequest,
  SharedGameResponse,
  TournamentGameChoice,
} from '@domain/contracts'
import { ApiError, authHeaders, handleResponse } from '@/lib/http'

export type {
  EventScannedGame,
  EventScannedGamesResponse,
  GameSharingResponse,
  MyGamesResponse,
  MyGamesSlot,
  MyGamesTournament,
  ScannedGameDetail,
  ScannedGamePatchRequest,
  ScannedGameSummary,
  SharedGameResponse,
  TournamentGameChoice,
} from '@domain/contracts'

/** A shared game as its link opens it: read only, never the photo. */
export type SharedGame = SharedGameResponse['game']

/** What PATCH answers: the game as it now stands, or that it is gone (Keep this game in My games unticked). */
export type GamePatchResult = { game: ScannedGameDetail; removed?: undefined } | { removed: true; id: string; game?: undefined }

/** The caller's games and their children's, grouped by tournament, then the games outside tournaments. */
export async function getMyGames(): Promise<MyGamesResponse> {
  const response = await fetch('/api/me/games', { headers: await authHeaders() })
  return handleResponse<MyGamesResponse>(response)
}

/** Every tournament game the caller or a child they look after played or is playing, newest event first. */
export async function getMyTournamentGames(): Promise<TournamentGameChoice[]> {
  const response = await fetch('/api/me/tournament-games', { headers: await authHeaders() })
  const data = await handleResponse<{ games: TournamentGameChoice[] }>(response)
  return data.games
}

/** One game with its reading, fixes and details. */
export async function getGame(id: string): Promise<ScannedGameDetail> {
  const response = await fetch(`/api/games/${encodeURIComponent(id)}`, { headers: await authHeaders() })
  const data = await handleResponse<{ game: ScannedGameDetail }>(response)
  return data.game
}

/** Changes a game: its fixes, details, owner, photo, sharing, tie or crosstable link. */
export async function patchGame(id: string, body: ScannedGamePatchRequest): Promise<GamePatchResult> {
  const response = await fetch(`/api/games/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  return handleResponse<GamePatchResult>(response)
}

/** Deletes a game and its photo; a game on a crosstable is taken off it first. */
export async function deleteGame(id: string): Promise<{ removed: true; id: string }> {
  const response = await fetch(`/api/games/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: await authHeaders(),
  })
  return handleResponse<{ removed: true; id: string }>(response)
}

/**
 * One page's scoresheet photo as an address an <img> can show. The photo
 * answers only with the sign-in header, which an <img> cannot send, so it
 * is fetched here and handed back as an object URL; the caller revokes it
 * when the page goes. A photo no longer kept answers 410, thrown as an
 * ApiError with "Photo not kept".
 */
export async function getGamePhotoUrl(id: string, page: number): Promise<string> {
  const headers = new Headers(await authHeaders())
  headers.delete('Content-Type')
  const response = await fetch(`/api/games/${encodeURIComponent(id)}/photos/${page}`, { headers })
  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const data = (await response.json()) as { error?: string }
      if (data.error) message = data.error
    } catch {
      // Not JSON: the status says enough.
    }
    throw new ApiError(message, response.status)
  }
  return URL.createObjectURL(await response.blob())
}

/** A game shared with Anyone with the link; 404 once the link is off. Needs no sign-in. */
export async function getSharedGame(slug: string): Promise<SharedGame> {
  const response = await fetch(`/api/games/shared/${encodeURIComponent(slug)}`)
  const data = await handleResponse<SharedGameResponse>(response)
  return data.game
}

/** A guardian's OK to share one child's games, given or taken back. */
export async function setChildGameSharing(childId: string, allowed: boolean): Promise<GameSharingResponse> {
  const response = await fetch(`/api/me/children/${encodeURIComponent(childId)}/game-sharing`, {
    method: 'PUT',
    headers: await authHeaders(),
    body: JSON.stringify({ allowed }),
  })
  return handleResponse<GameSharingResponse>(response)
}

/** The games linked from an event's crosstable, with the key game's id. */
export async function getEventScannedGames(tournamentId: string): Promise<EventScannedGamesResponse> {
  const response = await fetch(`/api/tournaments/${encodeURIComponent(tournamentId)}/scanned-games`, {
    headers: await authHeaders(),
  })
  return handleResponse<EventScannedGamesResponse>(response)
}

/** A director or an LCA admin takes a game off their event's crosstable; the owner keeps it, private. */
export async function unlinkEventScannedGame(tournamentId: string, scannedGameId: string): Promise<{ unlinked: true; id: string }> {
  const response = await fetch(
    `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/scanned-games/${encodeURIComponent(scannedGameId)}/unlink`,
    { method: 'POST', headers: await authHeaders() },
  )
  return handleResponse<{ unlinked: true; id: string }>(response)
}
