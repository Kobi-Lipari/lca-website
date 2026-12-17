// src/components/home/orderSponsors.ts
//
// The order the home panel shows its sponsors in (sponsors).
/**
 * The sponsors in the order this visitor sees them: as given (ranked by the order numbers, the server sent them in that
 * order), or, when random order is on, shuffled with Fisher and Yates' method from `random`. Every sponsor is in the result
 * once.
 */
export function orderSponsors<T>(items: readonly T[], randomOrder: boolean, random: () => number): T[] {
  const out = [...items]
  if (!randomOrder) return out
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

