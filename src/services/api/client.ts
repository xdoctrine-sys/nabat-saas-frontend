import type { ApiPaginated } from "./types"

export const TOKEN_STORAGE_KEY = "NABAT_SAAS_TOKEN"

export const USE_BACKEND_API: boolean =
  (import.meta.env.VITE_USE_BACKEND_API ?? "false") === "true"

export const API_BASE_URL: string = (
  import.meta.env.VITE_API_BASE_URL ?? ""
).replace(/\/+$/, "")

export const API_TIMEOUT_MS: number = Number(
  import.meta.env.VITE_API_TIMEOUT_MS ?? 10000
)

const DEFAULT_HEADERS: Record<string, string> = {
  Accept: "application/json",
}

export interface ApiRequestOptions extends RequestInit {
  timeoutMs?: number
  query?: Record<string, string | number | boolean | null | undefined>
  signal?: AbortSignal
  /** Inclure Authorization token (défaut true) pour appels authentifiés. */
  withAuth?: boolean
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
): Promise<T> {
  if (!USE_BACKEND_API) {
    throw new ApiError(503, path, "Backend API disabled via VITE_USE_BACKEND_API")
  }
  if (!API_BASE_URL) {
    throw new ApiError(503, path, "VITE_API_BASE_URL is not set")
  }

  const {
    timeoutMs = API_TIMEOUT_MS,
    query,
    headers,
    signal: userSignal,
    withAuth = true,
    ...initRest
  } = options

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  const combinedSignal: AbortSignal | undefined =
    userSignal && typeof AbortSignal.any === "function"
      ? (AbortSignal as any).any([userSignal, controller.signal])
      : userSignal ?? controller.signal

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

    if (initRest.body && !(initRest.body instanceof FormData) && typeof initRest.body !== "string") {
      if (!mergedHeaders.has("Content-Type")) {
        mergedHeaders.set("Content-Type", "application/json")
      }
      if (typeof console !== "undefined") {
        try {
          const cloneBody = initRest.body
          const payloadString = typeof cloneBody === "object" ? JSON.stringify(cloneBody) : String(cloneBody)
          console.info("[apiFetch] request", {
            path,
            method: (initRest.method || "GET").toUpperCase(),
            contentType: mergedHeaders.get("content-type") ?? null,
            payload: payloadString,
          })
        } catch {
          void 0
        }
      }
      initRest.body = JSON.stringify(initRest.body)
    }
    if (
      initRest.body &&
      !(initRest.body instanceof FormData) &&
      typeof initRest.body !== "string" &&
      !mergedHeaders.has("Content-Type")
    ) {
      mergedHeaders.set("Content-Type", "application/json")
    }

    const credentialsValue: RequestCredentials | undefined = mergedHeaders.has("Authorization")
      ? undefined
      : (initRest as any).credentials ?? undefined

    const resp = await fetch(url, {
      ...initRest,
      headers: mergedHeaders,
      credentials: credentialsValue ?? (withAuth ? "omit" : "same-origin"),
      signal: combinedSignal,
    })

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
              bodyText: text,
              isJson,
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
      // Session token invalide / expiré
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
    }

    if (!resp.ok) {
      throw new ApiError(
        resp.status,
        url,
        `API ${resp.status} ${resp.statusText} on ${path}`,
        body
      )
    }

    return body as T
  } finally {
    clearTimeout(timer)
  }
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
