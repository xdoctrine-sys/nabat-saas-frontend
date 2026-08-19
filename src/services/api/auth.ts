import type { DemoUser } from "@/lib/demo-auth"
import { DEMO_CREDENTIALS, STORAGE_KEY as DEMO_USER_STORAGE_KEY } from "@/lib/demo-auth"
import {
  apiFetch,
  USE_BACKEND_API,
  fallbackWarn,
  setStoredToken,
  clearStoredAuth,
  ApiError,
  type ApiRequestOptions,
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

export type BackendLoginResult =
  | { success: true; kind: "backend"; token: string; user: DemoUser; raw: ApiCurrentUser | null }
  | { success: false; kind: "backend"; error: string; code: "invalid" | "forbidden" | "error" }
  | { success: boolean; kind: "demo"; error?: string }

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
    return { success: false, kind: "demo", error: "Backend API disabled" }
  }
  const payload: ApiLoginRequestBody = { username: username.trim(), password }
  try {
    const resp = await apiFetch<ApiLoginResponseBody>("/auth/login/", {
      method: "POST",
      withAuth: false,
      body: JSON.stringify(payload),
      headers: { "Content-Type": "application/json" },
      // Login call may legitimately return 401 (bad credentials) — NEVER global logout on this path.
      logoutOn401: false,
    })
    const token = extractLoginToken(resp)
    if (!token) {
      return {
        success: false,
        kind: "backend",
        error: "Invalid response from server (missing token).",
        code: "error",
      }
    }
    const normalized = extractLoginUser(resp)
    setStoredToken(token)
    const demo: DemoUser = normalized
      ? {
          name: normalized.fullName || normalized.username || DEFAULT_DEMO_USER.name,
          email: normalized.email || username,
        }
      : { name: username, email: username }
    persistDemoUser(demo)

    // Exigence #7 : Après login success, tester GET /api/auth/me/ avec credentials:
    // "include" pour vérifier que la session cookie Django STAFF est bien aussi
    // présente (indépendante du SaaS Token DRF).
    // Best-effort, ne casse pas le login si le check échoue.
    try {
      const backendSessionOk = await fetchMeWithSession()
      if (typeof console !== "undefined") {
        try {
          console.info("[auth:login] post-login backend session check", {
            success: backendSessionOk.ok,
            staff: backendSessionOk.staff,
            message: backendSessionOk.message,
          })
        } catch {
          void 0
        }
      }
    } catch (postLoginErr) {
      if (typeof console !== "undefined") {
        try {
          console.warn("[auth:login] post-login session check failed (non-fatal)", postLoginErr)
        } catch {
          void 0
        }
      }
    }

    return { success: true, kind: "backend", token, user: demo, raw: normalized }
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
      await apiFetch("/auth/logout/", { method: "POST", withAuth: true })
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
        : "Backend session missing. Please login with Django staff session.",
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
        message: "Backend Staff Session: Missing (no Django session cookie).",
        status: 401,
        raw: null,
      }
    }
    if (status === 403) {
      return {
        ok: false,
        staff: false,
        superuser: false,
        message: "Backend Staff Session: forbidden (not staff/superuser).",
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
