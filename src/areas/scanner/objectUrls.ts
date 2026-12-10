// src/areas/scanner/objectUrls.ts
//
// Object URLs for photos held in the page, released when the photos change
// or the page closes, as today's scanner page makes them: the URLs live
// outside React, so they come in through useSyncExternalStore rather than
// state set from an effect. Each set of files gets a small store that makes
// its URLs when first read, and React's unsubscribe (the files changed, or
// the page closed) releases them. In development StrictMode unsubscribes and
// subscribes again straight away; the store then asks React to read again,
// which makes fresh URLs.

import { useMemo, useSyncExternalStore } from 'react'

export function useObjectUrls(files: readonly Blob[]): string[] {
  const store = useMemo(() => objectUrlStore(files), [files])
  return useSyncExternalStore(store.subscribe, store.read)
}

function objectUrlStore(files: readonly Blob[]) {
  let urls: string[] | null = null
  return {
    read: () => (urls ??= files.map((file) => URL.createObjectURL(file))),
    subscribe: (changed: () => void) => {
      if (urls === null) changed()
      return () => {
        for (const url of urls ?? []) URL.revokeObjectURL(url)
        urls = null
      }
    },
  }
}
