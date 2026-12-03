// src/areas/membership/components/UscfSearchInput.tsx
import { useState, useEffect, useEffectEvent, useRef } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Loader2, AlertCircle, Search, CheckCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { FEATURES } from '@/lib/features'

export interface UscfPlayerResult {
  uscfId: string
  fullName: string
  firstName: string
  lastName: string
  rating: number | null
  ratingType: string | null
  isProvisional: boolean
  expirationDate: string | null
  state: string | null
  status: string | null
}

/** Shapes returned by /api/uscf/lookup and /api/uscf/search. */
interface LookupResponse {
  upstreamUnavailable?: boolean
  player: UscfPlayerResult | null
}
interface SearchResponse {
  upstreamUnavailable?: boolean
  players?: UscfPlayerResult[]
}

interface Props {
  onSelect: (player: UscfPlayerResult | null) => void
  /** Fired when US Chess itself is unreachable, so the parent can degrade. */
  onUpstreamUnavailable?: () => void
  onIdInput?: (hasInput: boolean) => void
  /**
   * The raw contents of the ID box, on every keystroke. A parent that saves
   * a profile needs this as well as onSelect: someone can type a perfectly
   * good ID that US Chess cannot confirm right now, and clearing the box is
   * an edit too — neither reaches onSelect.
   */
  onIdChange?: (id: string) => void
  initialUscfId?: string
  className?: string
  /**
   * Set: every word the box shows says "US Chess", never "USCF", and the count of matches has no dash. "Finish your
   * profile" sets it (memberImport); other pages keep their words until they are changed on their own.
   */
  usChessWords?: boolean
}

type SearchMode = 'id' | 'name'
type Status = 'idle' | 'loading' | 'found' | 'not_found' | 'upstream_down' | 'selected'

function PlayerCard({
  player,
  onSelect,
  selected,
}: {
  player: UscfPlayerResult
  onSelect: (p: UscfPlayerResult) => void
  selected?: boolean
}) {
  const isExpired =
    player.expirationDate
      ? new Date(player.expirationDate) < new Date()
      : false

  return (
    <button
      type="button"
      onClick={() => onSelect(player)}
      className={cn(
        'w-full text-left px-4 py-3 border rounded-lg transition-colors',
        selected
          ? 'border-ink bg-ink/5'
          : 'border-border hover:border-ink/40 hover:bg-muted/40',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-medium text-sm">{player.fullName}</span>
            {selected && (
              <CheckCircle className="h-3.5 w-3.5 text-ok-green-600 shrink-0" />
            )}
          </div>
          <div className="flex items-center gap-3 mt-1 flex-wrap">
            <span className="text-xs text-muted-foreground font-mono">
              #{player.uscfId}
            </span>
            {player.state && (
              <span className="text-xs text-muted-foreground">
                {player.state}
              </span>
            )}
            {player.expirationDate && (
              <span
                className={cn(
                  'text-xs',
                  isExpired ? 'text-destructive' : 'text-muted-foreground',
                )}
              >
                Exp: {player.expirationDate}
              </span>
            )}
          </div>
        </div>
        <div className="shrink-0 text-right">
          {player.rating ? (
            <div>
              <span className="text-sm font-medium">{player.rating}</span>
              {player.isProvisional && (
                <span className="text-xs text-muted-foreground ml-1">P</span>
              )}
              {player.ratingType && (
                <div className="text-xs text-muted-foreground">
                  {player.ratingType}
                </div>
              )}
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">Unrated</span>
          )}
          {player.status && (
            <Badge
              variant="secondary"
              className={cn(
                'text-xs mt-1',
                player.status === 'Active'
                  ? 'bg-ok-green-100 text-ok-green-800'
                  : 'bg-bad-100 text-bad-800',
              )}
            >
              {player.status}
            </Badge>
          )}
        </div>
      </div>
    </button>
  )
}

export default function UscfSearchInput({
  onSelect,
  onUpstreamUnavailable,
  onIdInput,
  onIdChange,
  initialUscfId,
  className,
  usChessWords = false,
}: Props) {
  /** The name of the rating body in the box's words. */
  const body = usChessWords ? 'US Chess' : 'USCF'
  // Name search by default: hardly anyone knows their USCF ID by heart.
  // Someone who already has one on file starts on the ID tab instead, so
  // the value they came to edit is the one they are shown.
  const [mode, setMode] = useState<SearchMode>(initialUscfId ? 'id' : 'name')
  const [idInput, setIdInput] = useState(initialUscfId ?? '')
  const [lastNameInput, setLastNameInput] = useState('')
  const [firstNameInput, setFirstNameInput] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [results, setResults] = useState<UscfPlayerResult[]>([])
  const [selectedPlayer, setSelectedPlayer] = useState<UscfPlayerResult | null>(null)
  const [errorMsg, setErrorMsg] = useState('')
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const reset = () => {
    setStatus('idle')
    setResults([])
    setErrorMsg('')
  }

  // The parent's callbacks, read when a lookup answers, so the lookup runs again only when the ID or the tab changes.
  const selected = useEffectEvent((player: UscfPlayerResult) => onSelect(player))
  const upstreamDown = useEffectEvent(() => onUpstreamUnavailable?.())

  // ID lookup — debounced
  useEffect(() => {
    if (mode !== 'id') return
    const id = idInput.trim()
    // Clearing is handled by the change handler, where the typing actually
    // happens; here we only decline to look anything up.
    if (!id || !/^\d{4,}$/.test(id)) return

    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(async () => {
      setStatus('loading')
      setResults([])
      try {
        const res = await fetch(`/api/uscf/lookup?id=${encodeURIComponent(id)}`)
        const data = (await res.json()) as LookupResponse
        if (data.upstreamUnavailable) {
          setStatus('upstream_down')
          upstreamDown()
          return
        }
        if (data.player) {
          setResults([data.player])
          setSelectedPlayer(data.player)
          setStatus('selected')
          selected(data.player)
        } else {
          setStatus('not_found')
        }
      } catch {
        setStatus('upstream_down')
        upstreamDown()
      }
    }, 600)

    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [idInput, mode])

  const handleNameSearch = async () => {
    const last = lastNameInput.trim()
    if (last.length < 2) {
      setErrorMsg('Enter at least 2 characters for last name')
      return
    }
    setStatus('loading')
    setResults([])
    setErrorMsg('')
    try {
      const params = new URLSearchParams({ lastName: last })
      if (firstNameInput.trim()) params.set('firstName', firstNameInput.trim())
      const res = await fetch(`/api/uscf/search?${params}`)
      const data = (await res.json()) as SearchResponse
      if (data.upstreamUnavailable) {
        setStatus('upstream_down')
        onUpstreamUnavailable?.()
        return
      }
      const players = data.players ?? []
      if (players.length > 0) {
        setResults(players)
        setStatus('found')
      } else {
        setStatus('not_found')
      }
    } catch {
      setStatus('upstream_down')
      onUpstreamUnavailable?.()
    }
  }

  const handleSelect = (player: UscfPlayerResult) => {
    setSelectedPlayer(player)
    setStatus('selected')
    onSelect(player)
  }

  const handleClear = () => {
    setSelectedPlayer(null)
    setIdInput('')
    onSelect(null)
    onIdInput?.(false)
    onIdChange?.('')
    reset()
  }

  const handleNotifySupport = async () => {
    try {
      await fetch('/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: `${body} lookup unavailable`,
          body: `The ${body} lookup service appears to be down. I was unable to look up my ${body} ID during registration.`,
          name: 'Member',
          email: 'unknown@unknown.com',
        }),
      })
    } catch {
      // Best effort: filing the ticket is a courtesy, and failing to file one
      // must not stop the person finishing what they were doing.
    }
    alert(
      `The LCA support team has been notified. You can continue without a ${body} ID for now.`,
    )
  }

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex items-center justify-between">
        <Label>
          {body} ID{' '}
          <span className="text-muted-foreground text-xs font-normal">
            (optional)
          </span>
        </Label>
        <div className="flex gap-1 text-xs">
          <button
            type="button"
            onClick={() => { setMode('id'); reset() }}
            aria-pressed={mode === 'id'}
            className={cn(
              'px-2 py-1 rounded transition-colors',
              mode === 'id'
                ? 'bg-brand-navy text-white'
                : 'text-muted-foreground hover:text-foreground',
              // With memberImport on, the choice made is underlined too, so it shows by more than colour.
              FEATURES.memberImport && mode === 'id' && 'underline underline-offset-4',
            )}
          >
            By ID
          </button>
          <button
            type="button"
            onClick={() => { setMode('name'); reset() }}
            aria-pressed={mode === 'name'}
            className={cn(
              'px-2 py-1 rounded transition-colors',
              mode === 'name'
                ? 'bg-brand-navy text-white'
                : 'text-muted-foreground hover:text-foreground',
              // With memberImport on, the choice made is underlined too, so it shows by more than colour.
              FEATURES.memberImport && mode === 'name' && 'underline underline-offset-4',
            )}
          >
            By name
          </button>
        </div>
      </div>

      {/* ID mode */}
      {mode === 'id' && (
        <div className="relative">
          <Input
            placeholder={`Enter your 8-digit ${body} ID…`}
            aria-label={`${body} ID`}
            value={idInput}
            onChange={(e) => {
              const next = e.target.value
              setIdInput(next)
              setSelectedPlayer(null)
              onIdInput?.(next.trim().length > 0)
              onIdChange?.(next)
              // Drop a stale result the moment the id stops being a plausible
              // one, rather than leaving a green confirmation under a field
              // that no longer matches it.
              if (!/^\d{4,}$/.test(next.trim())) reset()
            }}
            className={cn(
              status === 'selected' && 'border-ok-green-500',
              status === 'not_found' && 'border-destructive',
            )}
          />
          {status === 'loading' && (
            <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
          )}
        </div>
      )}

      {/* Name mode */}
      {mode === 'name' && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <Input
              placeholder="Last name *"
              aria-label="Last name"
              value={lastNameInput}
              onChange={(e) => { setLastNameInput(e.target.value); reset() }}
            />
            <Input
              placeholder="First name (optional)"
              aria-label="First name (optional)"
              value={firstNameInput}
              onChange={(e) => { setFirstNameInput(e.target.value); reset() }}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full"
            onClick={handleNameSearch}
            disabled={status === 'loading' || lastNameInput.trim().length < 2}
          >
            {status === 'loading' ? (
              <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Searching…</>
            ) : (
              <><Search className="h-4 w-4 mr-2" />Search {body}</>
            )}
          </Button>
          {errorMsg && (
            <p className="text-xs text-destructive">{errorMsg}</p>
          )}
        </div>
      )}

      {/* Scraper down */}
      {status === 'upstream_down' && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 space-y-2">
          <div className="flex items-center gap-2 text-destructive text-sm">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>The {body} lookup service is currently unavailable.</span>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="w-full text-xs"
            onClick={handleNotifySupport}
          >
            Notify LCA Support
          </Button>
          <p className="text-xs text-muted-foreground">
            You can continue without a {body} ID and add it later from your
            profile.
          </p>
        </div>
      )}

      {/* Not found */}
      {status === 'not_found' && (
        <p className="text-xs text-destructive flex items-center gap-1">
          <AlertCircle className="h-3.5 w-3.5" />
          No matching {body} records found. Double-check your ID or try searching
          by name.
        </p>
      )}

      {/* Results list */}
      {status === 'found' && results.length > 0 && (
        <div className="space-y-2">
          {results.length > 1 && (
            <p className="text-xs text-muted-foreground">
              {usChessWords ? `${results.length} matches. Select yours:` : `${results.length} matches \u2014 select yours:`}
            </p>
          )}
          {results.map((p) => (
            <PlayerCard
              key={p.uscfId}
              player={p}
              onSelect={handleSelect}
              selected={selectedPlayer?.uscfId === p.uscfId}
            />
          ))}
        </div>
      )}

      {/* Selected confirmation */}
      {status === 'selected' && selectedPlayer && (
        <div className="rounded-lg border border-ok-green-200 bg-ok-green-50 p-3">
          <div className="flex items-center gap-2 text-ok-green-800 text-sm font-medium">
            <CheckCircle className="h-4 w-4" />
            {selectedPlayer.fullName}{' '}
            <span className="font-mono text-xs">#{selectedPlayer.uscfId}</span>
            {selectedPlayer.rating && (
              <span className="font-normal text-ok-green-700">
                · {selectedPlayer.rating}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleClear}
            className="text-xs text-ok-green-700 underline mt-1"
          >
            Change
          </button>
        </div>
      )}
    </div>
  )
}