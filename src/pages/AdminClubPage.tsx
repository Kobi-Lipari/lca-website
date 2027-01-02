// src/pages/AdminClubPage.tsx
import { lazy, Suspense, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Building2, EyeOff, Newspaper, Palette, Trophy, Upload, UserPlus, Users } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  adminAddClubOfficer, adminCreateClubNews, adminDeleteClubNews, adminGetClub, adminGetClubNews, adminRemoveClubOfficer, adminUpdateClub,
  adminUploadClubLogo, type ApiAdminClubOfficer, type ApiAdminClubTournament, type ApiAdminMember, type ApiClubDetail, type ApiClubNews, type ApiClubPlace,
} from '@/lib/api'
import { useAuth } from '@/contexts/auth-context'
import { isViewOnlyAdmin, toolsHomeFor } from '@/areas/admin/roles'
import { REGIONS } from '@/lib/regions'
import { ClubLocationPicker } from '@/areas/clubs/components/ClubLocationPicker'
import { ClubNewsPanel } from '@/areas/clubs/components/ClubNewsPanel' // The News tab's form and list, which a club's page in My region draws too.
import { mayLeavePage } from '@/lib/leaveGuard'
import { ClubPeoplePanel } from '@/areas/clubs/components/ClubPeoplePanel' // The people who run the club (decision 19): the roster's tab with the club pages on, and My region's too.
import { clubTextColor, clubTextOnDark } from '@/areas/clubs/clubColors'
import { resizeImageToFit } from '@/lib/resizeImage'
import { cn } from '@/lib/utils'
import { usePageTitle } from '@/hooks/usePageTitle'
import { LCA } from '@/lib/brand'
import { ViewOnlyFieldset, ViewOnlyNote } from '@/lib/viewOnly'
import { clubPagesOn, keepersOn, regionEventsOn } from '@/areas/clubs/switches'
import { ClubSuggestionsBanner, type OpenSuggestion } from '@/areas/clubs/components/SuggestionRows'
import { useSuggestionFix } from '@/areas/clubs/suggestionRows'
import { formatDate } from '@/lib/format'; import { CancelledTag } from '@/components/CancelledTag'; import { isCancelled } from '@domain/events/cancelled'
// The one club editor, fetched only when the Details tab draws it, with clubKeepers on.
const ClubEditor = lazy(() => import('@/areas/clubs/components/ClubEditor').then((m) => ({ default: m.ClubEditor })))

const goldButtonClass = 'bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90'

type ClubTab = 'details' | 'news' | 'roster' | 'people' | 'tournaments'

export function AdminClubPage() {
  const { id } = useParams<{ id: string }>()
  const { role, member, managedClubs } = useAuth()
  const isAdmin = role === 'lca_admin'
  const toolsHome = toolsHomeFor(role)
  // Regional representatives reach this page through their board seat, not a
  // role, so they come back to their dashboard. Club tournaments stay with
  // admins and the club's own rep for now.
  const backLabel = isAdmin ? 'All clubs' : toolsHome === '/dashboard' ? 'My profile' : toolsHome.startsWith('/admin') ? 'Admin panel' : 'Workspace'
  const showTournaments = isAdmin || isViewOnlyAdmin(role) || role === 'club_rep'
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  // The address's query (the open tab), kept for a move to the club's id's address without loading again on each tab.
  const { search } = useLocation()
  const searchNow = useRef(search)
  useEffect(() => { searchNow.current = search }, [search])

  const [club, setClub] = useState<ApiClubDetail | null>(null)
  const [roster, setRoster] = useState<ApiAdminMember[] | null>([]) // null: the roster is kept back from this person
  const [tournaments, setTournaments] = useState<ApiAdminClubTournament[]>([])
  const [officers, setOfficers] = useState<ApiAdminClubOfficer[]>([])
  const [places, setPlaces] = useState<ApiClubPlace[]>([])
  // The club's open suggestions (WS09 step 28), answered to a keeper of the club only while one is open.
  const [suggestions, setSuggestions] = useState<OpenSuggestion[]>([])
  const [officerForm, setOfficerForm] = useState({ memberId: '', title: '' })
  const [officerBusy, setOfficerBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [newsSaving, setNewsSaving] = useState(false)
  const tabParam = params.get('tab') as ClubTab | null
  const tab: ClubTab = tabParam && ['details', 'news', ...(clubPagesOn() ? ['people'] : ['roster']), 'tournaments'].includes(tabParam) && (tabParam !== 'tournaments' || showTournaments) ? tabParam : 'details' // With the club pages on there is no roster tab (WS09 step 37), and the people who run the club have their own (decision 19).
  const setTab = (next: ClubTab) => (next === 'details' || mayLeavePage()) && setParams(next === 'details' ? {} : { tab: next }, { replace: true })

  const [logoUploading, setLogoUploading] = useState(false)
  const [logoError, setLogoError] = useState<string | null>(null)
  const logoInputRef = useRef<HTMLInputElement>(null)

  const [form, setForm] = useState({
    name: '',
    city: '',
    location: '',
    description: '',
    meetingSchedule: '',
    contactEmail: '',
    color: LCA.gold,
    imageUrl: '',
    region: '',
  })
  const [newsForm, setNewsForm] = useState({ title: '', newsDate: '', excerpt: '' })
  const [reps, setReps] = useState<Array<{ member_id: string; full_name: string }>>([])
  const fix = useSuggestionFix(id ?? '')

  const [news, setNews] = useState<ApiClubNews[]>([])
  const [newsDeletingId, setNewsDeletingId] = useState<string | null>(null)

  usePageTitle(club ? `Manage ${club.name}` : 'Manage Club')

  useEffect(() => {
    if (!id) return
    // Set when the club answered for a page address moves the page to its id's address, where it loads again.
    let moved = false
    async function load() {
      try {
        const [clubData, newsData] = await Promise.all([
          adminGetClub(id!),
          adminGetClubNews(id!).then((list) => ({ list }), (failed: unknown) => ({ failed })),
        ])
        const c = clubData.club
        // With CLUB_KEEPERS_ON set the GET also finds a club by its page address, and every
        // other call here takes the club's id alone, so the page moves to the id's address,
        // in place of this one, before it draws anything.
        if (c.id !== id) {
          moved = true
          navigate({ pathname: `/admin/clubs/${encodeURIComponent(c.id)}`, search: searchNow.current }, { replace: true })
          return
        }
        if ('failed' in newsData) throw newsData.failed
        setClub(c)
        setTournaments(clubData.tournaments ?? [])
        setSuggestions(clubData.openSuggestions ?? [])
        setOfficers(clubData.officers ?? []); setReps(clubData.reps ?? [])
        setPlaces(clubData.places ?? [])
        setForm({
          name: c.name,
          city: c.city,
          location: c.location ?? '',
          description: c.description ?? '',
          meetingSchedule: c.meeting_schedule ?? '',
          contactEmail: c.contact_email ?? '',
          color: c.color ?? LCA.gold,
          imageUrl: c.image_url ?? '',
          region: c.region ?? '',
        })
        setRoster(clubData.rosterKeptBack ? null : clubData.roster ?? [])
        setNews(newsData.list)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load club')
      } finally {
        if (!moved) setLoading(false)
      }
    }
    load()
  }, [id, navigate])

  async function handleSaveClub(e: FormEvent) {
    e.preventDefault()
    if (!id) return
    setSaving(true)
    setError(null)
    try {
      const updated = await adminUpdateClub(id, {
        name: form.name,
        city: form.city,
        location: form.location || null,
        description: form.description || null,
        meetingSchedule: form.meetingSchedule || null,
        contactEmail: form.contactEmail || null,
        color: form.color || null,
        // Name and region are admin-only server-side; reps send them
        // unchanged, which the server accepts.
        region: form.region || null,
      })
      setClub(updated)
      await fix.saved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save club')
    } finally {
      setSaving(false)
    }
  }

  async function handleAddOfficer(e: FormEvent) {
    e.preventDefault()
    if (!id || !officerForm.memberId || !officerForm.title.trim()) return
    setOfficerBusy(true)
    setError(null)
    try {
      setOfficers(await adminAddClubOfficer(id, { memberId: officerForm.memberId, title: officerForm.title.trim() }))
      setOfficerForm({ memberId: '', title: '' })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add officer')
    } finally {
      setOfficerBusy(false)
    }
  }

  async function handleRemoveOfficer(officer: ApiAdminClubOfficer) {
    if (!id) return
    if (!confirm(`Remove ${officer.full_name} as ${officer.role}?`)) return
    setOfficerBusy(true)
    setError(null)
    try {
      await adminRemoveClubOfficer(id, officer.id)
      setOfficers((prev) => prev.filter((o) => o.id !== officer.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove officer')
    } finally {
      setOfficerBusy(false)
    }
  }

  async function handleLogoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // lets the same file be re-selected later if needed
    if (!file || !id) return
    if (!file.type.startsWith('image/')) {
      setLogoError('Please choose an image file')
      return
    }
    setLogoUploading(true)
    setLogoError(null)
    try {
      // 400×220 matches the recommended size the old text-field hint used —
      // now enforced automatically instead of trusted to whoever uploads.
      const blob = await resizeImageToFit(file, 320, 320)
      const { imageUrl } = await adminUploadClubLogo(id, blob)
      setForm((p) => ({ ...p, imageUrl }))
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Failed to upload image')
    } finally {
      setLogoUploading(false)
    }
  }

  async function handleDeleteNews(item: ApiClubNews) {
    if (!id) return
    if (!confirm(`Delete "${item.title}"? This cannot be undone.`)) return
    setNewsDeletingId(item.id)
    setError(null)
    try {
      await adminDeleteClubNews(id, item.id)
      setNews((prev) => prev.filter((n) => n.id !== item.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete news')
    } finally {
      setNewsDeletingId(null)
    }
  }

  async function handlePostNews(e: FormEvent) {
    e.preventDefault()
    if (!id) return
    setNewsSaving(true)
    setError(null)
    try {
      await adminCreateClubNews(id, newsForm)
      setNewsForm({ title: '', newsDate: '', excerpt: '' })
      setNews(await adminGetClubNews(id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post news')
    } finally {
      setNewsSaving(false)
    }
  }

  if (loading) return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
      <p className="text-muted-foreground">Loading club…</p>
    </div>
  )

  if (!club) return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 text-center">
      <p className="text-destructive">{error ?? 'Club not found'}</p>
      <Button asChild className="mt-4" variant="outline">
        <Link to={toolsHome}>Back</Link>
      </Button>
    </div>
  )

  const color = form.color || LCA.gold

  const tabs: { id: ClubTab; label: string; icon: typeof Users }[] = [
    { id: 'details',     label: 'Club details',  icon: Building2  },
    { id: 'news',        label: 'News',           icon: Newspaper  },
    ...(clubPagesOn() ? [{ id: 'people' as const, label: 'People who run the club', icon: Users }] : [{ id: 'roster' as const, label: roster === null ? 'Roster & officers' : `Roster & officers (${roster.length})`, icon: Users }]),
    ...(showTournaments ? [{ id: 'tournaments' as const, label: 'Tournaments', icon: Trophy }] : []),
  ]

  return (
    <div>
      {/* ── Hero ── */}
      {/* data-ground="dark": the navy is an inline style here, not a navy
          class, so this marker is what gives the back link and the tabs the
          gold focus ring under the new look. */}
      <section
        className="border-b-[3px] text-white"
        style={{ backgroundColor: LCA.navy, borderBottomColor: color }}
        data-ground="dark"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8">
          <Link
            to={isAdmin ? '/admin/clubs' : toolsHome}
            className="inline-flex items-center gap-1.5 text-sm text-white/55 transition-colors hover:text-lca-gold"
          >
            <ArrowLeft className="size-3.5" /> {backLabel}
          </Link>
          <div className="mt-4 flex items-center gap-3">
            <div
              className="flex size-9 flex-shrink-0 items-center justify-center rounded-lg"
              style={{ backgroundColor: color }}
            >
              <Building2 className="size-5 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold sm:text-3xl">Manage {club.name}</h1>
              <p className="mt-0.5 text-sm text-white/55">{club.city}, LA</p>
            </div>
          </div>

          {/* Tab bar */}
          <div className="mt-5 flex gap-1 overflow-x-auto border-t border-white/10 pt-1">
            {tabs.map(({ id: tid, label, icon: Icon }) => (
              <button
                key={tid}
                type="button"
                onClick={() => setTab(tid)}
                className={cn(
                  'flex flex-shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors',
                  tab === tid
                    ? 'border-lca-gold text-lca-gold'
                    : 'border-transparent text-white/45 hover:text-white/70',
                )}
              >
                <Icon className="size-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ── Body ── */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-8">
        {error && (
          <p role="alert" className="sticky top-[var(--header-h,0px)] z-20 mb-6 rounded-lg border border-destructive/30 bg-[var(--calm-page,var(--ground))] px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}

        {/* A visitor's suggestions, for a keeper of the club, while any is open (WS09 step 28); with none it draws nothing. */}
        <ClubSuggestionsBanner
          key={club.id} suggestions={suggestions} clubId={club.id} clubName={club.name} fix={fix}
          onApplied={() => setTab('details')}
          className="mb-6"
        />

        {/* ── Details tab ── */}
        <ViewOnlyNote />
        {tab === 'details' && !keepersOn() && (
          <ViewOnlyFieldset>
          <form onSubmit={handleSaveClub} className="space-y-6">
            <div className="rounded-xl border bg-card p-6 shadow-sm">
              <h2 className="mb-4 text-base font-semibold text-ink">Basic information</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="name">Club name</Label>
                  <Input id="name" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} required disabled={!isAdmin} />
                  {!isAdmin && <p className="text-xs text-muted-foreground">Contact an LCA admin to rename your club.</p>}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="city">City</Label>
                  <Input id="city" value={form.city} onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))} required />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="location">Meeting location</Label>
                  <Input id="location" placeholder="e.g. Alexandria Public Library, Room B" value={form.location} onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="description">Description</Label>
                  <textarea
                    id="description"
                    className="min-h-[90px] w-full rounded-md border bg-background px-3 py-2 text-sm"
                    placeholder="A brief description shown on the club's public page…"
                    value={form.description}
                    onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="schedule">Meeting schedule</Label>
                  <Input id="schedule" placeholder="e.g. Tuesdays 6:00 PM" value={form.meetingSchedule} onChange={(e) => setForm((p) => ({ ...p, meetingSchedule: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="email">Contact email</Label>
                  <Input id="email" type="email" value={form.contactEmail} onChange={(e) => setForm((p) => ({ ...p, contactEmail: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="region">Region</Label>
                  <select
                    id="region"
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm disabled:opacity-60"
                    disabled={!isAdmin}
                    value={form.region}
                    onChange={(e) => setForm((p) => ({ ...p, region: e.target.value }))}
                  >
                    <option value="">Select a region…</option>
                    {REGIONS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Club color */}
            <div className="rounded-xl border bg-card p-6 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <Palette className="size-4 text-muted-foreground" />
                <h2 className="text-base font-semibold text-ink">Club color</h2>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="color"
                  value={form.color}
                  onChange={(e) => setForm((p) => ({ ...p, color: e.target.value }))}
                  className="h-10 w-10 cursor-pointer rounded-md border border-border bg-transparent p-0.5"
                />
                <Input
                  value={form.color}
                  onChange={(e) => setForm((p) => ({ ...p, color: e.target.value }))}
                  placeholder="#c8a94a"
                  className="w-32 font-mono text-sm"
                  maxLength={7}
                />
                <div
                  className={cn('flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium', clubTextOnDark(color))}
                  style={{
                    backgroundColor: `${color}15`,
                    borderColor: `${color}40`,
                    // The words as the club's page draws them (clubTextColor, clubTextOnDark).
                    color: clubTextColor(color),
                  }}
                >
                  <div className="size-3 rounded-full" style={{ backgroundColor: color }} />
                  {form.name || 'Club name'}
                </div>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Appears as a tint on tournament cards and the club carousel. LCA gold is the default.
              </p>
            </div>

            {/* Club image */}
            <div className="rounded-xl border bg-card p-6 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <Upload className="size-4 text-muted-foreground" />
                <h2 className="text-base font-semibold text-ink">Club image</h2>
              </div>
              <p className="mb-3 text-sm text-muted-foreground">
                Upload a logo or promotional photo. This appears at the top of your club's card in the carousel and in the hero of your club detail page. It's automatically resized to fit. Nothing gets cropped, and there's no need to prepare an exact size yourself.
              </p>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleLogoChange}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => logoInputRef.current?.click()}
                disabled={logoUploading}
              >
                {logoUploading ? 'Uploading…' : 'Choose image'}
              </Button>
              {logoError && <p className="mt-2 text-xs text-destructive">{logoError}</p>}
              {form.imageUrl && (
                <div className="mt-3 overflow-hidden rounded-lg border" style={{ maxWidth: 260 }}>
                  <img
                    src={form.imageUrl}
                    alt="Club image preview"
                    className="h-32 w-full bg-white object-contain p-2"
                    onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
                  />
                </div>
              )}
            </div>

            <Button type="submit" className={goldButtonClass} disabled={saving}>
              {saving ? 'Saving…' : 'Save club'}
            </Button>

            <div className="pt-2">
              <Button asChild variant="outline">
                <Link to={`/clubs/${id}`}>View public club page</Link>
              </Button>
            </div>
          </form>
          <div className="mt-6">
            <ClubLocationPicker
              clubName={club.name}
              latitude={club.latitude}
              longitude={club.longitude}
              disabled={isViewOnlyAdmin(role)}
              onSave={async (location) => {
                const updated = await adminUpdateClub(club.id, { mapLocation: location })
                setClub(updated)
              }}
            />
          </div>
          </ViewOnlyFieldset>
        )}
        {/*
          The editor shuts its own fields and Save for an observer and leaves its Help marks open to them.
          Its words say "your" only to the club's own rep, whom this page lets in at the club's
          id as before; an LCA admin, an observer and a region's representative read "the club's".
        */}
        {tab === 'details' && keepersOn() && (
          <Suspense fallback={<p className="text-muted-foreground">Loading the editor…</p>}>
            <ClubEditor
              club={club}
              places={places}
              own={role === 'club_rep' && !!member?.club_id && member.club_id === club.id}
              isAdmin={isAdmin}
              showAdminFields={isAdmin || isViewOnlyAdmin(role)} canRename={!isViewOnlyAdmin(role) && managedClubs.some((c) => c.id === club.id)}
              viewOnly={isViewOnlyAdmin(role)}
              onPublished={() => { void fix.saved() }} onSaved={(saved, savedPlaces) => {
                setClub(saved)
                setPlaces(savedPlaces)
                // The header's band follows a colour the editor saved.
                setForm((p) => ({ ...p, color: saved.color ?? LCA.gold, imageUrl: saved.image_url ?? '' }))
              }}
            />
          </Suspense>
        )}

        {/* ── News tab ── */}
        {tab === 'news' && (
          <ViewOnlyFieldset>
            {/*
              Posted news was once invisible here — the tab offered only a form; each post now shows, with its last day to show.
            */}
            <ClubNewsPanel
              news={news}
              newsForm={newsForm}
              setNewsForm={setNewsForm}
              newsSaving={newsSaving}
              newsDeletingId={newsDeletingId}
              handleDeleteNews={handleDeleteNews}
              handlePostNews={handlePostNews}
              clubId={club.id}
              onActiveUntilSaved={(saved) => setNews((prev) => prev.map((n) => (n.id === saved.id ? saved : n)))}
            />
          </ViewOnlyFieldset>
        )}

        {/* ── Roster & officers tab, for a person a regional seat alone admits ── */}
        {/* The server keeps the roster and the officers' emails from them, and
            they add and remove no officer, so the tab says so in words in
            place of an empty roster, and lists the officers by name and role. */}
        {!clubPagesOn() && tab === 'roster' && roster === null && (
          <div className="space-y-6">
            <div className="rounded-xl border bg-card p-6 shadow-sm">
              <div className="mb-1 flex items-center gap-2">
                <EyeOff className="size-5 text-muted-foreground" />
                <h2 className="text-base font-semibold text-ink">Club roster</h2>
              </div>
              <p className="text-sm text-muted-foreground">
                {'A club\'s roster is kept for LCA admins and the club\'s own rep. To add or remove an officer, ask an LCA admin or the club\'s own rep.'}
              </p>
            </div>

            <div className="rounded-xl border bg-card p-6 shadow-sm">
              <div className="mb-1 flex items-center gap-2">
                <Users className="size-5 text-muted-foreground" />
                <h2 className="text-base font-semibold text-ink">Officers</h2>
              </div>
              <p className="mb-4 text-sm text-muted-foreground">
                {'Listed on the club\'s public page by name and role.'}
              </p>
              {officers.length > 0 ? (
                <ul className="divide-y rounded-lg border">
                  {officers.map((o) => (
                    <li key={o.id} className="px-3 py-2.5">
                      <p className="text-sm font-medium">{o.full_name} <span className="font-normal text-muted-foreground">· {o.role}</span></p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No officers are listed for this club.</p>
              )}
            </div>
          </div>
        )}

        {/* ── Roster & officers tab ── */}
        {!clubPagesOn() && tab === 'roster' && roster !== null && (
          <ViewOnlyFieldset>
          <div className="space-y-6">
            <div className="rounded-xl border bg-card p-6 shadow-sm">
              <div className="mb-1 flex items-center gap-2">
                <UserPlus className="size-5 text-gold-ink" />
                <h2 className="text-base font-semibold text-ink">Officers · {officers.length}</h2>
              </div>
              <p className="mb-4 text-sm text-muted-foreground">
                Listed on your public club page with their name and email, so visitors know who to contact.
              </p>
              {officers.length > 0 && (
                <ul className="mb-4 divide-y rounded-lg border">
                  {officers.map((o) => (
                    <li key={o.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{o.full_name} <span className="font-normal text-muted-foreground">· {o.role}</span></p>
                        <p className="truncate text-xs text-muted-foreground">{o.email}</p>
                      </div>
                      <button type="button" disabled={officerBusy} onClick={() => handleRemoveOfficer(o)}
                        className="flex-shrink-0 text-xs text-muted-foreground hover:text-destructive disabled:opacity-50">
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {roster.length === 0 ? (
                <p className="text-sm text-muted-foreground">Officers are chosen from the roster, which is empty right now.</p>
              ) : (
                <form onSubmit={handleAddOfficer} className="grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end">
                  <div className="space-y-1.5">
                    <Label htmlFor="officer-member">Member</Label>
                    <select id="officer-member" className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      value={officerForm.memberId} onChange={(e) => setOfficerForm((p) => ({ ...p, memberId: e.target.value }))}>
                      <option value="">Choose from roster…</option>
                      {roster.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="officer-title">Title</Label>
                    <Input id="officer-title" list="officer-titles" placeholder="e.g. President" maxLength={60}
                      value={officerForm.title} onChange={(e) => setOfficerForm((p) => ({ ...p, title: e.target.value }))} />
                    <datalist id="officer-titles">
                      {['President', 'Vice President', 'Secretary', 'Treasurer', 'Club Director', 'Scholastic Coordinator'].map((t) => <option key={t} value={t} />)}
                    </datalist>
                  </div>
                  <Button type="submit" className={goldButtonClass} disabled={officerBusy || !officerForm.memberId || !officerForm.title.trim()}>
                    Add officer
                  </Button>
                </form>
              )}
            </div>

            <div className="rounded-xl border bg-card p-6 shadow-sm">
              <div className="mb-1 flex items-center gap-2">
                <Users className="size-5 text-gold-ink" />
                <h2 className="text-base font-semibold text-ink">Club roster · {roster.length} members</h2>
              </div>
              <p className="mb-4 text-sm text-muted-foreground">
                {isAdmin
                  ? 'Members are added to a club from Members in the admin panel.'
                  : 'To add someone to your roster, ask an LCA admin to assign them to your club.'}
              </p>
              {roster.length === 0 ? (
                <p className="text-sm text-muted-foreground">No members assigned to this club yet.</p>
              ) : (
                <ul className="divide-y">
                  {roster.map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{m.full_name}</p>
                        <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                      </div>
                      <div className="flex flex-shrink-0 items-center gap-3">
                        <span className={cn('rounded-full px-2 py-0.5 text-xs capitalize',
                          m.membership_status === 'active' ? 'bg-ok-100 text-ok' : 'bg-muted text-muted-foreground')}>
                          {m.membership_status}
                        </span>
                        {m.uscf_rating != null && (
                          <span className="w-12 text-right font-mono text-sm text-muted-foreground">{m.uscf_rating}</span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          </ViewOnlyFieldset>
        )}

        {/* ── Tournaments tab (includes hidden drafts, except for a person a
            regional seat alone admits, roster === null, whom the server
            answers the published ones only) ── */}
        {tab === 'tournaments' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy className="size-5 text-gold-ink" />
                <h2 className="text-base font-semibold text-ink">Club tournaments</h2>
              </div>
              <Button asChild size="sm" className={goldButtonClass}>
                <Link to={toolsHomeFor(role, 'tournaments')}>New tournament</Link>
              </Button>
            </div>

            {/* With regionEvents on, for an LCA admin: the club's events that wait for LCA approval, with Approve and publish and Ask for changes. */}
            {regionEventsOn() && isAdmin && (
              <Suspense fallback={null}>
                <ClubWaitingEvents
                  clubId={club.id}
                  onMoved={(tournamentId, answer) => setTournaments((now) => now.map((t) => (t.id === tournamentId
                    ? { ...t, needs_lca_approval: answer.needs_lca_approval, approval_requested_at: answer.approval_requested_at, approved_at: answer.approved_at, ...(answer.approved_at ? { is_visible: 1 } : {}) }
                    : t)))}
                />
              </Suspense>
            )}

            {tournaments.length === 0 ? (
              <div className="rounded-xl border border-dashed px-6 py-10 text-center">
                <Trophy className="mx-auto mb-3 size-8 text-muted-foreground" />
                <p className="font-medium text-ink">No tournaments yet</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {roster === null
                    ? <KeptBackEmptyWords club={club} />
                    : `Tournaments you create for ${club.name} will show up here, including drafts.`}
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {tournaments.map((t) => (
                  <li
                    key={t.id}
                    className="flex items-center justify-between gap-3 rounded-xl border bg-card p-4 shadow-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">{t.name}</p>
                      <p className="flex flex-wrap items-center gap-2 text-sm capitalize text-muted-foreground">
                        <span className="normal-case">{formatDate(t.date, { year: true })}</span>{isCancelled(t.cancelled_at) ? <> <CancelledTag /></> : <> · {t.status}</>}
                        {t.is_visible === 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs normal-case">
                            <EyeOff className="size-3" /> Draft
                          </span>
                        )}
                      </p>
                    </div>
                    <Button asChild size="sm" variant="outline" className="min-h-11">
                      <Link to={`/admin/tournaments/${t.id}`}>Manage</Link>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* ── People who run the club tab, with the club pages on (decision 19): every keeper adds and removes; an observer reads ── */}
        {clubPagesOn() && tab === 'people' && (
          <ViewOnlyFieldset>
            <ClubPeoplePanel clubId={club.id} people={officers} reps={reps} onChange={setOfficers} viewOnly={isViewOnlyAdmin(role)} />
          </ViewOnlyFieldset>
        )}
      </section>
    </div>
  )
}

// The club's events that wait for LCA approval (WS09 step 19), fetched only when the Tournaments tab draws them with
// regionEvents on for an LCA admin. Declared here, below the page, so the lines above keep their places.
const ClubWaitingEvents = lazy(() => import('@/areas/clubs/components/ClubWaitingEvents').then((m) => ({ default: m.ClubWaitingEvents })))

/**
 * The empty Tournaments tab's words for a person the club's roster is kept back from. With regionEvents off they are
 * today's, drawn at once with no read. With it on the club's answer is read once more: when it carries eventRights
 * (REGION_EVENTS_ON set on the server) the person gets the club's drafts too, so the sentence that drafts stay with LCA
 * admins and the club's own rep is left out, and until the answer comes it is not said; without eventRights, or when
 * the read fails, the words are today's. Declared below the page, so the lines above keep their places.
 */
function KeptBackEmptyWords({ club }: { club: Pick<ApiClubDetail, 'id' | 'name'> }) {
  const on = regionEventsOn()
  const [rights, setRights] = useState<boolean | null>(on ? null : false)
  useEffect(() => {
    if (!on) return
    let cancelled = false
    adminGetClub(club.id).then(
      (data) => { if (!cancelled) setRights(!!data.eventRights) },
      () => { if (!cancelled) setRights(false) },
    )
    return () => { cancelled = true }
  }, [on, club.id])
  return rights === false
    ? `Published tournaments of ${club.name} show up here. Drafts stay with LCA admins and the club's own rep.`
    : `Published tournaments of ${club.name} show up here.`
}
