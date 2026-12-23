// scripts/backup/r2-copy.ts
//
// Copies an R2 bucket to a folder on your computer, and a folder back into a
// bucket. Wrangler cannot list a bucket's files, so this asks R2's S3 address
// with a key of its own. Node alone: nothing to install. The steps, and where
// the key comes from, are in docs/backup.md.
//
// Usage:
//   node --no-warnings --experimental-strip-types scripts/backup/r2-copy.ts download <bucket> <folder>
//   node --no-warnings --experimental-strip-types scripts/backup/r2-copy.ts upload <folder> <bucket>          # only lists
//   node --no-warnings --experimental-strip-types scripts/backup/r2-copy.ts upload <folder> <bucket> --write  # copies
//
// It reads CLOUDFLARE_ACCOUNT_ID, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY.
// It never deletes a file in a bucket. An upload replaces a file of the same
// name. The folder must be outside this repository, which is public.
import { createHash, createHmac } from 'node:crypto'
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { amzDate, uriEncode } from '../../functions/utils/mail/sigv4.ts'

const REPO = fileURLToPath(new URL('../..', import.meta.url))
const MANIFEST = 'manifest.json'

interface Keys {
  accessKeyId: string
  secretAccessKey: string
}

/** What is kept beside each file, so an upload gives it the same headers. */
interface Kept {
  contentType: string
  cacheControl?: string
}

export interface SignArgs extends Keys {
  method: string
  host: string
  /** The path as sent, already encoded. */
  path: string
  /** The query as sent, already encoded and in order of name. */
  query: string
  headers: Record<string, string>
  payloadHash: string
  region: string
  now: Date
}

const sha256 = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex')
const hmac = (key: string | Buffer, text: string) => createHmac('sha256', key).update(text).digest()

/** AWS Signature Version 4 as S3 reads it: the path is encoded once, and the body's hash is a header of its own. */
export function signS3(args: SignArgs): Record<string, string> {
  const time = amzDate(args.now)
  const date = time.slice(0, 8)
  const headers: Record<string, string> = { ...args.headers, host: args.host, 'x-amz-content-sha256': args.payloadHash, 'x-amz-date': time }
  const names = Object.keys(headers).sort()
  const canonical = [
    args.method,
    args.path,
    args.query,
    names.map((n) => `${n}:${headers[n].trim().replace(/\s+/g, ' ')}\n`).join(''),
    names.join(';'),
    args.payloadHash,
  ].join('\n')
  const scope = `${date}/${args.region}/s3/aws4_request`
  const key = hmac(hmac(hmac(hmac(`AWS4${args.secretAccessKey}`, date), args.region), 's3'), 'aws4_request')
  const signature = hmac(key, ['AWS4-HMAC-SHA256', time, scope, sha256(canonical)].join('\n')).toString('hex')
  // fetch writes the host header itself, from the address.
  delete headers.host
  return { ...headers, authorization: `AWS4-HMAC-SHA256 Credential=${args.accessKeyId}/${scope},SignedHeaders=${names.join(';')},Signature=${signature}` }
}

/** One request to the bucket's S3 address. Any answer but success is an error. */
async function send(
  origin: URL,
  keys: Keys,
  method: 'GET' | 'PUT',
  path: string,
  query: Record<string, string>,
  headers: Record<string, string> = {},
  body?: Uint8Array,
): Promise<Response> {
  const search = Object.keys(query).sort().map((k) => `${uriEncode(k)}=${uriEncode(query[k])}`).join('&')
  const signed = signS3({ ...keys, method, host: origin.host, path, query: search, headers, payloadHash: sha256(body ?? ''), region: 'auto', now: new Date() })
  const res = await fetch(`${origin.origin}${path}${search ? `?${search}` : ''}`, { method, headers: signed, body: body as Uint8Array<ArrayBuffer> | undefined })
  if (!res.ok) throw new Error(`${method} ${path} answered ${res.status}: ${(await res.text()).slice(0, 300)}`)
  return res
}

const objectPath = (bucket: string, key: string) => `/${bucket}/${key.split('/').map(uriEncode).join('/')}`

const unescapeXml = (text: string) =>
  text.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[0-9a-fA-F]+);/g, (_, e: string) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
    return ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' } as Record<string, string>)[e]
  })

/** The names in one page of a listing, and where the next page starts. */
export function readListing(xml: string): { keys: string[]; next: string | null } {
  const keys = [...xml.matchAll(/<Key>([^<]*)<\/Key>/g)].map((m) => unescapeXml(m[1]))
  const more = /<IsTruncated>true<\/IsTruncated>/.test(xml)
  const token = /<NextContinuationToken>([^<]*)<\/NextContinuationToken>/.exec(xml)?.[1]
  if (more && !token) throw new Error('The listing says there is more but gives no way to ask for it.')
  return { keys, next: more ? unescapeXml(token!) : null }
}

/** Where a file of this name goes under the folder. A name that would land anywhere else is refused. */
export function fileFor(folder: string, key: string): string {
  const parts = key.split('/')
  if (parts.some((p) => p === '' || p === '.' || p === '..' || p.includes('\\'))) throw new Error(`A file name that cannot be saved safely: ${key}`)
  return join(folder, 'files', ...parts)
}

/** The nearest folder that exists, with links followed, and the rest of the path after it. */
function real(path: string): string {
  try {
    return realpathSync(path)
  } catch {
    const up = dirname(path)
    return up === path ? path : join(real(up), relative(up, path))
  }
}

export function insideRepo(folder: string, repo: string = REPO): boolean {
  const from = relative(real(resolve(repo)), real(resolve(folder)))
  return from === '' || (from !== '..' && !from.startsWith(`..${sep}`) && resolve(from) !== from)
}

export async function download(origin: URL, keys: Keys, bucket: string, folder: string): Promise<number> {
  mkdirSync(folder, { recursive: true })
  const manifest: Record<string, Kept> = {}
  let next: string | null = null
  do {
    const query: Record<string, string> = { 'list-type': '2' }
    if (next) query['continuation-token'] = next
    const page = readListing(await (await send(origin, keys, 'GET', `/${bucket}`, query)).text())
    for (const key of page.keys) {
      const target = fileFor(folder, key)
      const res = await send(origin, keys, 'GET', objectPath(bucket, key), {})
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, new Uint8Array(await res.arrayBuffer()))
      manifest[key] = { contentType: res.headers.get('content-type') ?? 'application/octet-stream', cacheControl: res.headers.get('cache-control') ?? undefined }
    }
    next = page.next
  } while (next)
  writeFileSync(join(folder, MANIFEST), JSON.stringify(manifest, null, 2))
  return Object.keys(manifest).length
}

export async function upload(origin: URL, keys: Keys, folder: string, bucket: string, write: boolean): Promise<number> {
  const manifest = JSON.parse(readFileSync(join(folder, MANIFEST), 'utf8')) as Record<string, Kept>
  for (const [key, kept] of Object.entries(manifest)) {
    const body = new Uint8Array(readFileSync(fileFor(folder, key)))
    if (!write) {
      console.log(key)
      continue
    }
    const headers: Record<string, string> = { 'content-type': kept.contentType }
    if (kept.cacheControl) headers['cache-control'] = kept.cacheControl
    await send(origin, keys, 'PUT', objectPath(bucket, key), {}, headers, body)
  }
  return Object.keys(manifest).length
}

async function main(argv: string[]): Promise<number> {
  const write = argv.includes('--write')
  const [command, from, to] = argv.filter((a) => a !== '--write')
  if ((command !== 'download' && command !== 'upload') || !from || !to) {
    console.error('Use: r2-copy.ts download <bucket> <folder>  or  r2-copy.ts upload <folder> <bucket> [--write]')
    return 1
  }
  const { CLOUDFLARE_ACCOUNT_ID: account, R2_ACCESS_KEY_ID: accessKeyId, R2_SECRET_ACCESS_KEY: secretAccessKey } = process.env
  if (!account || !accessKeyId || !secretAccessKey) {
    console.error('Set CLOUDFLARE_ACCOUNT_ID, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY first (docs/backup.md).')
    return 1
  }
  const folder = command === 'download' ? to : from
  if (insideRepo(folder)) {
    console.error('Choose a folder outside this repository. These files hold private information and the repository is public.')
    return 1
  }
  const origin = new URL(`https://${account}.r2.cloudflarestorage.com`)
  const keys = { accessKeyId, secretAccessKey }
  if (command === 'download') {
    console.log(`Saved ${await download(origin, keys, from, folder)} files from ${from} to ${folder}.`)
  } else {
    const count = await upload(origin, keys, folder, to, write)
    console.log(write ? `Copied ${count} files into ${to}.` : `${count} files would be copied into ${to}. Nothing was sent. Add --write to copy them.`)
  }
  return 0
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      console.error(err instanceof Error ? err.message : err)
      process.exit(1)
    },
  )
}
