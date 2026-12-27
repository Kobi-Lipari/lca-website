// src/contexts/AuthContext.tsx

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { AuthError, Session, SupabaseClient, User } from '@supabase/supabase-js'

import { AuthContext } from './auth-context'

import { adminEndImpersonation, adminImpersonateMember } from '@/areas/admin/api'
import { ApiError } from '@/lib/http'
import { connectionWords } from '@/lib/serverWords'
import { getMe, syncMember as apiSyncMember, type ApiDirectedTournament, type ApiMember } from '@/areas/membership/api'
import { getMySeats, type ApiManagedClub, type ApiMySeat } from '@/areas/governance/api'
import { type ApiRegistration } from '@/areas/registration/api'
import { isViewOnlyAdmin, resolveRole, type MemberRole } from '@/areas/admin/roles'
import { keepEventDay } from '@/areas/eventday/keptEventDay'
import { clearKeptCard } from '@/areas/membership/useMyCard'
import { afterSettled, knownSignedOut, loadAuthClient, whenClientCreated } from '@/lib/authClient'
import { FEATURES } from '@/lib/features'
import { forgetOfflineIdentity, keepOfflineIdentity, removeStoredSessions, restoreOfflineIdentity } from './offlineIdentity'

interface ImpersonationTarget {
  /** Needed to pair the audit log's start and end entries. */
  id: string
  fullName: string
  email: string
}

export interface AuthContextValue {
  user: User | null
  session: Session | null
  member: ApiMember | null
  role: MemberRole
  /**
   * Board seats this member currently holds. Almost always empty.
   *
   * This is NOT part of `role` on purpose: a seat is a time-bounded grant on
   * top of an account, so holding one must never disturb whether someone is a
   * club_rep or a plain member, and losing one must never touch their account.
   */
  seats: ApiMySeat[]
  /**
   * Clubs this member manages because a regional representative seat they
   * hold covers the club's region. A seat grant like `seats`, not a role.
   */
  managedClubs: ApiManagedClub[]
  isBoardMember: boolean
  /**
   * Assurance level of the current session: 'aal2' once a second factor has
   * been verified for it. Null until the first check resolves.
   */
  assuranceLevel: string | null
  /**
   * lca_admin without a second factor verified for this session. The API
   * refuses admin endpoints in this state, so the UI routes them to setup
   * rather than letting them walk into a wall of 403s.
   */
  mfaRequired: boolean
  refreshAssurance: () => Promise<void>
  directedTournaments: ApiDirectedTournament[]
  directedTournamentIds: string[]
  /**
   * The member's tournament entries and their children's, as /api/me gives
   * them with the profile, newest first: the Menu sheet's next event reads
   * them (decision 118). Empty until the profile loads, and on any failure.
   */
  registrations: ApiRegistration[]
  loading: boolean
  memberLoading: boolean
  signIn: (email: string, password: string) => Promise<{ error: string | null }>
  signUp: (
    email: string,
    password: string,
    metadata?: { fullName?: string; firstName?: string; lastName?: string; uscfId?: string; returnTo?: string },
  ) => Promise<{
    error: string | null
    needsEmailConfirmation: boolean
    /** The address already has an account — no mail was sent. */
    alreadyRegistered: boolean
  }>
  signOut: () => Promise<void>
  syncMember: () => Promise<void>
  refreshMember: () => Promise<void>
  impersonating: ImpersonationTarget | null
  startImpersonation: (memberId: string) => Promise<void>
  exitImpersonation: () => Promise<void>
}


const IMPERSONATION_TARGET_KEY = 'lca_impersonation_target'
const ADMIN_SESSION_STASH_KEY = 'lca_admin_session_stash'

/**
 * Seats load in parallel with the profile and fail soft: a seat lookup error
 * shouldn't cost someone their session, it should just hide the board inbox
 * link until the next load.
 */
async function loadMemberProfile() {
  const [data, seatData] = await Promise.all([
    getMe(),
    getMySeats().catch(() => ({ seats: [] as ApiMySeat[], managedClubs: [] as ApiManagedClub[] })),
  ])
  return { ...data, seats: seatData.seats, managedClubs: seatData.managedClubs ?? [] }
}

/**
 * Supabase does not always put something readable in `message`. A 5xx from
 * the auth service (a mail-transport failure, say) has been seen to surface
 * as the literal string "{}", which is what the member then reads on the
 * form. Fall back to something they can act on.
 */
function authErrorMessage(error: AuthError | null): string | null {
  if (!error) return null
  const message = error.message?.trim()
  if (!message || message === '{}') {
    return 'Something went wrong on the site. Please try again, and if it keeps happening, contact support.'
  }
  return connectionWords(message)
}

/**
 * The assurance check, asked of the sign-in library once it is loaded (only
 * a visitor with a session reaches it); the same answer as getAssuranceLevel
 * in src/lib/mfa.ts, which this file does not import.
 */
async function currentAssurance() {
  const supabase = await loadAuthClient()
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (error) throw new Error(error.message)
  return { current: data.currentLevel, next: data.nextLevel }
}

/** What a form shows when the sign-in library could not be fetched. */
function loadFailureMessage(err: unknown): string {
  return err instanceof Error && err.message ? err.message : 'Sign-in could not be loaded. Check your connection and try again.'
}

/**
 * The view this tab is in. The target's name is also kept in localStorage, which every tab shares as it shares the
 * viewed session, so a tab opened later, or after this one was closed, still says it is viewing and can end it. The
 * admin's own tokens stay in the tab that started the view.
 */
/** localStorage for that shared name. A browser that refuses storage keeps the view to its own tab. */
const shared = {
  get(): string | null {
    try {
      return localStorage.getItem(IMPERSONATION_TARGET_KEY)
    } catch {
      return null
    }
  },
  set(value: string) {
    try {
      localStorage.setItem(IMPERSONATION_TARGET_KEY, value)
    } catch {
      // Refused: nothing to share.
    }
  },
  clear() {
    try {
      localStorage.removeItem(IMPERSONATION_TARGET_KEY)
    } catch {
      // Refused: nothing was shared.
    }
  },
}

function readStashedTarget(): ImpersonationTarget | null {
  try {
    const own = sessionStorage.getItem(IMPERSONATION_TARGET_KEY)
    const stashed = own ?? shared.get()
    if (!stashed) return null
    const target = JSON.parse(stashed) as ImpersonationTarget
    if (!own) sessionStorage.setItem(IMPERSONATION_TARGET_KEY, stashed)
    return target
  } catch {
    return null
  }
}

function clearViewStash() {
  sessionStorage.removeItem(ADMIN_SESSION_STASH_KEY)
  sessionStorage.removeItem(IMPERSONATION_TARGET_KEY)
  shared.clear()
}

/** True for a view this tab only heard of (it holds no admin tokens) whose session is no longer the one signed in. */
function viewLeftBehind(signedInId: string | undefined): boolean {
  if (sessionStorage.getItem(ADMIN_SESSION_STASH_KEY) || !shared.get()) return false
  return readStashedTarget()?.id !== signedInId
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [member, setMember] = useState<ApiMember | null>(null)
  const [seats, setSeats] = useState<ApiMySeat[]>([])
  const [managedClubs, setManagedClubs] = useState<ApiManagedClub[]>([])
  const [directedTournaments, setDirectedTournaments] = useState<
    ApiDirectedTournament[]
  >([])
  const [registrations, setRegistrations] = useState<ApiRegistration[]>([])
  // A visitor who holds no session and arrives with no sign-in link is known
  // to be signed out before the sign-in library loads, so a public page
  // draws with its signed-out chrome at once (src/lib/authClient.ts).
  const [loading, setLoading] = useState(() => !knownSignedOut())
  const [memberLoading, setMemberLoading] = useState(false)
  const [assuranceLevel, setAssuranceLevel] = useState<string | null>(null)
  const [impersonating, setImpersonating] = useState<ImpersonationTarget | null>(
    readStashedTarget,
  )
  /**
   * Which session we have already auto-fetched the profile for.
   *
   * Without this the auto-fetch effect below spins: a failed load leaves
   * `member` null and `memberLoading` false, which are the effect's own
   * dependencies, so it fires again immediately and hammers /api/me for as
   * long as the tab is open. One automatic attempt per session is enough —
   * an explicit refreshMember() call still re-fetches on demand.
   */
  const autoFetchedFor = useRef<string | null>(null)
  /**
   * The access token whose first profile load has ended, well or badly.
   *
   * Between the draw that first knows a session and the end of that load the
   * member is null, and a guarded route reading the role, seats and clubs in
   * that draw would send a signed-in person away on a reload. Until this
   * holds the current token, memberLoading reads true for a signed-in person
   * with no member in hand (see firstLoadOpen below). firstLoadOpen never
   * reads true for a visitor with no session or while a member is in hand;
   * refreshMember's own state still does, as it always has.
   */
  const [firstLoadEndedFor, setFirstLoadEndedFor] = useState<string | null>(null)
  /** Profile loads under way: the listener's and refreshMember's. The first load has ended only when none is left. */
  const loadsInFlight = useRef(0)
  /** The access token of the session last set, so a load that ends marks the session that is current then. */
  const currentToken = useRef<string | null>(null)
  /** That session's user. */
  const currentUser = useRef<string | null>(null)
  /** The member in hand, for the sign-in listener, which outlives any one draw. */
  const memberInHand = useRef<ApiMember | null>(null)
  /** The user of the session the listener last heard, so it can tell the same person coming back from a new one. */
  const lastUserId = useRef<string | null>(null)
  /** True while the page runs as the person from the kept profile, because the library has no session to give. */
  const restoredOffline = useRef(false)

  useEffect(() => {
    memberInHand.current = member
  }, [member])

  const profileLoadStarted = useCallback(() => {
    loadsInFlight.current += 1
  }, [])

  const profileLoadEnded = useCallback(() => {
    loadsInFlight.current = Math.max(0, loadsInFlight.current - 1)
    if (loadsInFlight.current === 0) setFirstLoadEndedFor(currentToken.current)
  }, [])

  const refreshMember = useCallback(async () => {
    // Asked of the session held now, not the one of the draw that made this function: the log in page holds the
    // function it had before signing in, and calling it must not put away the member who just signed in.
    if (!currentToken.current) {
      setMember(null)
      setSeats([])
      setManagedClubs([])
      setDirectedTournaments([])
      setRegistrations([])
      return
    }

    setMemberLoading(true)
    profileLoadStarted()
    try {
      const data = await loadMemberProfile()
      setMember(data.member)
      setSeats(data.seats)
      setManagedClubs(data.managedClubs)
      setDirectedTournaments(data.directedTournaments ?? [])
      setRegistrations(data.registrations ?? [])
      if (FEATURES.consoleOutbox && currentUser.current) keepOfflineIdentity(currentUser.current, { member: data.member, seats: data.seats, managedClubs: data.managedClubs, directedTournaments: data.directedTournaments ?? [] })
    } catch (err) {
      setMember(null)
      setSeats([])
      setManagedClubs([])
      setDirectedTournaments([])
      setRegistrations([])

      // A 401 means the server rejected this token outright — the session is
      // dead even though the client still holds one. Confirming an email
      // change is one way to land here. Leaving the stale session in place
      // strands the member on a page showing a bare "Unauthorized"; dropping
      // it lets ProtectedRoute send them to /login, which is the only thing
      // that actually helps.
      if (err instanceof ApiError && err.status === 401) {
        await (await loadAuthClient()).auth.signOut()
      }
    } finally {
      setMemberLoading(false)
      profileLoadEnded()
    }
    // The session stays in the list so the function is new with each sign-in, as its readers expect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, profileLoadStarted, profileLoadEnded])

  /**
   * Hears the sign-in library: reads the session it holds, and then every
   * change to it. Returns what stops listening. It runs once the library is
   * loaded (startAuth below), in the turn the client is built where the
   * page builds it, so no event a sign-in link raises is missed.
   */
  const listenToAuth = useCallback((supabase: SupabaseClient) => {
    // The library may take its time to say there is no session: with an expired one and no signal it retries the
    // renewal for about half a minute before it answers. Where the browser already knows it is offline, the kept
    // person is restored at once instead of leaving the page on "Loading..." for that long.
    const restoreNow = () => {
      const offline = FEATURES.consoleOutbox ? restoreOfflineIdentity() : null
      if (!offline) return
      restoredOffline.current = true
      lastUserId.current = offline.user.id
      setUser(offline.user)
      setMember(offline.profile.member)
      setSeats(offline.profile.seats)
      setManagedClubs(offline.profile.managedClubs)
      setDirectedTournaments(offline.profile.directedTournaments)
      setLoading(false)
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) restoreNow()
    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      if (!initialSession && restoredOffline.current) { setLoading(false); return }
      if (viewLeftBehind(initialSession?.user?.id)) {
        clearViewStash()
        setImpersonating(null)
      }
      currentToken.current = initialSession?.access_token ?? null
      currentUser.current = initialSession?.user?.id ?? null
      setSession(initialSession)
      setUser(initialSession?.user ?? null)
      setLoading(false)
      // No session, but the library still holds this person's stored one: its token ran out with no signal to renew
      // it. Run as them (offline) until it renews, so the console and the outbox stay open.
      if (!initialSession) restoreNow()
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, nextSession) => {
      // The library says "no session" when it cannot renew an expired one with no signal (INITIAL_SESSION after a
      // failed renewal, or a token refresh that did not go): that is not a sign-out. While the page runs as the kept
      // person, only a real sign-out, or a session that arrives, changes who it is.
      if (restoredOffline.current && !nextSession && event !== 'SIGNED_OUT') return
      if (nextSession) restoredOffline.current = false
      if (event === 'SIGNED_OUT') {
        restoredOffline.current = false
        forgetOfflineIdentity()
      }
      currentToken.current = nextSession?.access_token ?? null
      currentUser.current = nextSession?.user?.id ?? null
      const sameUser = !!nextSession?.user && lastUserId.current === nextSession.user.id
      lastUserId.current = nextSession?.user?.id ?? null
      setSession(nextSession)
      setUser(nextSession?.user ?? null)
      setLoading(false)

      if (nextSession?.user) {
        // Counted before the first await, so a load that ends meanwhile
        // does not mark this session's load as ended.
        profileLoadStarted()
        try {
          await apiSyncMember()
          const data = await loadMemberProfile()
          setMember(data.member)
          setSeats(data.seats)
          setManagedClubs(data.managedClubs)
          setDirectedTournaments(data.directedTournaments ?? [])
          setRegistrations(data.registrations ?? [])
          if (FEATURES.consoleOutbox) keepOfflineIdentity(nextSession.user.id, { member: data.member, seats: data.seats, managedClubs: data.managedClubs, directedTournaments: data.directedTournaments ?? [] })
        } catch (err) {
          // The same person coming back to the tab while the line is down, or
          // while the server cannot answer (no answer, a 5xx, or a 408 or 429
          // asking to come back later), keeps the member already in hand, so
          // a guarded page is not taken away. A plain no from the server (a
          // 401 or any other 4xx), a different person or no member yet clears
          // as before.
          const status = err instanceof ApiError ? err.status : null
          // A plain no from the server about this person: the kept profile is not theirs to run on any more.
          if (status === 401 || status === 403) forgetOfflineIdentity()
          const couldNotAnswer = status === null || status >= 500 || status === 408 || status === 429
          if (couldNotAnswer && sameUser && memberInHand.current) return
          setMember(null)
          setSeats([])
          setManagedClubs([])
          setDirectedTournaments([])
          setRegistrations([])
        } finally {
          profileLoadEnded()
        }
      } else {
        setMember(null)
        setSeats([])
        setManagedClubs([])
        setDirectedTournaments([])
        setRegistrations([])
      }
    })

    return () => subscription.unsubscribe()
  }, [profileLoadStarted, profileLoadEnded])

  /**
   * Starts the sign-in library's session handling once: at mount when a
   * session may exist, after the page has settled when none does, and at
   * once by any action that needs the library, so a sign-in never runs
   * before the listener is in place.
   */
  const startAuth = useRef<() => Promise<void>>(() => Promise.resolve())

  useEffect(() => {
    let cancelled = false
    let unsubscribe: (() => void) | null = null
    let started: Promise<void> | null = null
    const attach = (supabase: SupabaseClient) => {
      if (cancelled || unsubscribe) return
      unsubscribe = listenToAuth(supabase)
    }
    const start = () => {
      if (!started) {
        // The listener goes in during the turn that builds the client, as it
        // did when the client was built with the page.
        whenClientCreated(attach)
        started = loadAuthClient().then(attach, (err) => {
          // A failed fetch is not kept: the next action asks again.
          started = null
          throw err
        })
      }
      return started
    }
    startAuth.current = start

    let cancelSettled: (() => void) | null = null
    // A failed fetch of the library is the stale-page case reloadOnStaleChunk
    // handles; where the page stays, the visitor is shown as signed out and
    // the next action asks for the library again.
    const startQuietly = () => void start().catch(() => setLoading(false))
    let onStorage: ((event: StorageEvent) => void) | null = null
    if (!knownSignedOut()) startQuietly()
    else {
      cancelSettled = afterSettled(startQuietly)
      // A sign-in in another tab writes the session to storage: take up the
      // library then, so this tab hears it.
      onStorage = (event) => {
        if (event.key?.startsWith('sb-')) startQuietly()
      }
      window.addEventListener('storage', onStorage)
    }

    return () => {
      cancelled = true
      cancelSettled?.()
      if (onStorage) window.removeEventListener('storage', onStorage)
      unsubscribe?.()
    }
  }, [listenToAuth])

  useEffect(() => {
    if (!session) {
      autoFetchedFor.current = null
      return
    }
    // The state itself, never the value handed out below, or the load that
    // ends the wait would never start. The one automatic attempt is per
    // access token, so a refreshed token after a failed load gets another.
    if (member || memberLoading) return
    if (autoFetchedFor.current === session.access_token) return

    autoFetchedFor.current = session.access_token
    refreshMember()
  }, [session, member, memberLoading, refreshMember])

  const refreshAssurance = useCallback(async () => {
    if (!session) {
      setAssuranceLevel(null)
      return
    }
    try {
      const { current } = await currentAssurance()
      setAssuranceLevel(current)
    } catch {
      // Treated as "not stepped up". The server enforces this regardless, so
      // guessing high here would only produce a confusing wall of 403s.
      setAssuranceLevel(null)
    }
  }, [session])

  useEffect(() => {
    let cancelled = false

    async function check() {
      if (!session) {
        if (!cancelled) setAssuranceLevel(null)
        return
      }
      try {
        const { current } = await currentAssurance()
        if (!cancelled) setAssuranceLevel(current)
      } catch {
        if (!cancelled) setAssuranceLevel(null)
      }
    }

    check()
    return () => {
      cancelled = true
    }
  }, [session])

  const signIn = useCallback(async (email: string, password: string) => {
    let supabase: SupabaseClient
    try {
      await startAuth.current()
      supabase = await loadAuthClient()
    } catch (err) {
      return { error: loadFailureMessage(err) }
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error: authErrorMessage(error) }
  }, [])

  const signUp = useCallback(
    async (
      email: string,
      password: string,
      metadata?: { fullName?: string; firstName?: string; lastName?: string; uscfId?: string; returnTo?: string },
    ) => {
      let supabase: SupabaseClient
      try {
        await startAuth.current()
        supabase = await loadAuthClient()
      } catch (err) {
        return { error: loadFailureMessage(err), needsEmailConfirmation: false, alreadyRegistered: false }
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          // The confirmation link comes back to the page the person was on their way to.
          ...(metadata?.returnTo ? { emailRedirectTo: `${window.location.origin}${metadata.returnTo}` } : {}),
          data: {
            full_name: metadata?.fullName,
            // The two parts, when the form asked for them (nameParts): the first sign-in keeps them as typed.
            first_name: metadata?.firstName,
            last_name: metadata?.lastName,
            uscf_id: metadata?.uscfId || undefined,
            role: 'member',
          },
        },
      })

      // Signing up with an address that already has an account is NOT an
      // error as far as Supabase is concerned: rather than confirm the
      // address exists, it returns a decoy user with an empty `identities`
      // array and no session, and sends no mail. Read as-is that looks
      // identical to "created, pending confirmation", so the person is told
      // to go check an inbox that will never receive anything. Detect the
      // decoy so we can point them at logging in or resetting instead.
      const alreadyRegistered =
        !error && !!data.user && (data.user.identities?.length ?? 0) === 0

      return {
        error: authErrorMessage(error),
        needsEmailConfirmation: !data.session,
        alreadyRegistered,
      }
    },
    [],
  )

  /**
   * Ends a view of a member: the admin's own session comes back and the end is recorded. Where this tab has no way back
   * to it (the view was started in another tab, or the admin's session can no longer be restored), the viewed session is
   * ended on this device instead, so nobody is left signed in as the member.
   */
  const endView = useCallback(async () => {
    const stashed = sessionStorage.getItem(ADMIN_SESSION_STASH_KEY)
    const targetId = readStashedTarget()?.id ?? null
    if (!stashed && targetId === null) return

    await startAuth.current()
    const supabase = await loadAuthClient()
    // The session made for this view, closed below once the admin's own is back.
    const { data: viewed } = await supabase.auth.getSession()
    const viewedToken = viewed.session?.access_token
    let adminToken: string | null = null
    if (stashed) {
      try {
        const adminTokens = JSON.parse(stashed) as { access_token: string; refresh_token: string }
        const { error } = await supabase.auth.setSession(adminTokens)
        if (!error) adminToken = adminTokens.access_token
      } catch {
        // No way back: ended below.
      }
    }
    if (adminToken === null) {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
      removeStoredSessions()
    }
    clearViewStash()
    setImpersonating(null)
    if (adminToken === null) return

    // 'local' closes that one session and no other the member has. By its own token, so the admin's session and the
    // page are not touched. Best effort: a failed call leaves it to run out.
    if (viewedToken && viewedToken !== adminToken) {
      await supabase.auth.admin.signOut(viewedToken, 'local').catch(() => undefined)
    }

    // After setSession, so the entry is attributed to the admin rather than
    // to the member they were acting as. Best-effort: an unclosed entry is
    // better than blocking the exit on a logging call.
    try {
      await adminEndImpersonation(targetId)
    } catch {
      // Leaves a start with no end, which the log view reports honestly.
    }
  }, [])

  // Another tab started or ended a view: this one says the same, and drops the tokens of a view that is over.
  useEffect(() => {
    const heard = (event: StorageEvent) => {
      if (event.key !== IMPERSONATION_TARGET_KEY) return
      if (event.newValue === null) {
        clearViewStash()
        setImpersonating(null)
      } else {
        sessionStorage.removeItem(IMPERSONATION_TARGET_KEY)
        setImpersonating(readStashedTarget())
      }
    }
    window.addEventListener('storage', heard)
    return () => window.removeEventListener('storage', heard)
  }, [])

  const signOut = useCallback(async () => {
    // Signing out of a view ends the view first: the sign-out below is then the admin's own, is recorded as the end of
    // the view, and never signs the member out of their devices.
    try {
      await endView()
    } catch { /* offline: everything kept on this device is removed below */ }
    // Signing out always works, with or without a signal. The library's own sign-out needs the network to end the
    // session on the server; with none it answers an error and keeps the session stored. So: try it, fall back to
    // ending it on this device only, and then remove what is stored here whatever the library said. Nothing scary is
    // shown for any of it. The outbox and the copies kept per person are left exactly as they are.
    try {
      await startAuth.current()
      const supabase = await loadAuthClient()
      const { error } = await supabase.auth.signOut()
      if (error) await supabase.auth.signOut({ scope: 'local' })
    } catch { /* offline, or the library could not be loaded: this device is signed out below all the same */ }
    removeStoredSessions()
    forgetOfflineIdentity()
    restoredOffline.current = false
    currentToken.current = null
    currentUser.current = null
    clearViewStash()
    clearKeptCard()
    keepEventDay(null)
    // Half-written words (lca_draft_*, src/lib/utils.ts) are the person's own, so they go too.
    try {
      for (const key of Object.keys(sessionStorage)) if (key.startsWith('lca_draft_')) sessionStorage.removeItem(key)
    } catch { /* storage refused: nothing was kept */ }
    setImpersonating(null)
    setSession(null)
    setUser(null)
    setMember(null)
    setSeats([])
    setManagedClubs([])
    setDirectedTournaments([])
    setRegistrations([])
  }, [endView])

  const startImpersonation = useCallback(async (memberId: string) => {
    await startAuth.current()
    const supabase = await loadAuthClient()
    const {
      data: { session: adminSession },
    } = await supabase.auth.getSession()
    if (!adminSession) throw new Error('No active session to impersonate from')

    const result = await adminImpersonateMember(memberId)

    sessionStorage.setItem(
      ADMIN_SESSION_STASH_KEY,
      JSON.stringify({
        access_token: adminSession.access_token,
        refresh_token: adminSession.refresh_token,
      }),
    )
    sessionStorage.setItem(
      IMPERSONATION_TARGET_KEY,
      JSON.stringify(result.member),
    )
    shared.set(JSON.stringify(result.member))

    await supabase.auth.setSession(result.session)
    setImpersonating(result.member)
  }, [])

  const syncMember = useCallback(async () => {
    const synced = await apiSyncMember()
    setMember(synced)
    await refreshMember()
  }, [refreshMember])

  const role = resolveRole(
    member?.role,
    user?.user_metadata?.role as string | undefined,
  )

  // Worked out at each draw: a session is known, no member is in hand, and the
  // first load for this token has not ended. A visitor with no session, or a
  // person whose member is in hand, never reads true from this.
  const firstLoadOpen = !!session?.user && !member && firstLoadEndedFor !== session.access_token
  const memberLoadingShown = memberLoading || firstLoadOpen

  const directedTournamentIds = useMemo(
    () => directedTournaments.map((t) => t.id),
    [directedTournaments],
  )

  // lca_admin can read every seat's inbox, so the link shows for them too.
  const isBoardMember = seats.length > 0 || role === 'lca_admin' || isViewOnlyAdmin(role)

  // Only meaningful once the profile has loaded and the assurance check has
  // resolved; before that `member` is null and this would flap true.
  const mfaRequired =
    !!member && role === 'lca_admin' && assuranceLevel !== null
      ? assuranceLevel !== 'aal2'
      : false

  const value = useMemo(
    () => ({
      user,
      session,
      member,
      role,
      seats,
      managedClubs,
      isBoardMember,
      assuranceLevel,
      mfaRequired,
      refreshAssurance,
      directedTournaments,
      directedTournamentIds,
      registrations,
      loading,
      memberLoading: memberLoadingShown,
      signIn,
      signUp,
      signOut,
      syncMember,
      refreshMember,
      impersonating,
      startImpersonation,
      exitImpersonation: endView,
    }),
    [
      user,
      session,
      member,
      role,
      seats,
      managedClubs,
      isBoardMember,
      assuranceLevel,
      mfaRequired,
      refreshAssurance,
      directedTournaments,
      directedTournamentIds,
      registrations,
      loading,
      memberLoadingShown,
      signIn,
      signUp,
      signOut,
      syncMember,
      refreshMember,
      impersonating,
      startImpersonation,
      endView,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
