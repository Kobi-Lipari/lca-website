// test/unit/r2-copy.test.ts
//
// The bucket copy script (scripts/backup/r2-copy.ts): its signature against
// AWS's two published S3 examples, a copy down and back up against a stand-in
// for the bucket, and the folders and file names it refuses. Nothing here
// reaches a network.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { download, fileFor, insideRepo, readListing, signS3, upload } from '../../scripts/backup/r2-copy'

const example = {
  accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
  secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
  method: 'GET',
  host: 'examplebucket.s3.amazonaws.com',
  payloadHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  region: 'us-east-1',
  now: new Date('2013-05-24T00:00:00Z'),
}

describe('the signature', () => {
  it('matches the published example for reading a file', () => {
    const headers = signS3({ ...example, path: '/test.txt', query: '', headers: { range: 'bytes=0-9' } })
    expect(headers.authorization).toContain('Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41')
  })

  it('matches the published example for listing', () => {
    const headers = signS3({ ...example, path: '/', query: 'max-keys=2&prefix=J', headers: {} })
    expect(headers.authorization).toContain('Signature=34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7')
  })
})

describe('what it refuses', () => {
  it('a file name that would be saved outside the folder', () => {
    for (const key of ['../x', 'a/../../x', '/etc/x', 'a//b', 'a\\b']) expect(() => fileFor('/tmp/f', key), key).toThrow()
    expect(fileFor('/tmp/f', 'officers/a.jpg')).toBe(join('/tmp/f', 'files', 'officers', 'a.jpg'))
  })

  it('a folder inside the repository', () => {
    expect(insideRepo('/work/site', '/work/site')).toBe(true)
    expect(insideRepo('/work/site/backup', '/work/site')).toBe(true)
    expect(insideRepo('/work/backup', '/work/site')).toBe(false)
    expect(insideRepo('/work/site-backup', '/work/site')).toBe(false)
  })
})

describe('a copy down and back', () => {
  let folder: string
  const origin = new URL('https://sample.r2.example')
  const keys = { accessKeyId: 'sample', secretAccessKey: 'sample' }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'r2-copy-'))
  })
  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('reads every page of the listing, keeps each file\'s headers, and sends them back only when told to', async () => {
    const sent: Array<{ method: string; url: string; headers: Record<string, string> }> = []
    vi.stubGlobal('fetch', async (url: string, init: { method: string; headers: Record<string, string> }) => {
      sent.push({ method: init.method, url, headers: init.headers })
      if (url.includes('list-type=2') && !url.includes('continuation-token')) {
        return new Response('<r><Key>a &amp; b.jpg</Key><IsTruncated>true</IsTruncated><NextContinuationToken>t=1</NextContinuationToken></r>')
      }
      if (url.includes('list-type=2')) return new Response('<r><Key>mail/2.eml</Key><IsTruncated>false</IsTruncated></r>')
      return new Response('bytes', { headers: { 'content-type': 'image/jpeg', 'cache-control': 'max-age=1' } })
    })
    expect(await download(origin, keys, 'pictures', folder)).toBe(2)
    expect(readFileSync(join(folder, 'files', 'a & b.jpg'), 'utf8')).toBe('bytes')
    expect(sent[1].url).toBe('https://sample.r2.example/pictures/a%20%26%20b.jpg')

    vi.spyOn(console, 'log').mockImplementation(() => {})
    sent.length = 0
    expect(await upload(origin, keys, folder, 'other', false)).toBe(2)
    expect(sent).toEqual([])
    await upload(origin, keys, folder, 'other', true)
    expect(sent.map((s) => s.method)).toEqual(['PUT', 'PUT'])
    expect(sent[0].headers).toMatchObject({ 'content-type': 'image/jpeg', 'cache-control': 'max-age=1' })
  })

  it('stops on a listing that cannot be followed', () => {
    expect(() => readListing('<r><IsTruncated>true</IsTruncated></r>')).toThrow()
  })
})
