// src/areas/workspace/deviceStore.ts
//
// A small keyed store on the director's own device, for the console's outbox
// and its offline copy. It uses IndexedDB where the browser allows it, falls
// back to localStorage, and last of all holds the value in memory for as long
// as the page is open. Every read and write is inside try/catch: a private
// window, blocked site data or a full disk must never stop the console.

export interface DeviceStore {
  get: (key: string) => Promise<string | null>
  set: (key: string, value: string) => Promise<void>
  remove: (key: string) => Promise<void>
}

const DB_NAME = 'lca-console'
const TABLE = 'kv'

/** The part of localStorage the store uses. */
export type TextStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function memoryStore(): DeviceStore {
  const data = new Map<string, string>()
  return {
    get: async (k) => data.get(k) ?? null,
    set: async (k, v) => { data.set(k, v) },
    remove: async (k) => { data.delete(k) },
  }
}

/** A store over localStorage; a failed read answers null and a failed write is dropped. */
export function textStore(storage: TextStorage | null): DeviceStore {
  const memory = memoryStore()
  return {
    async get(k) {
      try {
        const v = storage?.getItem(k)
        if (typeof v === 'string') return v
      } catch { /* refused: fall through to what this page holds */ }
      return memory.get(k)
    },
    async set(k, v) {
      await memory.set(k, v)
      try { storage?.setItem(k, v) } catch { /* full or refused: memory holds it */ }
    },
    async remove(k) {
      await memory.remove(k)
      try { storage?.removeItem(k) } catch { /* refused */ }
    },
  }
}

function openDb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = factory.open(DB_NAME, 1)
    req.onupgradeneeded = () => { req.result.createObjectStore(TABLE) }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB refused'))
    req.onblocked = () => reject(new Error('IndexedDB blocked'))
  })
}

function request<T>(db: IDBDatabase, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TABLE, mode)
    const req = run(tx.objectStore(TABLE))
    tx.oncomplete = () => resolve(req.result)
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB failed'))
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB aborted'))
  })
}

/**
 * IndexedDB first. If it cannot be opened, or any call to it fails, the store
 * carries on over `fallback` (localStorage in the browser) from then on, and a
 * value written to IndexedDB earlier is still read first while it can be.
 */
export function indexedDbStore(factory: IDBFactory | null, fallback: DeviceStore): DeviceStore {
  let dbPromise: Promise<IDBDatabase | null> | null = null
  const db = () => {
    dbPromise ??= factory ? openDb(factory).catch(() => null) : Promise.resolve(null)
    return dbPromise
  }
  return {
    async get(k) {
      const d = await db()
      if (d) {
        try {
          const v = await request<unknown>(d, 'readonly', (s) => s.get(k))
          if (typeof v === 'string') return v
        } catch { /* use the fallback */ }
      }
      return fallback.get(k)
    },
    async set(k, v) {
      const d = await db()
      if (d) {
        try {
          await request(d, 'readwrite', (s) => s.put(v, k))
          // Keep a copy where a refused IndexedDB would still find it.
          await fallback.set(k, v)
          return
        } catch { /* use the fallback */ }
      }
      await fallback.set(k, v)
    },
    async remove(k) {
      const d = await db()
      if (d) { try { await request(d, 'readwrite', (s) => s.delete(k)) } catch { /* fall through */ } }
      await fallback.remove(k)
    },
  }
}

function browserLocalStorage(): TextStorage | null {
  try { return typeof window === 'undefined' ? null : window.localStorage } catch { return null }
}

function browserIndexedDb(): IDBFactory | null {
  try { return typeof indexedDB === 'undefined' ? null : indexedDB } catch { return null }
}

let shared: DeviceStore | null = null

/** The page's one device store: IndexedDB, then localStorage, then memory. */
export function deviceStore(): DeviceStore {
  shared ??= indexedDbStore(browserIndexedDb(), textStore(browserLocalStorage()))
  return shared
}

/** For tests: forget the page's device store, and what it held in memory. */
export function resetDeviceStore(): void {
  shared = null
}
