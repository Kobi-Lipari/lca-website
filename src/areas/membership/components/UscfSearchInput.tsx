// src/areas/membership/components/UscfSearchInput.tsx
import { useId, useState, useEffect, useEffectEvent, useRef, type KeyboardEvent } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Loader2, AlertCircle, Search, CheckCircle, Check } from 'lucide-react'
import { ACTION_SIZE } from '@/lib/brand'
import { cn } from '@/lib/utils'
import { formatDate } from '@/lib/format'

/** A whole US Chess ID: 8 digits, as the server's lookup asks (functions/api/uscf/lookup.ts). */
const FULL_ID = /^\d{8}$/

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
  /** The name the form around the box already holds: it fills the name search until the person types in those boxes. */
  suggestedFirstName?: string
  suggestedLastName?: string
  className?: string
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
                Expires {formatDate(player.expirationDate, { year: true })}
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
  suggestedFirstName = '',
  suggestedLastName = '',
  className,
}: Props) {
  // Name search by default: hardly anyone knows their USCF ID by heart.
  // Someone who already has one on file starts on the ID tab instead, so
  // the value they came to edit is the one they are shown.
  const [mode, setMode] = useState<SearchMode>(initialUscfId ? 'id' : 'name')
  const [idInput, setIdInput] = useState(initialUscfId ?? '')
  // Null until the person types in the box; the suggested name shows until then.
  const [lastNameTyped, setLastNameInput] = useState<string | null>(null)
  const [firstNameTyped, setFirstNameInput] = useState<string | null>(null)
  const lastNameInput = lastNameTyped ?? suggestedLastName
  const firstNameInput = firstNameTyped ?? suggestedFirstName
  const [status, setStatus] = useState<Status>('idle')
  const [results, setResults] = useState<UscfPlayerResult[]>([])
  const [selectedPlayer, setSelectedPlayer] = useState<UscfPlayerResult | null>(null)
  const [errorMsg, setErrorMsg] = useState('')
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const ids = { id: useId(), last: useId(), first: useId() }

  const reset = () => {
    setStatus('idle')
    setResults([])
    setErrorMsg('')
  }

  // The parent's callbacks, read when a lookup answers, so the lookup runs again only when the ID or the tab changes.
  const selected = useEffectEvent((player: UscfPlayerResult) => onSelect(player))
  const upstreamDown = useEffectEvent(() => onUpstreamUnavailable?.())
  // The box says "you can continue without a US Chess ID", so the form around it is told no ID is waiting to be found.
  const lookupDown = useEffectEvent(() => {
    onIdInput?.(false)
    upstreamDown()
  })

  // ID lookup — debounced
  useEffect(() => {
    if (mode !== 'id') return
    const id = idInput.trim()
    // Clearing is handled by the change handler, where the typing actually
    // happens; here we only decline to look anything up.
    // A US Chess ID is 8 digits, and the server looks up nothing shorter: asking at 4 said "no matching records"
    // while the person was still typing.
    if (!id || !FULL_ID.test(id)) return

    // An answer for an ID the box no longer holds is dropped.
    let stale = false
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(async () => {
      setStatus('loading')
      setResults([])
      try {
        const res = await fetch(`/api/uscf/lookup?id=${encodeURIComponent(id)}`)
        const data = (await res.json().catch(() => ({}))) as LookupResponse
        if (stale) return
        // Too many lookups, or a fault: the lookup could not be done, which is not the same as no such player.
        if (data.upstreamUnavailable || (!res.ok && res.status !== 400 && res.status !== 404)) {
          setStatus('upstream_down')
          lookupDown()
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
        if (stale) return
        setStatus('upstream_down')
        lookupDown()
      }
    }, 600)

    return () => {
      stale = true
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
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

  /** Enter in a name box searches; it never sends the form the box sits in. */
  const searchOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    if (status !== 'loading' && lastNameInput.trim().length >= 2) void handleNameSearch()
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
          subject: 'US Chess lookup unavailable',
          body: 'The US Chess lookup service appears to be down. I was unable to look up my US Chess ID during registration.',
          name: 'Member',
          email: 'unknown@unknown.com',
        }),
      })
    } catch {
      // Best effort: filing the ticket is a courtesy, and failing to file one
      // must not stop the person finishing what they were doing.
    }
    alert(
      'The LCA support team has been notified. You can continue without a US Chess ID for now.',
    )
  }

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* The words name the ID box while it is shown; the name boxes carry labels of their own. */}
        <Label htmlFor={mode === 'id' ? ids.id : undefined}>
          US Chess ID{' '}
          <span className="text-muted-foreground text-xs font-normal">
            (optional)
          </span>
        </Label>
        {/* One segmented control (decision 119). The chosen way is pressed, filled, underlined and checked, so it shows by more than its colour. */}
        <div role="group" aria-label="Find a US Chess ID" className="inline-flex rounded-lg border border-input bg-background p-0.5 text-xs">
          {([['id', 'By ID'], ['name', 'By name']] as const).map(([value, words]) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => {
                // The ID box is not shown under "By name": an ID left in it would hold the form up over a box nobody can see.
                if (value === 'name' && mode === 'id' && !selectedPlayer && idInput) {
                  setIdInput('')
                  onIdInput?.(false)
                  onIdChange?.('')
                }
                setMode(value)
                reset()
              }}
              className={cn(
                'inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-md px-3 font-medium transition-colors',
                mode === value
                  ? 'bg-brand-navy text-white underline decoration-2 underline-offset-4 dark:bg-lca-gold dark:text-brand-navy'
                  : 'text-ink hover:bg-muted',
              )}
            >
              {mode === value && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
              {words}
            </button>
          ))}
        </div>
      </div>

      {/* ID mode */}
      {mode === 'id' && (
        <div className="relative">
          <Input
            id={ids.id}
            inputMode="numeric"
            placeholder="12345678"
            value={idInput}
            onChange={(e) => {
              const next = e.target.value
              setIdInput(next)
              // The player found for the ID as it was is no longer the one in the box: the form around it is told,
              // or it would go on to save the first ID.
              if (selectedPlayer) onSelect(null)
              setSelectedPlayer(null)
              onIdInput?.(next.trim().length > 0)
              onIdChange?.(next)
              // Drop a stale result the moment the id stops being a plausible
              // one, rather than leaving a green confirmation under a field
              // that no longer matches it.
              if (!FULL_ID.test(next.trim())) reset()
            }}
            maxLength={8}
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
            <div className="space-y-1">
              <Label htmlFor={ids.last} className="text-xs">Last name</Label>
              <Input
                id={ids.last}
                value={lastNameInput}
                onChange={(e) => { setLastNameInput(e.target.value); reset() }}
                onKeyDown={searchOnEnter}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={ids.first} className="text-xs">
                First name{' '}
                <span className="text-muted-foreground font-normal">(optional)</span>
              </Label>
              <Input
                id={ids.first}
                value={firstNameInput}
                onChange={(e) => { setFirstNameInput(e.target.value); reset() }}
                onKeyDown={searchOnEnter}
              />
            </div>
          </div>
          <Button
            type="button"
            className={cn('w-full', ACTION_SIZE, 'h-auto min-h-11 whitespace-normal')}
            onClick={handleNameSearch}
            disabled={status === 'loading' || lastNameInput.trim().length < 2}
          >
            {status === 'loading' ? (
              <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Searching…</>
            ) : (
              <><Search className="h-4 w-4 mr-2" />Search US Chess</>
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
            <span>The US Chess lookup service is currently unavailable.</span>
          </div>
          <Button
            size="sm"
            variant="outline"
            type="button"
            className="w-full min-h-11 text-xs"
            onClick={handleNotifySupport}
          >
            Notify LCA Support
          </Button>
          <p className="text-xs text-muted-foreground">
            You can continue without a US Chess ID and add it later from your
            profile.
          </p>
        </div>
      )}

      {/* Not found */}
      {status === 'not_found' && (
        <p className="text-xs text-destructive flex items-center gap-1">
          <AlertCircle className="h-3.5 w-3.5" />
          No matching US Chess records found. Double-check your ID or try searching
          by name.
        </p>
      )}

      {/* Results list */}
      {status === 'found' && results.length > 0 && (
        <div className="space-y-2">
          {results.length > 1 && (
            <p className="text-xs text-muted-foreground">
              {results.length} matches. Select yours:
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
            className="inline-flex min-h-11 min-w-11 items-center justify-center text-xs text-ok-green-700 underline mt-1"
          >
            Change
          </button>
        </div>
      )}
    </div>
  )
}