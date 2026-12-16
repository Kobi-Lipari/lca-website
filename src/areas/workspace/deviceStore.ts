// src/areas/workspace/deviceStore.ts
//
// Keyed records on the director's own device, for the console's outbox and
// its offline copy. One record per key, so a page that changes one never
// rewrites another page's. The outbox writes each record to every place the
// browser allows (IndexedDB, then localStorage) and holds it in memory too;
// it reads all of them and merges by key and time, and removes from all of
// them. A write that no lasting place took is reported, not swallowed: the
// console then says the change is NOT saved on the device. Every call to the
// browser's storage is bounded by a timeout (IndexedDB can hang on a locked
// or broken profile) so the console never waits on it for ever.

/** A place records can live. Each call may throw or time out; the store handles it. */
export interface Backend {
  name: string
  /** Survives closing the page. */
  persistent: boolean
  list: (prefix: string) => Promise<Array<{ key: string; value: string }>>
  put: (key: string, value: string) => Promise<void>
  remove: (key: string) => Promise<void>
}

export interface PutResult {
  /** A place that survives closing the page took the record. */
  persisted: boolean
  /** The places that refused or timed out. */
  failed: string[]
}

export interface RecordStore {
  list: (prefix: string) => Promise<Array<{ key: string; value: string }>>
  put: (key: string, value: string) => Promise<PutResult>
  /** Removes from every place. Answers the places that could not be cleaned. */
  remove: (key: string) => Promise<{ failed: string[] }>
}

export const STORAGE_TIMEOUT_MS = 3000

export function withTimeout<T>(work: Promise<T>, ms = STORAGE_TIMEOUT_MS, what = 'storage'): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${what} did not answer in ${ms} ms`)), ms)
    work.then((v) => { clearTimeout(timer); resolve(v) }, (e) => { clearTimeout(timer); reject(e) })
  })
}

/** The newest `updatedAt` a record's JSON holds, or 0. */
function stamp(value: string): number {
  try {
    const v: unknown = JSON.parse(value)
    const at = v && typeof v === 'object' ? (v as { updatedAt?: unknown }).updatedAt : 0
    return typeof at === 'number' ? at : 0
  } catch {
    return 0
  }
}

export function memoryBackend(): Backend {
  const data = new Map<string, string>()
  return {
    name: 'memory', persistent: false,
    list: async (prefix) => [...data].filter(([k]) => k.startsWith(prefix)).map(([key, value]) => ({ key, value })),
    put: async (k, v) => { data.set(k, v) },
    remove: async (k) => { data.delete(k) },
  }
}

/** The part of localStorage a backend uses. */
export interface TextStorage {
  getItem: (k: string) => string | null
  setItem: (k: string, v: string) => void
  removeItem: (k: string) => void
  key: (i: number) => string | null
  readonly length: number
}

/** One localStorage item per record. */
export function localStorageBackend(storage: TextStorage | null): Backend {
  const need = () => { if (!storage) throw new Error('localStorage is not available'); return storage }
  return {
    name: 'localStorage', persistent: true,
    async list(prefix) {
      const s = need()
      const out: Array<{ key: string; value: string }> = []
      for (let i = 0; i < s.length; i += 1) {
        const k = s.key(i)
        if (k && k.startsWith(prefix)) { const v = s.getItem(k); if (v !== null) out.push({ key: k, value: v }) }
      }
      return out
    },
    async put(k, v) { need().setItem(k, v) },
    async remove(k) { need().removeItem(k) },
  }
}

const DB_NAME = 'lca-console'
const TABLE = 'records'

function openDb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = factory.open(DB_NAME, 2)
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(TABLE)) req.result.createObjectStore(TABLE) }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB refused'))
    req.onblocked = () => reject(new Error('IndexedDB blocked'))
  })
}

function run<T>(db: IDBDatabase, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TABLE, mode)
    const req = work(tx.objectStore(TABLE))
    tx.oncomplete = () => resolve(req.result)
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB failed'))
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB aborted'))
  })
}

/** One IndexedDB record per key. Opening it, and every call after, gives up after three seconds. */
export function indexedDbBackend(factory: IDBFactory | null, ms = STORAGE_TIMEOUT_MS): Backend {
  let opened: Promise<IDBDatabase> | null = null
  const db = () => {
    if (!factory) return Promise.reject(new Error('IndexedDB is not available'))
    // A failed or hung open is tried again on the next call.
    opened ??= withTimeout(openDb(factory), ms, 'IndexedDB open').catch((e) => { opened = null; throw e })
    return opened
  }
  const call = async <T,>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>) => withTimeout(db().then((d) => run(d, mode, work)), ms, 'IndexedDB')
  return {
    name: 'IndexedDB', persistent: true,
    async list(prefix) {
      const range = IDBKeyRange.bound(prefix, `${prefix}￿`)
      const keys = await call('readonly', (s) => s.getAllKeys(range))
      const values = await call('readonly', (s) => s.getAll(range))
      return keys.map((k, i) => ({ key: String(k), value: String(values[i]) }))
    },
    async put(k, v) { await call('readwrite', (s) => s.put(v, k)) },
    async remove(k) { await call('readwrite', (s) => s.delete(k)) },
  }
}

/** Reads all of the backends and merges by key, newest `updatedAt` first; writes and removes go to all of them. */
export function multiStore(backends: Backend[]): RecordStore {
  return {
    async list(prefix) {
      const merged = new Map<string, string>()
      await Promise.all(backends.map(async (b) => {
        try {
          for (const r of await withTimeout(b.list(prefix), STORAGE_TIMEOUT_MS, b.name)) {
            const held = merged.get(r.key)
            if (held === undefined || stamp(r.value) > stamp(held)) merged.set(r.key, r.value)
          }
        } catch { /* this place cannot be read; the others still can */ }
      }))
      return [...merged].map(([key, value]) => ({ key, value }))
    },
    async put(key, value) {
      const failed: string[] = []
      let persisted = false
      for (const b of backends) {
        try {
          await withTimeout(b.put(key, value), STORAGE_TIMEOUT_MS, b.name)
          if (b.persistent) persisted = true
        } catch {
          failed.push(b.name)
        }
      }
      return { persisted, failed }
    },
    async remove(key) {
      const failed: string[] = []
      for (const b of backends) {
        try { await withTimeout(b.remove(key), STORAGE_TIMEOUT_MS, b.name) } catch { failed.push(b.name) }
      }
      return { failed }
    },
  }
}

function browserLocalStorage(): TextStorage | null {
  try { return typeof window === 'undefined' ? null : window.localStorage } catch { return null }
}

function browserIndexedDb(): IDBFactory | null {
  try { return typeof indexedDB === 'undefined' ? null : indexedDB } catch { return null }
}

let outboxShared: RecordStore | null = null
let copyShared: RecordStore | null = null

/** The outbox's store: IndexedDB and localStorage, with memory under them. */
export function outboxStore(): RecordStore {
  outboxShared ??= multiStore([indexedDbBackend(browserIndexedDb()), localStorageBackend(browserLocalStorage()), memoryBackend()])
  return outboxShared
}

/** The offline copy's store: IndexedDB only. A copy is large and never goes in localStorage. */
export function copyStore(): RecordStore {
  copyShared ??= multiStore([indexedDbBackend(browserIndexedDb())])
  return copyShared
}

/** For tests: forget the page's stores, and what they held in memory. */
export function resetDeviceStores(): void {
  outboxShared = null
  copyShared = null
}
