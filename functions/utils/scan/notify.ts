// functions/utils/scan/notify.ts
//
// The one place a finished reading tells anyone (WS15 part 2): one email,
// "Your game is ready to check", to each address recipientsFor names for the
// game's owner, and an item in My LCA's Today. Both wait for the
// notifications outbox (WS07) and the Today providers (WS13), which are not
// in the tree yet, so this does nothing for now; once they land, wiring the
// email and the item is this function's body and nothing else. A reading
// that fails never calls it.

export async function notifyGameReady(env: unknown, gameIds: string[]): Promise<void> {
  // waits for the notifications outbox
  void env
  void gameIds
}
