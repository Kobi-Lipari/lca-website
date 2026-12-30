// src/areas/clubs/components/AddRegionClub.tsx
//
// Add a club, on My region, for the holder of a regional seat: a short form
// for the name, the town, the region (their own alone) and where and when it
// meets, with an optional map pin. A club that looks already listed is shown
// first, with Add it anyway. The server holds every rule
// (POST in functions/api/workspace/region.ts).
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ApiError } from '@/lib/api'
import { ADD_CLUB_MAX } from '@/areas/clubs/addClub'
import { addRegionClub } from '@/areas/clubs/api'
import { ClubLocationPicker } from '@/areas/clubs/components/ClubLocationPicker'
import type { LatLng } from '@/areas/clubs/mapLocation'
import { errorWords } from '@/areas/clubs/region'
import type { RegionAddClubResponse, SimilarClub } from '@domain/contracts'

export type AddedClub = RegionAddClubResponse['club']

const GOLD = 'bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90'

const LINK_BUTTON = 'min-h-11 px-4 whitespace-normal'

/** What stands on the page once a club is added: that it is listed, and the way to the rest of its details. */
export function AddedClubPanel({ club }: { club: AddedClub }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
    heading.current?.scrollIntoView?.({ block: 'center' })
  }, [club.id])
  return (
    <section aria-labelledby="added-club-title" className="space-y-3 rounded-xl border-2 border-lca-gold bg-card p-4 text-sm text-ink">
      <h2 id="added-club-title" ref={heading} tabIndex={-1} className="break-words text-lg font-semibold outline-none">{club.name} is added</h2>
      <p className="break-words">{`It is listed on the site now, in ${club.city}. LCA admins have been told.`}</p>
      <p>Add a description, contact, logo or more about meetings when you have them.</p>
      <div className="flex flex-wrap gap-2">
        <Button asChild className={`${LINK_BUTTON} ${GOLD}`}>
          <Link to={`/workspace/region/clubs/${encodeURIComponent(club.id)}`}>Finish its details</Link>
        </Button>
        <Button asChild variant="outline" className={LINK_BUTTON}>
          <Link to={`/clubs/${encodeURIComponent(club.id)}`}>View public page</Link>
        </Button>
      </div>
    </section>
  )
}

/** The similar clubs a 409 carries, or null for any other failure. */
function similarOf(err: unknown): SimilarClub[] | null {
  if (!(err instanceof ApiError) || err.status !== 409) return null
  const similar = (err.body as { similar?: unknown } | undefined)?.similar
  return Array.isArray(similar) && similar.length > 0 ? (similar as SimilarClub[]) : null
}

export function AddClubForm({ regions, onAdded, onCancel }: { regions: string[]; onAdded: (club: AddedClub) => void; onCancel: () => void }) {
  const [form, setForm] = useState({ name: '', city: '', region: regions[0] ?? '', where: '', when: '' })
  const [point, setPoint] = useState<LatLng | null>(null)
  const [pinOpen, setPinOpen] = useState(false)
  const [similar, setSimilar] = useState<SimilarClub[] | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const nameBox = useRef<HTMLInputElement>(null)
  const warning = useRef<HTMLDivElement>(null)

  useEffect(() => { nameBox.current?.focus() }, [])
  useEffect(() => {
    if (!similar) return
    warning.current?.focus()
    warning.current?.scrollIntoView?.({ block: 'center' })
  }, [similar])

  // A change to the name or the town takes the warning away, so it is asked again for what will be saved.
  function set(key: keyof typeof form, value: string) {
    setForm((now) => ({ ...now, [key]: value }))
    if (key === 'name' || key === 'city') setSimilar(null)
  }

  async function add(addAnyway: boolean) {
    if (saving) return
    if (!form.name.trim() || !form.city.trim()) {
      setError('Enter the club’s name and city.')
      return
    }
    setSaving(true)
    setError('')
    try {
      onAdded(await addRegionClub({ ...form, point, addAnyway }))
    } catch (err) {
      const found = similarOf(err)
      if (found) setSimilar(found)
      else setError(`Not added: ${errorWords(err)}`)
      setSaving(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    void add(false)
  }

  return (
    <form onSubmit={submit} aria-labelledby="add-club-title" className="space-y-4 rounded-xl border bg-card p-4 shadow-sm">
      <h2 id="add-club-title" className="text-lg font-semibold text-ink">Add a club</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="add-club-name">Club name</Label>
          <Input ref={nameBox} id="add-club-name" className="min-h-11" required maxLength={100} value={form.name} onChange={(e) => set('name', e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="add-club-city">City</Label>
          <Input id="add-club-city" className="min-h-11" required maxLength={80} value={form.city} onChange={(e) => set('city', e.target.value)} />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="add-club-region">Region</Label>
          <select id="add-club-region" className="min-h-11 w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm" value={form.region} onChange={(e) => set('region', e.target.value)}>
            {regions.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="add-club-where">Where it meets (optional)</Label>
          <Input id="add-club-where" className="min-h-11" maxLength={ADD_CLUB_MAX.where} value={form.where} onChange={(e) => set('where', e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="add-club-when">When it meets (optional)</Label>
          <Input id="add-club-when" className="min-h-11" maxLength={ADD_CLUB_MAX.when} value={form.when} onChange={(e) => set('when', e.target.value)} />
        </div>
      </div>

      {pinOpen ? (
        <ClubLocationPicker clubName={form.name} latitude={null} longitude={null} waiting={saving} bare={{ inputId: 'add-club-pin', onChange: setPoint }} />
      ) : (
        <Button type="button" variant="outline" className={LINK_BUTTON} onClick={() => setPinOpen(true)}>Add a map pin (optional)</Button>
      )}

      {similar && (
        <div ref={warning} tabIndex={-1} role="alert" className="space-y-2 rounded-lg border-2 border-lca-gold p-3 text-sm text-ink outline-none">
          <p className="font-semibold">Is it already listed?</p>
          <ul className="list-disc space-y-1 pl-5">
            {similar.map((club) => <li key={club.id} className="break-words">{`${club.name}, ${club.city}${club.region ? ` · ${club.region}` : ''}`}</li>)}
          </ul>
          <Button type="button" variant="outline" className={LINK_BUTTON} disabled={saving} onClick={() => { void add(true) }}>Add it anyway</Button>
        </div>
      )}

      {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}

      <div className="flex flex-wrap gap-2">
        {!similar && <Button type="submit" className={`${LINK_BUTTON} ${GOLD}`} disabled={saving}>{saving ? 'Adding…' : 'Add club'}</Button>}
        <Button type="button" variant="outline" className={LINK_BUTTON} onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  )
}
