import type { DemoUser } from "@/lib/demo-auth"
import { DEMO_CREDENTIALS, STORAGE_KEY as DEMO_USER_STORAGE_KEY } from "@/lib/demo-auth"
import {
  apiFetch,
  USE_BACKEND_API,
  USE_DEMO_AUTH,
  fallbackWarn,
  setStoredToken,
  clearStoredAuth,
  ApiError,
  type ApiRequestOptions,
  type ApiResponse,
} from "./client"
import type { ApiCurrentUser, ApiCurrentUserRaw, ApiUserRole } from "./types"

export type { ApiCurrentUser, ApiUserRole }

const DEFAULT_DEMO_USER: DemoUser = {
  name: "Staff User",
  email: DEMO_CREDENTIALS.email,
}

export type ApiAuthResult = {
  kind: "none" | "backend" | "demo"
  user: DemoUser | null
  raw: ApiCurrentUser | null
}

export type BackendDjangoSessionDiagnostic = {
  /** true if GET /auth/me credentials:include returned 200 + user has is_staff or is_superuser */
  ok: boolean
  /**
   * - "connected"        → Django session staff / superuser connectée
   * - "missing"          → /auth/me credentials:include a retourné HTTP 401
   * - "forbidden"        → /auth/me OK mais pas is_staff / is_superuser
   * - "unknown"          → login local demo / pas de check
   * - "error"            → /auth/me a lancé une erreur autre
   */
  status: "connected" | "missing" | "forbidden" | "unknown" | "error"
  message: string
  /** Status HTTP réel du check /auth/me (null si non fait) */
  authMeStatus: number | null
  /** Set-Cookie : est-ce que /auth/login a EXPOSÉ l'header set-cookie ?
   *  ⚠️ 99% du temps false car Set-Cookie est un forbidden response header.
   *  Donc false signifie = "not inspectable client-side", pas "pas de cookie". */
  loginSetCookieHeaderKnown: boolean
  loginCsrfTokenHeaderKnown: boolean
  loginHeaderKeys: string[]
}

export type BackendLoginResult =
  | {
      success: true
      kind: "backend"
      token: string
      user: DemoUser
      raw: ApiCurrentUser | null
      django: BackendDjangoSessionDiagnostic
    }
  | {
      success: false
      kind: "backend"
      error: string
      code: "invalid" | "forbidden" | "error"
      django?: BackendDjangoSessionDiagnostic | undefined
    }
  | { success: boolean; kind: "demo"; error?: string; django?: BackendDjangoSessionDiagnostic | undefined }

function resolveRole(raw: ApiCurrentUserRaw): ApiUserRole {
  const g = raw.groups
  const p = raw.permissions
  const groupStr: string = typeof g === "string" ? g.toLowerCase() : ""
  const _permStr: string = typeof p === "string" ? p.toLowerCase() : ""
  void _permStr
  if (raw.is_superuser) return "admin"
  if (/(admin|superuser)/.test(groupStr)) return "admin"
  if (/(manager)/.test(groupStr)) return "manager"
  if (/(driver)/.test(groupStr)) return "driver"
  if (/(warehouse)/.test(groupStr)) return "warehouse"
  if (/(sales)/.test(groupStr)) return "sales"
  if (raw.is_staff) return "all_staff"
  return "all_staff"
}

function normalizeUser(raw: ApiCurrentUserRaw | ApiCurrentUserRaw[] | null | undefined): ApiCurrentUser | null {
  if (!raw) return null
  const arr: ApiCurrentUserRaw[] = Array.isArray(raw)
    ? raw
    : Array.isArray((raw as any).results)
      ? (raw as any).results as ApiCurrentUserRaw[]
      : [raw]
  const first = arr.find((u) => !!u && (u.username || u.email)) ?? arr[0]
  if (!first) return null
  const firstName = first.first_name ?? null
  const lastName = first.last_name ?? null
  const parts: string[] = []
  if (firstName) parts.push(firstName)
  if (lastName) parts.push(lastName)
  const fullName = parts.length > 0
    ? parts.join(" ").trim()
    : (first.username ?? "Staff User")
  return {
    id: typeof first.id === "number" ? first.id : null,
    username: first.username ?? "",
    email: first.email ?? "",
    firstName,
    lastName,
    fullName,
    isStaff: !!first.is_staff,
    isSuperuser: !!first.is_superuser,
    role: resolveRole(first),
  }
}

export function persistDemoUser(user: DemoUser): void {
  try {
    localStorage.setItem(DEMO_USER_STORAGE_KEY, JSON.stringify(user))
  } catch {
    // ignore storage errors
  }
}

export function clearDemoUserStorage(): void {
  try {
    localStorage.removeItem(DEMO_USER_STORAGE_KEY)
  } catch {
    // ignore
  }
}

export function getStoredDemoUser(): DemoUser | null {
  try {
    const s = localStorage.getItem(DEMO_USER_STORAGE_KEY)
    if (!s) return null
    return JSON.parse(s) as DemoUser
  } catch {
    clearDemoUserStorage()
    return null
  }
}

type ApiLoginRequestBody = { username: string; password: string }
type ApiLoginResponseBody =
  | { token?: string; access?: string; key?: string }
  | { token?: string; user?: ApiCurrentUserRaw; access?: string; key?: string }
  | unknown

function extractLoginToken(body: unknown): string | null {
  if (!body || typeof body !== "object") return null
  const b = body as Record<string, unknown>
  const tk = b.token ?? b.access ?? b.key
  if (typeof tk === "string" && tk.length > 0) return tk
  return null
}

function extractLoginUser(body: unknown): ApiCurrentUser | null {
  if (!body || typeof body !== "object") return null
  const b = body as Record<string, unknown>
  const rawUser = (b.user ?? b.profile ?? b.account ?? b) as ApiCurrentUserRaw | undefined
  if (!rawUser) return null
  return normalizeUser(rawUser)
}

export async function backendLogin(
  username: string,
  password: string
): Promise<BackendLoginResult> {
  if (!USE_BACKEND_API) {
    const demoDjango: BackendDjangoSessionDiagnostic = {
      ok: false,
      status: "unknown",
      message: "Demo mode — Backend API disabled, Django session check skipped.",
      authMeStatus: null,
      loginSetCookieHeaderKnown: false,
      loginCsrfTokenHeaderKnown: false,
      loginHeaderKeys: [],
    }
    return { success: false, kind: "demo", error: "Backend API disabled", django: demoDjango }
  }
  const payload: ApiLoginRequestBody = { username: username.trim(), password }
  try {
    // EXIGENCE #1 : login request DOIT utiliser credentials: "include"
    // → pour envoyer les cookies existants et RECEVOIR Set-Cookie response
    // headers (Django va set sessionid + csrftoken dans le navigateur).
    //
    // EXIGENCE #5 : rawResult: true pour diagnostiquer SAFELY la PRÉSENCE
    // (pas la valeur !) des Set-Cookie dans la réponse.
    const loginResp = await apiFetch<ApiLoginResponseBody>("/auth/login/", {
      method: "POST",
      withAuth: false,
      body: JSON.stringify(payload),
      headers: { "Content-Type": "application/json" },
      // Login call may legitimately return 401 (bad credentials) — NEVER global logout on this path.
      logoutOn401: false,
      // — EXIGENCE #1 — force credentials: "include" pour Set-Cookie
      credentials: "include",
      // — EXIGENCE #5 — retourne ApiResponse pour diagnostiquer headers (sans values)
      rawResult: true,
      // /auth/login/ n'a pas besoin de CSRF préalable (aucune session côté client).
      skipCsrfHeader: true,
    })
    const wrapped = loginResp as ApiResponse<ApiLoginResponseBody>
    const respBody = wrapped.body

    // Safe diagnostic log — JAMAIS de valeur d'header. Juste présence booléenne + keys list.
    if (typeof console !== "undefined") {
      try {
        console.info("[auth:login] login response (safe header diagnostics only, NO values)", {
          status: wrapped.status,
          ok: wrapped.ok,
          loginSetCookieHeaderKnown: wrapped.hasSetCookieHeaderKnown,
          loginCsrfTokenHeaderKnown: wrapped.hasCsrfTokenHeaderKnown,
          // ⚠️ Set-Cookie est FORBIDDEN RESPONSE HEADER côté browser JS
          // → wrapped.hasSetCookieHeaderKnown sera PRESQUE TOUJOURS false.
          // "false" != "pas de cookie" → c'est "pas inspectable client-side".
          note_setCookie:
            "hasSetCookieHeaderKnown=false usually just means the browser hid it (forbidden response header) — see /auth/me follow-up check for real cookie presence.",
          loginHeaderKeys: wrapped.headerKeys,
        })
      } catch {
        void 0
      }
    }

    const token = extractLoginToken(respBody)
    if (!token) {
      return {
        success: false,
        kind: "backend",
        error: "Invalid response from server (missing token).",
        code: "error",
      }
    }
    const normalized = extractLoginUser(respBody)
    setStoredToken(token)
    const demo: DemoUser = normalized
      ? {
          name: normalized.fullName || normalized.username || DEFAULT_DEMO_USER.name,
          email: normalized.email || username,
        }
      : { name: username, email: username }
    persistDemoUser(demo)

    // -------- EXIGENCE #2 + #3 + #4 : POST-login BLOCKING /auth/me check --------
    // Pas best-effort → on ATTEND la réponse de fetchMeWithSession() avant
    // de retourner le résultat final de backendLogin().
    // L'appelant (UI login form) utilisera result.django pour décider :
    //   - ok=true  → Backend Staff Session Connected
    //   - ok=false → toast "Login accepted locally but Django backend session not created"
    let djangoDiag: BackendDjangoSessionDiagnostic
    try {
      const backendSessionOk = await fetchMeWithSession()
      const dStatus: BackendDjangoSessionDiagnostic["status"] = backendSessionOk.ok
        ? "connected"
        : backendSessionOk.status === 401
          ? "missing"
          : backendSessionOk.status === 403
            ? "forbidden"
            : backendSessionOk.status === 200
              ? "forbidden"
              : "error"
      let msg = backendSessionOk.message
      if (dStatus === "missing") {
        // EXIGENCE #4 — message utilisateur explicite
        msg = "Login accepted locally, but Django backend session was not created."
      }
      if (dStatus === "missing" && wrapped.hasSetCookieHeaderKnown === false) {
        // EXIGENCE #6 / #7 : Diagnostic Set-Cookie manquant OU SameSite
        // Note : hasSetCookieHeaderKnown=false est NORMAL côté browser
        // (forbidden header). On explique ça à l'utilisateur développeur
        // dans le message, on ne l'affiche qu'au niveau diagnostic log.
        const reasonDjangoMissing =
          "Expected Set-Cookie sessionid / csrftoken from Django was not applied by browser." +
          " Check Network tab → /api/auth/login/ → Response Headers: Set-Cookie: sessionid=..." +
          " If absent → backend login issue. If present but /auth/me still 401 → cookie Domain /" +
          " SameSite (None+Secure) / Path mismatch between nabat.online and frontend origin."
        if (typeof console !== "undefined") {
          try {
            console.warn("[auth:login] django session missing diagnostic", {
              loginStatus: wrapped.status,
              loginSetCookieHeaderKnown: wrapped.hasSetCookieHeaderKnown,
              loginCsrfTokenHeaderKnown: wrapped.hasCsrfTokenHeaderKnown,
              authMeStatus: backendSessionOk.status,
              reasonDjangoMissing,
            })
          } catch {
            void 0
          }
        }
        msg = `${msg} Diagnostic : ${reasonDjangoMissing}`
      }

      djangoDiag = {
        ok: backendSessionOk.ok,
        status: dStatus,
        message: msg,
        authMeStatus: backendSessionOk.status,
        loginSetCookieHeaderKnown: wrapped.hasSetCookieHeaderKnown,
        loginCsrfTokenHeaderKnown: wrapped.hasCsrfTokenHeaderKnown,
        loginHeaderKeys: wrapped.headerKeys,
      }
      if (typeof console !== "undefined") {
        try {
          console.info("[auth:login] post-login backend session check (blocking)", {
            ok: djangoDiag.ok,
            status: djangoDiag.status,
            message: djangoDiag.message,
            authMeStatus: djangoDiag.authMeStatus,
          })
        } catch {
          void 0
        }
      }
    } catch (postLoginErr) {
      const errMsg =
        postLoginErr instanceof Error ? postLoginErr.message : String(postLoginErr)
      if (typeof console !== "undefined") {
        try {
          console.warn("[auth:login] post-login session check ERROR (blocking)", postLoginErr)
        } catch {
          void 0
        }
      }
      djangoDiag = {
        ok: false,
        status: "error",
        message: `Login accepted locally, but /auth/me Django session check failed. Diagnostic: ${errMsg}`,
        authMeStatus:
          postLoginErr instanceof ApiError ? (postLoginErr as ApiError).status : null,
        loginSetCookieHeaderKnown: wrapped.hasSetCookieHeaderKnown,
        loginCsrfTokenHeaderKnown: wrapped.hasCsrfTokenHeaderKnown,
        loginHeaderKeys: wrapped.headerKeys,
      }
    }

    // -------- EXIGENCE #4 : Login successful seulement si /auth/me cookie session est 200 --------
    // Si VITE_DEMO_AUTH=false (production) et que la session cookie Django STAFF
    // n'a PAS été créée après login → considère que le login a échoué.
    // L'utilisateur NE DOIT PAS entrer dans le dashboard si la session Django cookie
    // n'existe pas (car sinon tous endpoints staff-only vont 401).
    if (!USE_DEMO_AUTH && !djangoDiag.ok) {
      // Nettoyer localStorage car c'est un "login faux-success" DRF token mais pas
      // de session Django. On ne veut pas laisser des données fausses en cache.
      clearStoredAuth()
      clearDemoUserStorage()
      const msg =
        djangoDiag.status === "missing"
          ? "Backend session was not created. Please login again."
          : djangoDiag.message || "Backend session check failed. Please login again."
      if (typeof console !== "undefined") {
        try {
          console.warn("[auth:login] DRF token OK but Django session cookie missing → treating as login failure", {
            django_status: djangoDiag.status,
            authMeStatus: djangoDiag.authMeStatus,
            loginSetCookieHeaderKnown: djangoDiag.loginSetCookieHeaderKnown,
          })
        } catch {
          void 0
        }
      }
      return {
        success: false,
        kind: "backend",
        error: msg,
        code: "error",
        django: djangoDiag,
      }
    }

    return {
      success: true,
      kind: "backend",
      token,
      user: demo,
      raw: normalized,
      django: djangoDiag,
    }
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401) {
        return { success: false, kind: "backend", error: "Invalid credentials", code: "invalid" }
      }
      if (err.status === 403) {
        return {
          success: false,
          kind: "backend",
          error: "Staff or OrderDesk access required",
          code: "forbidden",
        }
      }
      if (err.status === 400) {
        // DRF validation errors — collect if possible, default to invalid
        const rb = err.responseBody
        let msg = "Invalid credentials"
        if (rb && typeof rb === "object") {
          const vals = Object.values(rb as Record<string, unknown>)
            .flatMap((v) => (Array.isArray(v) ? v : [v]))
            .filter((v) => typeof v === "string") as string[]
          if (vals.length > 0) msg = vals.map((s) => String(s)).join(" ")
        }
        return { success: false, kind: "backend", error: msg || "Invalid credentials", code: "invalid" }
      }
      return {
        success: false,
        kind: "backend",
        error: `Login failed (${err.status}). Try again later.`,
        code: "error",
      }
    }
    return {
      success: false,
      kind: "backend",
      error: "Network error. Please try again.",
      code: "error",
    }
  }
}

export async function backendLogout(): Promise<void> {
  if (USE_BACKEND_API) {
    try {
      await apiFetch("/auth/logout/", {
        method: "POST",
        withAuth: true,
        credentials: "include",
        logoutOn401: false,
      })
    } catch (err) {
      // On ne casse pas le logout local si l'API échoue
      console.warn("[auth] backend logout call failed, clearing local anyway", err)
    }
  }
  clearStoredAuth()
  clearDemoUserStorage()
}

export type BackendSessionCheckResult = {
  ok: boolean
  staff: boolean
  superuser: boolean
  /** Si false, raison lisible (ex: "Backend session missing") */
  message: string
  /** Status HTTP réel de la réponse */
  status: number | null
  raw: ApiCurrentUser | null
}

/**
 * Check de session cookie Django staff DIRECT (PAS SaaS Token DRF).
 *
 * Appelle GET /auth/me/ en forçant :
 *  - credentials: "include" → envoie cookie sessionid Django
 *  - withAuth: false → N'AJOUTE PAS d'header "Authorization: Token ..." (évite
 *    de masquer un manque de session staff par un token SaaS DRF valide)
 *  - logoutOn401: false → ne déconnecte PAS l'utilisateur SaaS si la session
 *    Django n'existe pas.
 *
 * Utilisé par :
 *  - Bouton UI "Check Backend Session" dans Settings > WhatsApp Business
 *  - Post-login check (exigence #7)
 *  - Warning diagnostics si test-connection retourne 401 mais SaaS frontend OK
 */
export async function fetchMeWithSession(
  opts?: ApiRequestOptions
): Promise<BackendSessionCheckResult> {
  const safeOpts: ApiRequestOptions = opts ?? {}
  if (!USE_BACKEND_API) {
    return {
      ok: false,
      staff: false,
      superuser: false,
      message: "Backend API disabled (VITE_USE_BACKEND_API=false).",
      status: null,
      raw: null,
    }
  }
  try {
    const raw = await apiFetch<ApiCurrentUserRaw | ApiCurrentUserRaw[]>(
      "/auth/me/",
      {
        method: "GET",
        query: { page: 1, session_check: 1 },
        // PAS d'Authorization SaaS Token → test purement session cookie Django
        withAuth: false,
        credentials: "include",
        // En cas de 401 : ne PAS déconnecter l'utilisateur SaaS frontend.
        // C'est normal si la session Django staff n'existe pas mais que le SaaS
        // Token DRF, lui, est valide.
        logoutOn401: false,
        ...safeOpts,
      }
    )
    const normalized = normalizeUser(raw)
    const staff = Boolean(normalized?.isStaff)
    const superuser = Boolean(normalized?.isSuperuser)
    const ok = !!normalized && !!normalized.username && (staff || superuser)
    if (ok) {
      return {
        ok: true,
        staff,
        superuser,
        message: superuser
          ? "Backend Superuser Session: Connected"
          : "Backend Staff Session: Connected",
        status: 200,
        raw: normalized,
      }
    }
    return {
      ok: false,
      staff,
      superuser,
      message: normalized
        ? "Backend session exists but user is not staff/superuser."
        : "Backend staff session missing. Please login again from SaaS login.",
      status: 200,
      raw: normalized,
    }
  } catch (err) {
    const anyErr = err as any
    const status = err instanceof ApiError ? err.status : (anyErr as any)?.status ?? null
    if (status === 401) {
      return {
        ok: false,
        staff: false,
        superuser: false,
        message: "Backend staff session missing. Please login again from SaaS login.",
        status: 401,
        raw: null,
      }
    }
    if (status === 403) {
      return {
        ok: false,
        staff: false,
        superuser: false,
        message: "Backend staff session missing (forbidden — not staff/superuser). Please login again from SaaS login.",
        status: 403,
        raw: null,
      }
    }
    const msg = String(
      err instanceof ApiError ? err.message : anyErr?.message ?? "Unknown error"
    )
    return {
      ok: false,
      staff: false,
      superuser: false,
      message: `Backend Staff Session check failed (${status ?? "network"}). ${msg}`,
      status,
      raw: null,
    }
  }
}

export async function fetchMe(
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void
): Promise<ApiAuthResult> {
  if (!USE_BACKEND_API) {
    return { kind: "demo", user: DEFAULT_DEMO_USER, raw: null }
  }
  try {
    const raw = await apiFetch<ApiCurrentUserRaw | ApiCurrentUserRaw[]>("/auth/me/", {
      method: "GET",
      query: { page: 1 },
      withAuth: true,
    })
    const normalized = normalizeUser(raw)
    if (!normalized || !normalized.username) {
      return fallbackWarn("auth/me", { kind: "demo", user: DEFAULT_DEMO_USER, raw: normalized }, new Error("empty user"), notify)
    }
    const demo: DemoUser = {
      name: normalized.fullName || normalized.username || "Staff User",
      email: normalized.email || DEFAULT_DEMO_USER.email,
    }
    return { kind: "backend", user: demo, raw: normalized }
  } catch (err) {
    const status = err instanceof ApiError ? err.status : (err as any)?.status
    if (status === 401 || status === 403) {
      if (status === 401) clearStoredAuth()
      return { kind: "none", user: null, raw: null }
    }
    return fallbackWarn("auth/me", { kind: "demo", user: DEFAULT_DEMO_USER, raw: null }, err, notify)
  }
}

export function mapApiRoleToStaffRole(apiRole: ApiUserRole | undefined): string {
  return apiRole ?? "all_staff"
}
