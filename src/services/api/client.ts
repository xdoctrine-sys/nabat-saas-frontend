import type { ApiPaginated } from "./types"

export const TOKEN_STORAGE_KEY = "NABAT_SAAS_TOKEN"

export const USE_BACKEND_API: boolean =
  (import.meta.env.VITE_USE_BACKEND_API ?? "false") === "true"

/**
 * EXIGENCE #1 + #5 (env VITE_DEMO_AUTH=false)
 *
 * Si VITE_DEMO_AUTH=false (production):
 *   - Désactive TOUS les fallback demo / mock.
 *   - La SEULE source d'authentification = session Django cookie
 *     (credentials:include pour Set-Cookie sessionid + csrftoken).
 *   - localStorage ne stocke QUE des infos UI non sensibles (user
 *     display name/email cached), mais n'est JAMAIS une preuve d'auth.
 *
 * Défaut: true (comportement legacy / develop local friendly).
 */
export const USE_DEMO_AUTH: boolean =
  (import.meta.env.VITE_DEMO_AUTH ?? "true") === "true"

/**
 * EXIGENCE #7 — Mode temporaire WhatsApp Test Connection :
 *   - true  → "Mode A" simple POST (pas de body, pas de Content-Type → WHATWG
 *             simple request, évite CORS preflight OPTIONS)
 *   - false → "Mode B" standard JSON POST + Content-Type application/json
 *             + body "{}" + X-CSRFToken
 *
 * Défaut true : Mode A (évite les preflight CORS, plus safe pour débugger).
 */
export const WA_TEST_USE_SIMPLE_POST: boolean =
  (import.meta.env.VITE_WA_TEST_SIMPLE_POST ?? "true") === "true"

/**
 * EXIGENCE #9 — Désactive le Service Worker PWA en staging/debug :
 * true → au boot, call service worker unregister + warn console.
 */
export const DISABLE_SW: boolean =
  (import.meta.env.VITE_DISABLE_SW ?? "false") === "true"

export const API_BASE_URL: string = (
  import.meta.env.VITE_API_BASE_URL ?? ""
).replace(/\/+$/, "")

export const API_TIMEOUT_MS: number = Number(
  import.meta.env.VITE_API_TIMEOUT_MS ?? 10000
)

/**
 * EXIGENCE #1 — Infos build stables pour diagnostics Railway frontend
 * (commit hash / timestamp build). Railway / build time à remplacer en vrai par
 * import.meta.env.COMMIT / BUILD_TIME via Vite define, sinon "dev" / Date().
 * Ne JAMAIS logger secrets ici, seulement metadata publique.
 */
export const BUILD_COMMIT: string =
  (import.meta as any).env?.VITE_BUILD_COMMIT ??
  (import.meta as any).env?.COMMIT ??
  (import.meta as any).env?.VITE_VERCEL_GIT_COMMIT_SHA ??
  "dev-local"

export const BUILD_TIMESTAMP: string =
  (import.meta as any).env?.VITE_BUILD_TIMESTAMP ??
  (import.meta as any).env?.BUILD_TIME ??
  new Date().toISOString()

const DEFAULT_HEADERS: Record<string, string> = {
  Accept: "application/json",
}

/**
 * EXIGENCE #8 — Lire cookie csrftoken envoyé par Django via Set-Cookie.
 *
 * Important: ne marche que si le cookie csrftoken est HttpOnly=false
 * (Django CSRF_COOKIE_HTTPONLY=False). Si HttpOnly=true cette fonction
 * retourne null et on log un warning (valeur par défaut null est safe
 * — Django peut rejeter la requête 403 si le header est attendu).
 */
export function readCsrfTokenCookieOrNull(): string | null {
  if (typeof document === "undefined") return null
  try {
    const name = "csrftoken"
    const ca = document.cookie.split(";")
    for (let i = 0; i < ca.length; i++) {
      let c = ca[i]
      while (c.charAt(0) === " ") c = c.substring(1)
      if (c.indexOf(name + "=") === 0) {
        const raw = decodeURIComponent(c.substring(name.length + 1, c.length))
        return raw.length > 0 ? raw : null
      }
    }
  } catch {
    return null
  }
  return null
}

const NON_SAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"])

export interface ApiRequestOptions extends RequestInit {
  timeoutMs?: number
  query?: Record<string, string | number | boolean | null | undefined>
  signal?: AbortSignal
  /** Inclure Authorization token (défaut true) pour appels authentifiés. */
  withAuth?: boolean
  /**
   * Si true : NE JAMAIS ajouter Content-Type: application/json, même si body est fourni
   * (ou si body est absent). Permet d'éviter le preflight CORS OPTIONS sur des
   * endpoints qui acceptent des POST "simples" sans JSON.
   * Défaut : false.
   */
  skipJsonContentType?: boolean
  /**
   * Si true : ne PAS injecter automatiquement X-CSRFToken, même si la méthode
   * est POST/PUT/PATCH/DELETE et que le cookie csrftoken existe. Utilisé pour
   * :
   *   - /api/auth/login/ (pas encore de session / pas besoin CSRF préalable)
   *   - custom endpoints qui ne valident pas CSRF (Django DRF SessionAuthentication
   *     n'exige pas de CSRF quand on utilise Token auth, mais quand on utilise
   *     Session auth Django Admin classiques il en faut).
   *
   * Défaut : false (on injecte X-CSRFToken SI la méthode est non safe ET que
   * readCsrfTokenCookieOrNull() retourne quelque chose).
   */
  skipCsrfHeader?: boolean
  /**
   * Contrôle la déconnexion automatique (clear localStorage token + redirect /login)
   * quand l'appel API retourne HTTP 401 Unauthorized.
   *
   * - true : l'appel déclenche le logout global si 401.
   * - false (défaut) : 401 SEULMENT lève une ApiError. Aucun effet de bord global.
   *
   * Exception : L'endpoint GET /auth/me/ déclenche toujours le logout si 401
   * (c'est l'appel qui teste le token SaaS), SAUF si logoutOn401 explicitement false.
   * Exception 2 : Si le backend retourne { auth_expired: true } dans la réponse,
   * le logout est toujours déclenché (backend informe explicitement que c'est grave).
   *
   * Défaut : false (CONTRAINTE — ne plus déconnecter l'utilisateur SaaS sur un
   * simple 401 d'un endpoint feature / staff-session-only).
   */
  logoutOn401?: boolean
  /**
   * Si true : au lieu de retourner seulement le body T, retourne un wrapper
   * `ApiResponse<T>` qui inclut status HTTP + ok + PRESENCE booléenne safe de
   * headers connus (SET-COOKIE jamais exposé — uniquement sa présence connue
   * via Access-Control-Expose-Headers, sinon false signifie "unknown").
   *
   * Utilisé exclusivement pour :
   *   - Post-login diagnostics (est-ce que /auth/login/ a pu Set-Cookie ?)
   *   - Jamais pour logger / afficher des valeurs d'headers.
   */
  rawResult?: boolean
}

export class ApiError extends Error {
  status: number
  url: string
  responseBody: unknown

  constructor(status: number, url: string, message: string, body?: unknown) {
    super(message)
    this.status = status
    this.url = url
    this.responseBody = body
    this.name = "ApiError"
  }
}

/**
 * Wrapper retourné quand `rawResult: true` est passé à apiFetch().
 *
 * ⚠️ SÉCURITÉ — JAMAIS stocker / afficher / logger les VALEURS brutes des headers
 * (ex: Set-Cookie ne doit JAMAIS être affichées, même tronqué).
 * On expose UNIQUEMENT :
 *   - PRESENCE booléenne de certains headers connus (ex: hasSetCookieHeader)
 *   - Status HTTP + statusText
 *   - Body PARSED (type T — même body que si rawResult=false)
 */
export type ApiResponse<T> = {
  status: number
  statusText: string
  ok: boolean
  /** true si response.headers contient "set-cookie" (note: interdit en CORS sauf
   *  Access-Control-Expose-Headers). Si false → "unknown", pas de conclusion. */
  hasSetCookieHeaderKnown: boolean
  /** true si response.headers contient "x-csrftoken" / "csrftoken" (même limitation) */
  hasCsrfTokenHeaderKnown: boolean
  /** Headers safe list (keys only — NEVER values) */
  headerKeys: string[]
  body: T
}

let onUnauthorizedCallback: (() => void) | null = null

export function setOnUnauthorized(cb: (() => void) | null): void {
  onUnauthorizedCallback = cb
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token)
    else localStorage.removeItem(TOKEN_STORAGE_KEY)
  } catch {
    // ignore storage errors (private mode...)
  }
}

export function clearStoredAuth(): void {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY)
  } catch {
    // ignore
  }
}

export function buildUrl(path: string, query?: ApiRequestOptions["query"]): string {
  const cleanPath = path.startsWith("/") ? path : `/${path}`
  const base = `${API_BASE_URL}/api${cleanPath}`
  if (!query) return base
  const usp = new URLSearchParams()
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null) continue
    usp.set(k, String(v))
  }
  const qs = usp.toString()
  return qs ? `${base}?${qs}` : base
}

export async function apiFetch<T = unknown>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T | ApiResponse<T>> {
  if (!USE_BACKEND_API) {
    throw new ApiError(503, path, "Backend API disabled via VITE_USE_BACKEND_API")
  }
  if (!API_BASE_URL) {
    throw new ApiError(503, path, "VITE_API_BASE_URL is not set")
  }

  // SAFE destructuring — ALWAYS fall back to {} even if options was accidentally undefined.
  const safeOpts: ApiRequestOptions = options ?? {}
  const {
    timeoutMs = API_TIMEOUT_MS,
    query,
    headers,
    signal: userSignal,
    withAuth = true,
    skipJsonContentType = false,
    logoutOn401 = false,
    rawResult = false,
    skipCsrfHeader = false,
    ...initRest
  } = safeOpts

  // Prevent frontend code crash if someone passed undefined signal accidentally.
  // AbortController is created per-call (timeout) — combined with any user signal if defined.
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  let combinedSignal: AbortSignal | undefined
  if (userSignal && typeof AbortSignal.any === "function") {
    try {
      combinedSignal = (AbortSignal as any).any([userSignal, controller.signal])
    } catch {
      combinedSignal = userSignal
    }
  } else {
    combinedSignal = userSignal ?? controller.signal
  }

  try {
    const url = buildUrl(path, query)
    const mergedHeaders = new Headers({ ...DEFAULT_HEADERS })
    if (headers instanceof Headers) {
      headers.forEach((v, k) => mergedHeaders.set(k, v))
    } else if (headers) {
      for (const [k, v] of Object.entries(headers as Record<string, string>)) {
        mergedHeaders.set(k, v)
      }
    }

    if (withAuth && !mergedHeaders.has("Authorization")) {
      const token = getStoredToken()
      if (token) {
        mergedHeaders.set("Authorization", `Token ${token}`)
      }
    }

    // ---- EXIGENCE #8 : Auto-injecter X-CSRFToken si cookie csrftoken existe ----
    // Règles d'injection :
    //   - skipCsrfHeader !== true (pas skip explicit)
    //   - méthode est POST/PUT/PATCH/DELETE (non-safe HTTP)
    //   - readCsrfTokenCookieOrNull() retourne une valeur (HttpOnly=false)
    //   - header X-CSRFToken pas déjà présent
    const methodUpper = String(initRest.method ?? "GET").toUpperCase()
    if (!skipCsrfHeader && NON_SAFE_METHODS.has(methodUpper)) {
      const csrf = readCsrfTokenCookieOrNull()
      if (csrf && !mergedHeaders.has("X-CSRFToken") && !mergedHeaders.has("x-csrftoken")) {
        mergedHeaders.set("X-CSRFToken", csrf)
      }
    }

    const hasBody =
      initRest.body !== undefined &&
      initRest.body !== null &&
      !(initRest.body instanceof FormData) &&
      typeof initRest.body !== "string"

    if (hasBody) {
      if (!skipJsonContentType && !mergedHeaders.has("Content-Type")) {
        mergedHeaders.set("Content-Type", "application/json")
      }
      if (typeof console !== "undefined") {
        try {
          const cloneBody = initRest.body
          const payloadString =
            typeof cloneBody === "object" ? JSON.stringify(cloneBody) : String(cloneBody)
          console.info("[apiFetch] request", {
            path,
            method: (initRest.method || "GET").toUpperCase(),
            contentType: mergedHeaders.get("content-type") ?? null,
            skipJsonContentType: Boolean(skipJsonContentType),
            payloadLength: payloadString.length,
          })
        } catch {
          void 0
        }
      }
      initRest.body = JSON.stringify(initRest.body)
    }

    // Final safety: NEVER add Content-Type: application/json if skipJsonContentType === true
    if (skipJsonContentType) {
      mergedHeaders.delete("Content-Type")
    }

    const credentialsOverride: RequestCredentials | undefined = (initRest as any).credentials

    // -------- EXIGENCE #4 : credentials: "include" PAR DÉFAUT quand USE_BACKEND_API=true --------
    // Production SaaS auth = session Django cookie. Il faut TOUJOURS envoyer
    // et recevoir les cookies (sessionid + csrftoken) quand on appelle le
    // backend nabat.online, sinon :
    //   • POST /auth/login/ ne peut pas Set-Cookie
    //   • GET /auth/me/ ne peut pas envoyer sessionid → 401
    //   • POST /saas/whatsapp/test-connection/ ne peut pas envoyer sessionid → 401
    //
    // Hiérarchie :
    //   1. Si caller a explicitement passé credentials → honorer (permet skipCrendential si nécessaire)
    //   2. Sinon si USE_BACKEND_API === true → credentials:"include" (TOUJOURS cookies)
    //   3. Sinon legacy :
    //        si Authorization present → "omit"
    //        sinon → "same-origin"
    const credentialsValue: RequestCredentials | undefined = (() => {
      if (credentialsOverride) return credentialsOverride
      if (USE_BACKEND_API) return "include"
      return mergedHeaders.has("Authorization") ? "omit" : "same-origin"
    })()

    const resp = await fetch(url, {
      ...initRest,
      headers: mergedHeaders,
      credentials: credentialsValue,
      signal: combinedSignal,
    })

    // ---- SAFE header diagnostics (EXIGENCE Set-Cookie) ----
    // ⚠️ IMPORTANT WHATWG Fetch : Set-Cookie est UNE EN-TÊTE INTERDITE (forbidden
    // response header) et n'est JAMAIS accessible à JS côté client, SANS EXCEPTION,
    // MÊME AVEC Access-Control-Expose-Headers. Voir :
    // https://fetch.spec.whatwg.org/#forbidden-response-header-name
    //
    // Donc `resp.headers.get("set-cookie")` retourne TOUJOURS null côté browser.
    // On LOGGE quand même ce que l'on PEUT savoir, en toute sécurité :
    //   - PRESENCE booléenne (get() !== null) — en pratique false ⇒ unknown
    //   - La LISTE DES NOMS d'headers (resp.headers.forEach)
    //
    // JAMAIS DE LOG DE VALEUR D'HEADER.
    let hasSetCookieHeaderKnown = false
    let hasCsrfTokenHeaderKnown = false
    const headerKeys: string[] = []
    try {
      resp.headers.forEach((_v, k) => {
        const lower = String(k).toLowerCase()
        headerKeys.push(lower)
        if (lower === "set-cookie" && _v !== null && _v !== undefined) {
          hasSetCookieHeaderKnown = true
        }
        if (
          (lower === "x-csrftoken" || lower === "csrftoken" || lower === "x-csrf-token") &&
          _v !== null && _v !== undefined
        ) {
          hasCsrfTokenHeaderKnown = true
        }
      })
      // Fallback si forEach rate
      const scRaw = resp.headers.get("set-cookie")
      if (scRaw !== null && scRaw !== undefined) hasSetCookieHeaderKnown = true
      const csrfRaw =
        resp.headers.get("x-csrftoken") ??
        resp.headers.get("csrftoken") ??
        resp.headers.get("x-csrf-token")
      if (csrfRaw !== null && csrfRaw !== undefined) hasCsrfTokenHeaderKnown = true
    } catch {
      hasSetCookieHeaderKnown = false
      hasCsrfTokenHeaderKnown = false
    }

    const isJson =
      resp.headers.get("content-type")?.toLowerCase().includes("application/json") ?? false

    let body: unknown = undefined
    if (resp.status !== 204) {
      try {
        const text = await resp.text()
        const contentType = resp.headers.get("content-type")
        if (typeof console !== "undefined") {
          try {
            console.info("[apiFetch] response", {
              path,
              status: resp.status,
              statusText: resp.statusText,
              contentType: contentType ?? null,
              isJson,
              bodyTextLength: text.length,
            })
          } catch {
            void 0
          }
        }
        if (text) {
          if (isJson) {
            try {
              body = JSON.parse(text)
            } catch (parseErr) {
              if (typeof console !== "undefined") {
                try {
                  console.warn("[apiFetch] JSON parse failed on supposedly JSON response", {
                    path,
                    status: resp.status,
                    contentType,
                    text,
                    parseErr,
                  })
                } catch {
                  void 0
                }
              }
              body = { detail: text }
            }
          } else {
            body = text
          }
        } else {
          body = undefined
        }
      } catch {
        body = undefined
      }
    }

    if (resp.status === 401) {
      // Detect explicit backend flag "auth_expired: true" (body may be obj / array / string)
      let backendAuthExpired = false
      try {
        if (
          body &&
          typeof body === "object" &&
          !Array.isArray(body) &&
          (body as any).auth_expired === true
        ) {
          backendAuthExpired = true
        }
      } catch {
        backendAuthExpired = false
      }

      // Whitelist pattern: call is GET /auth/me/ (the SaaS Token health endpoint)
      const method = String(initRest.method ?? "GET").toUpperCase()
      const cleanPath = String(path).replace(/^\/+|\/+$/g, "")
      const isAuthMe =
        /auth\/me\/?$/.test(cleanPath) && (method === "GET" || method === "HEAD")

      // 3 conditions to trigger global logout + redirect /login (EXIGENCE #2):
      //   1. Caller explicitly set logoutOn401=true, OR
      //   2. This is the whitelisted GET /auth/me/ call AND caller did not
      //      explicitly disable logout with logoutOn401=false, OR
      //   3. Backend explicitly returned { auth_expired: true }.
      const shouldLogoutGlobally =
        logoutOn401 === true ||
        backendAuthExpired === true ||
        (isAuthMe && !(logoutOn401 === false))

      if (typeof console !== "undefined") {
        try {
          console.info("[apiFetch] 401 decision", {
            path,
            method,
            isAuthMe,
            backendAuthExpired,
            callerOption_logoutOn401: logoutOn401,
            withAuth,
            shouldLogoutGlobally,
          })
        } catch {
          void 0
        }
      }

      if (shouldLogoutGlobally) {
        // Token SaaS invalide / expiré / backend dit auth_expired
        if (withAuth) clearStoredAuth()
        const cb = onUnauthorizedCallback
        // Defer pour ne pas bloquer le throw de l'appelant
        queueMicrotask(() => {
          try {
            cb?.()
          } catch {
            /* ignore */
          }
        })
      } else {
        // 401 feature endpoint (e.g. Django staff-session only /test-connection/)
        // → NE PAS clearStoredAuth, NE PAS redirect /login.
        // Just throw ApiError as any other HTTP error; callers show toast.
        if (typeof console !== "undefined") {
          try {
            console.info(
              "[apiFetch] 401 ignored (no global logout): feature endpoint with missing backend auth context",
              { path, method, withAuth }
            )
          } catch {
            void 0
          }
        }
      }
    }

    if (!resp.ok) {
      throw new ApiError(
        resp.status,
        url,
        `API ${resp.status} ${resp.statusText} on ${path}`,
        body
      )
    }

    if (rawResult) {
      const wrapped: ApiResponse<T> = {
        status: resp.status,
        statusText: resp.statusText,
        ok: resp.ok,
        hasSetCookieHeaderKnown,
        hasCsrfTokenHeaderKnown,
        headerKeys: [...new Set(headerKeys)].sort(),
        body: body as T,
      }
      return wrapped as ApiResponse<T>
    }

    return body as T
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Helper pour envoyer une requête "simple" (pas de preflight CORS) SANS body
 * et SANS Content-Type: application/json.
 *
 * Spécialement pour des endpoints comme POST /test-connection/ où le body
 * est inutile (backend teste juste ses variables d'environnement) mais où
 * ajouter Content-Type: application/json ou un body {} déclencherait un
 * OPTIONS preflight qui peut casser CORS.
 *
 * Garantit :
 *  - method: POST (défaut, surchargeable)
 *  - headers: { Accept: "application/json" } SEULEMENT
 *  - credentials: "include" (envoie cookies de session Django)
 *  - pas de Content-Type
 *  - pas de body
 *  - timeout + gestion d'erreur identiques à apiFetch
 */
export async function apiFetchNoBody<T = unknown>(
  path: string,
  options: Omit<ApiRequestOptions, "body" | "skipJsonContentType"> = {}
): Promise<T> {
  const safeOpts: ApiRequestOptions = options ?? {}
  const explicitCredentials: RequestCredentials | undefined = (safeOpts as any).credentials
  return apiFetch<T>(path, {
    ...safeOpts,
    // FORCER "no body" + "no content-type JSON header"
    body: undefined,
    skipJsonContentType: true,
    // credentials override: DEFAULT "include" pour cet helper (session cookie auth)
    credentials: explicitCredentials ?? "include",
    // Ne PAS envoyer Authorization Token header → évite preflight CORS
    withAuth: safeOpts.withAuth ?? false,
  })
}

export function isPaginated<T>(v: unknown): v is ApiPaginated<T> {
  return !!v && typeof v === "object" && "results" in (v as object) && "count" in (v as object)
}

export function fallbackWarn<T>(
  label: string,
  fallbackValue: T,
  err: unknown,
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void
): T {
  const msg = err instanceof Error ? err.message : String(err)
  console.warn(`[api:fallback] ${label} — using mock fallback. Reason: ${msg}`)
  if (notify) {
    try {
      notify("API Fallback", `${label} failed. Using demo data. (${msg.slice(0, 80)})`, "default")
    } catch {}
  }
  return fallbackValue
}

export function normalizeArrayResponse<T = unknown>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[]
  if (data && typeof data === "object") {
    const o = data as Record<string, unknown>
    if (Array.isArray(o.results)) return o.results as T[]
    if (Array.isArray(o.products)) return o.products as T[]
    if (Array.isArray(o.items)) return o.items as T[]
    if (Array.isArray(o.data)) return o.data as T[]
  }
  return []
}
