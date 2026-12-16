// functions/utils/scan/photos.ts
//
// Where the scanner keeps its photos in the SCANS bucket (WS15, decision 28):
// each page of an upload under scans/<jobId>/<page> for 30 days after the
// scan, and, while the owner keeps the photo with the game, a copy under
// kept/<gameId>/<page> that goes with the game. Pages are numbered from 1.
// A photo is never on a shared link, a crosstable or any other public page.

export const scanKey = (jobId: string, page: number) => `scans/${jobId}/${page}`
export const keptKey = (gameId: string, page: number) => `kept/${gameId}/${page}`

const pageNumbers = (pages: number) => Array.from({ length: pages }, (_, i) => i + 1)

/** Copies an upload's pages to kept/<gameId>/. Answers false when a page is no longer there. */
export async function keepPhotos(bucket: R2Bucket, jobId: string, gameId: string, pages: number): Promise<boolean> {
  for (const page of pageNumbers(pages)) {
    const object = await bucket.get(scanKey(jobId, page))
    if (!object) return false
    await bucket.put(keptKey(gameId, page), await object.arrayBuffer(), { httpMetadata: object.httpMetadata })
  }
  return true
}

/** Deletes a game's kept copies. */
export async function deleteKeptPhotos(bucket: R2Bucket, gameId: string, pages: number): Promise<void> {
  await bucket.delete(pageNumbers(pages).map((page) => keptKey(gameId, page)))
}

/** Deletes an upload's pages under scans/<jobId>/. */
export async function deleteScanPhotos(bucket: R2Bucket, jobId: string, pages: number): Promise<void> {
  await bucket.delete(pageNumbers(pages).map((page) => scanKey(jobId, page)))
}
