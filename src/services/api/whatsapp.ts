import {
  apiFetch,
  USE_BACKEND_API,
  USE_DEMO_AUTH as _USE_DEMO_AUTH,
  WA_TEST_USE_SIMPLE_POST,
  fallbackWarn,
  buildUrl,
  ApiError,
  type ApiRequestOptions,
} from "./client"
import { fetchMeWithSession } from "./auth"
import type {
  WhatsAppConnectionStatus,
  WhatsAppBackendSecretStatus,
  WhatsAppWebhookStatus,
  WhatsAppWebhookEventType,
} from "@/settings/whatsapp-settings"
void _USE_DEMO_AUTH

/* =========================================================================
   RUNTIME SECURITY GUARD — WhatsApp secrets must NEVER reach the frontend.
   VITE_WHATSAPP_ACCESS_TOKEN / VITE_WHATSAPP_APP_SECRET in .env are a
   SECURITY VIOLATION and will be blocked at runtime with loud logs.
   =======================================================================*/
;(function runtimeWhatsAppSecretGuard() {
  const env = import.meta.env as Record<string, unknown>
  const forbiddenKeys = [
    "VITE_WHATSAPP_ACCESS_TOKEN",
    "VITE_WHATSAPP_APP_SECRET",
    "VITE_WHATSAPP_WABA_ID",
    "VITE_WHATSAPP_PHONE_NUMBER_ID",
    "VITE_WHATSAPP_VERIFY_TOKEN",
    "VITE_WHATSAPP_SYSTEM_USER_TOKEN",
    "VITE_WHATSAPP_SIGNING_KEY",
  ]
  const violations: string[] = []
  for (const k of forbiddenKeys) {
    const v = env[k]
    if (typeof v === "string" && v.trim().length > 0) {
      violations.push(k)
    }
  }
  if (violations.length > 0) {
    // eslint-disable-next-line no-console
    console.error(
      "%c[SECURITY VIOLATION] WhatsApp secrets detected in frontend VITE env variables.",
      "color:#fff;background:#c0392b;font-weight:bold;padding:4px 8px;border-radius:4px;"
    )
    // eslint-disable-next-line no-console
    console.error(
      "Keys present:",
      violations,
      "— DELETE THESE IMMEDIATELY from .env and CI secrets. Secrets belong on Django/Railway backend only."
    )
    try {
      // Deafening dev warning: append to document body so it's impossible to miss.
      if (typeof window !== "undefined" && typeof document !== "undefined") {
        const banner = document.createElement("div")
        banner.setAttribute("data-wa-secret-violation", "1")
        banner.style.position = "fixed"
        banner.style.top = "0"
        banner.style.left = "0"
        banner.style.right = "0"
        banner.style.zIndex = "999999"
        banner.style.background = "#b91c1c"
        banner.style.color = "#fff"
        banner.style.padding = "8px 16px"
        banner.style.fontFamily = "monospace"
        banner.style.fontSize = "12px"
        banner.style.fontWeight = "bold"
        banner.style.borderBottom = "2px solid #7f1d1d"
        banner.textContent = `[SECURITY] Delete VITE_WHATSAPP_* secrets from frontend .env NOW → ${violations.join(", ")}`
        document.documentElement.prepend(banner)
      }
    } catch {
      // ignore DOM errors
    }
  }
})()

/* =========================================================================
   BACKEND RAW TYPES (snake_case — exactly what Django returns)
   =======================================================================*/

export interface ApiWhatsAppSecretStatusRaw {
  key: string
  present?: boolean | null
  configured?: boolean | null
  masked?: string | null
}

export interface ApiWhatsAppStatusRaw {
  connected: boolean
  connection_status?: string | null
  error_message?: string | null
  webhook_configured: boolean
  business_number?: string | null
  waba_id_masked?: string | null
  phone_number_id_masked?: string | null
  meta_app_id_masked?: string | null
  graph_api_version?: string | null
  last_connected_at?: string | null
  secrets_status?: ApiWhatsAppSecretStatusRaw[] | null
}

export interface ApiWhatsAppTestConnectionRaw {
  success: boolean
  message: string
  tested_at?: string | null
  connection_snapshot?: ApiWhatsAppStatusRaw | null
}

/* =========================================================================
   REFRESH ENDPOINT — POST /saas/whatsapp/status/refresh/ (backend source of truth meta check)
   =======================================================================*/

export interface ApiWhatsAppStatusRefreshRaw {
  // Same fields as ApiWhatsAppStatusRaw — backend returns refreshed status snapshot.
  connected: boolean
  connection_status?: string | null
  error_message?: string | null
  webhook_configured: boolean
  business_number?: string | null
  waba_id_masked?: string | null
  phone_number_id_masked?: string | null
  meta_app_id_masked?: string | null
  graph_api_version?: string | null
  last_connected_at?: string | null
  secrets_status?: ApiWhatsAppSecretStatusRaw[] | null
  // Refresh diagnostics — SAFE, NEVER contains tokens/secrets, just http/code booleans.
  refresh_executed?: boolean | null
  save_ok?: boolean | null
  refresh_meta_http_status?: number | null
  refresh_meta_code?: string | null
  refresh_meta_error_safe?: string | null
}

export interface WhatsAppStatusRefreshDiagnostics {
  refresh_executed: boolean
  save_ok: boolean
  refresh_meta_http_status: number | null
  refresh_meta_code: string | null
  refresh_meta_error_safe: string | null
}

export interface WhatsAppStatusRefreshResult extends WhatsAppStatusBundle {
  diagnostics: WhatsAppStatusRefreshDiagnostics
}

export interface ApiWhatsAppWebhookStatusRaw {
  url: string
  verification_status: string
  last_received_at?: string | null
  verify_token_masked?: string | null
  events?: Partial<Record<WhatsAppWebhookEventType, boolean>> | null
  health?: {
    received_24h?: number | null
    errors_24h?: number | null
    signature_valid?: boolean | null
  } | null
}

/* =========================================================================
   MAPPERS — raw (snake_case) → UI (camelCase)
   =======================================================================*/

const ALLOWED_SECRET_KEYS: WhatsAppBackendSecretStatus["key"][] = [
  "WHATSAPP_ACCESS_TOKEN",
  "WHATSAPP_WABA_ID",
  "WHATSAPP_PHONE_NUMBER_ID",
  "WHATSAPP_APP_SECRET",
  "WHATSAPP_VERIFY_TOKEN",
]

function mapSecretKey(rawKey: string): WhatsAppBackendSecretStatus["key"] | null {
  const match = ALLOWED_SECRET_KEYS.find((k) => k.toLowerCase() === rawKey.toLowerCase())
  return match ?? null
}

export function mapSecretsRawToUi(
  raw: ApiWhatsAppSecretStatusRaw[] | null | undefined,
  fallbacks: WhatsAppBackendSecretStatus[]
): WhatsAppBackendSecretStatus[] {
  if (!Array.isArray(raw) || raw.length === 0) return fallbacks
  const fromApi: WhatsAppBackendSecretStatus[] = raw
    .map((r): WhatsAppBackendSecretStatus | null => {
      const key = mapSecretKey(String(r.key ?? ""))
      if (!key) return null
      const present =
        typeof r.present === "boolean"
          ? r.present
          : typeof r.configured === "boolean"
            ? r.configured
            : false
      const maskedRaw = r.masked
      const masked =
        typeof maskedRaw === "string" && maskedRaw.trim().length > 0
          ? maskedRaw
          : undefined
      return { key, configured: Boolean(present), masked }
    })
    .filter((x): x is WhatsAppBackendSecretStatus => !!x)
  if (fromApi.length === 0) return fallbacks
  // Backend may return a subset — merge with fallbacks so all 5 slots render.
  const seen = new Set(fromApi.map((s) => s.key))
  const merged = fromApi.slice()
  for (const fb of fallbacks) if (!seen.has(fb.key)) merged.push(fb)
  return merged
}

export type DerivedConnectionStatus = NonNullable<
  WhatsAppConnectionStatus["connectionStatus"]
>

function deriveConnectionStatus(
  raw: ApiWhatsAppStatusRaw,
  secrets: WhatsAppBackendSecretStatus[]
): DerivedConnectionStatus {
  // Highest priority: backend string field (source of truth per bug report).
  const csRaw = String(raw.connection_status ?? "").toLowerCase().trim()
  if (csRaw === "connected") {
    // Check if partially configured (warning state).
    const fullyConfigured = secrets.every((s) => s.configured)
    if (fullyConfigured && Boolean(raw.webhook_configured)) return "CONNECTED"
    return "CONNECTED_PARTIAL"
  }
  if (csRaw === "connected_partial" || csRaw === "partial" || csRaw === "degraded") {
    return "CONNECTED_PARTIAL"
  }
  if (csRaw === "error" || csRaw === "failed" || csRaw === "disconnected") {
    return "ERROR"
  }
  if (csRaw === "not_configured" || csRaw === "unconfigured") {
    return "NOT_CONFIGURED"
  }
  // Fallback: derive from boolean fields.
  if (Boolean(raw.connected) === true) {
    const fullyConfigured = secrets.every((s) => s.configured)
    if (fullyConfigured && Boolean(raw.webhook_configured)) return "CONNECTED"
    return "CONNECTED_PARTIAL"
  }
  if (raw.error_message) return "ERROR"
  return "NOT_CONFIGURED"
}

export function mapStatusRawToUi(
  raw: ApiWhatsAppStatusRaw | null | undefined,
  fallback: WhatsAppConnectionStatus,
  secrets: WhatsAppBackendSecretStatus[] = []
): WhatsAppConnectionStatus {
  if (!raw || typeof raw !== "object") return fallback
  const connectionStatus = deriveConnectionStatus(raw, secrets)
  return {
    connected: Boolean(raw.connected) || connectionStatus === "CONNECTED" || connectionStatus === "CONNECTED_PARTIAL",
    connectionStatus,
    errorMessage: raw.error_message ?? undefined,
    webhookConfigured: Boolean(raw.webhook_configured),
    businessNumber: raw.business_number ?? undefined,
    wabaIdMasked: raw.waba_id_masked ?? undefined,
    phoneNumberIdMasked: raw.phone_number_id_masked ?? undefined,
    metaAppIdMasked: raw.meta_app_id_masked ?? undefined,
    graphApiVersion: raw.graph_api_version ?? fallback.graphApiVersion,
    lastConnectedAt: raw.last_connected_at ?? undefined,
  }
}

function mapVerificationStatus(
  raw: string | null | undefined
): WhatsAppWebhookStatus["verificationStatus"] {
  switch (String(raw ?? "").toUpperCase()) {
    case "VERIFIED":
      return "VERIFIED"
    case "PENDING":
      return "PENDING"
    case "FAILED":
    case "ERROR":
      return "FAILED"
    default:
      return "NOT_CONFIGURED"
  }
}

export function mapWebhookRawToUi(
  raw: ApiWhatsAppWebhookStatusRaw | null | undefined,
  fallback: WhatsAppWebhookStatus
): WhatsAppWebhookStatus {
  if (!raw || typeof raw !== "object") return fallback
  return {
    url: String(raw.url ?? fallback.url),
    verificationStatus: mapVerificationStatus(raw.verification_status),
    lastReceivedAt: raw.last_received_at ?? undefined,
    events: {
      messages: Boolean(raw.events?.messages ?? fallback.events?.messages ?? false),
      message_statuses: Boolean(
        raw.events?.message_statuses ?? fallback.events?.message_statuses ?? false
      ),
      template_status_updates: Boolean(
        raw.events?.template_status_updates ??
          fallback.events?.template_status_updates ??
          false
      ),
    },
  }
}

/* =========================================================================
   API CALLS
   =======================================================================*/

const SECRET_KEYS_ORDER: WhatsAppBackendSecretStatus["key"][] = [
  "WHATSAPP_ACCESS_TOKEN",
  "WHATSAPP_WABA_ID",
  "WHATSAPP_PHONE_NUMBER_ID",
  "WHATSAPP_APP_SECRET",
  "WHATSAPP_VERIFY_TOKEN",
]
const DEFAULT_SECRETS_FALLBACK: WhatsAppBackendSecretStatus[] = SECRET_KEYS_ORDER.map(
  (key) => ({ key, configured: false })
)

export interface WhatsAppStatusBundle {
  connection: WhatsAppConnectionStatus
  secrets: WhatsAppBackendSecretStatus[]
}

export async function getWhatsAppStatus(
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void,
  opts?: ApiRequestOptions
): Promise<WhatsAppStatusBundle> {
  const fallbackConnection: WhatsAppConnectionStatus = {
    connected: false,
    webhookConfigured: false,
    graphApiVersion: "v20.0",
    connectionStatus: "NOT_CONFIGURED",
  }
  if (!USE_BACKEND_API) {
    return {
      connection: fallbackConnection,
      secrets: DEFAULT_SECRETS_FALLBACK.slice(),
    }
  }
  try {
    const raw = await apiFetch<ApiWhatsAppStatusRaw>("/saas/whatsapp/status/", {
      method: "GET",
      ...opts,
    })
    const secrets = mapSecretsRawToUi(raw?.secrets_status, DEFAULT_SECRETS_FALLBACK.slice())
    const connection = mapStatusRawToUi(raw, fallbackConnection, secrets)
    if (typeof console !== "undefined") {
      try {
        console.info("[wa:api] status ok", {
          connection_status: raw?.connection_status ?? null,
          bool_connected: raw?.connected,
          derived: connection.connectionStatus,
          webhook_configured: raw?.webhook_configured,
          secrets_count: secrets.length,
          secrets_configured: secrets.filter((s) => s.configured).length,
          has_error_message: Boolean(connection.errorMessage),
        })
      } catch {
        void 0
      }
    }
    return { connection, secrets }
  } catch (err) {
    return fallbackWarn(
      "WhatsApp Status",
      {
        connection: fallbackConnection,
        secrets: DEFAULT_SECRETS_FALLBACK.slice(),
      },
      err,
      notify
    )
  }
}

/* -------------------------------------------------------------------------
   refreshWhatsAppStatus — BUTTON ONLY (not initial load)
   Appelle POST /saas/whatsapp/status/refresh/ → backend exécute un vrai check Meta Cloud API
   (bypass cache). Retourne le même shape que /status/ + les diagnostics
   refresh_executed / save_ok / refresh_meta_http_status / refresh_meta_code.
   ------------------------------------------------------------------------- */
export async function refreshWhatsAppStatus(
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void,
  opts?: ApiRequestOptions
): Promise<WhatsAppStatusRefreshResult> {
  const fallbackConnection: WhatsAppConnectionStatus = {
    connected: false,
    webhookConfigured: false,
    graphApiVersion: "v20.0",
    connectionStatus: "NOT_CONFIGURED",
  }
  const fallbackDiagnostics: WhatsAppStatusRefreshDiagnostics = {
    refresh_executed: false,
    save_ok: false,
    refresh_meta_http_status: null,
    refresh_meta_code: null,
    refresh_meta_error_safe: null,
  }
  if (!USE_BACKEND_API) {
    return {
      connection: fallbackConnection,
      secrets: DEFAULT_SECRETS_FALLBACK.slice(),
      diagnostics: fallbackDiagnostics,
    }
  }
  // Exigence #2 + #3: POST /status/refresh/, credentials:include (DEFAULT USE_BACKEND_API)
  // Exigence #5: console safe [wa:refresh] calling + response.
  if (typeof console !== "undefined") {
    try {
      console.info("[wa:refresh] calling /saas/whatsapp/status/refresh/")
    } catch {
      void 0
    }
  }
  try {
    const raw = await apiFetch<ApiWhatsAppStatusRefreshRaw>(
      "/saas/whatsapp/status/refresh/",
      {
        method: "POST",
        ...opts,
        // Pas de body JSON pour éviter preflight inutile, backend doit accepter POST vide.
        // Si backend a besoin d'un body vide JSON, il faut overrider ici avec body:{}.
        // Mais actuel: Mode A WHATWG simple request → pas Content-Type → pas OPTIONS.
        skipJsonContentType: true,
        skipCsrfHeader: true,
      }
    )
    const secrets = mapSecretsRawToUi(
      raw?.secrets_status ?? null,
      DEFAULT_SECRETS_FALLBACK.slice()
    )
    const connection = mapStatusRawToUi(
      raw as unknown as ApiWhatsAppStatusRaw,
      fallbackConnection,
      secrets
    )
    const diagnostics: WhatsAppStatusRefreshDiagnostics = {
      refresh_executed: Boolean(raw?.refresh_executed ?? false),
      save_ok: Boolean(raw?.save_ok ?? false),
      refresh_meta_http_status:
        typeof raw?.refresh_meta_http_status === "number" ? raw.refresh_meta_http_status : null,
      refresh_meta_code:
        typeof raw?.refresh_meta_code === "string" && raw.refresh_meta_code.trim().length > 0
          ? raw.refresh_meta_code
          : null,
      refresh_meta_error_safe:
        typeof raw?.refresh_meta_error_safe === "string" &&
        raw.refresh_meta_error_safe.trim().length > 0
          ? raw.refresh_meta_error_safe
          : null,
    }
    // Exigence #5 + #7: console safe response.
    if (typeof console !== "undefined") {
      try {
        console.info("[wa:refresh] response", {
          connection_status: raw?.connection_status ?? null,
          refresh_executed: diagnostics.refresh_executed,
          save_ok: diagnostics.save_ok,
          refresh_meta_http_status: diagnostics.refresh_meta_http_status,
          refresh_meta_code: diagnostics.refresh_meta_code,
        })
      } catch {
        void 0
      }
      // Exigence #7: si save_ok=false ou meta_http_status ou meta_error_safe → warn.
      if (
        diagnostics.save_ok === false ||
        diagnostics.refresh_meta_http_status !== null ||
        diagnostics.refresh_meta_error_safe !== null
      ) {
        try {
          console.warn("[wa:refresh] backend diagnostics", diagnostics)
        } catch {
          void 0
        }
      }
    }
    return { connection, secrets, diagnostics }
  } catch (err) {
    if (typeof console !== "undefined") {
      try {
        const msg = err instanceof Error ? err.message : String(err)
        console.warn("[wa:refresh] error", msg)
      } catch {
        void 0
      }
    }
    return fallbackWarn(
      "WhatsApp Refresh Status",
      {
        connection: fallbackConnection,
        secrets: DEFAULT_SECRETS_FALLBACK.slice(),
        diagnostics: fallbackDiagnostics,
      },
      err,
      notify
    ) as Promise<WhatsAppStatusRefreshResult>
  }
}

export interface WhatsAppTestConnectionResult {
  success: boolean
  message: string
  testedAt: string | null
  bundle?: WhatsAppStatusBundle | null
  rawMessage?: string | null
  /** Status HTTP de la réponse (si erreur). Null si succès ou réseau. */
  httpStatus?: number | null
  /** True si échec car session cookie STAFF Django absente (401). */
  backendSessionMissing?: boolean
}

export async function postTestConnection(
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void,
  opts?: ApiRequestOptions
): Promise<WhatsAppTestConnectionResult> {
  // SAFE defaults — NEVER read opts.x directly without null-coalescing first.
  const safeOpts: ApiRequestOptions = opts ?? {}

  if (!USE_BACKEND_API) {
    return {
      success: false,
      message:
        "Backend API désactivé (VITE_USE_BACKEND_API=false). Impossible de tester la connexion Meta.",
      testedAt: null,
    }
  }

  const path = "/saas/whatsapp/test-connection/"
  try {
    const url = buildUrl(path)

    // EXIGENCE #10 — diagnostic: JSON body {} + Content-Type:application/json + X-CSRFToken auto-injecté
    if (typeof console !== "undefined") {
      try {
        console.info("[wa:test-connection]", {
          url,
          method: "POST",
          hasBody: true,
          body: "{}",
          contentType: "application/json",
          credentials: "include",
          xCsrfInjectedByClient: true, // auto-injecté via client.readCsrfTokenCookieOrNull() si cookie csrftoken existe
        })
      } catch {
        void 0
      }
    }

    // -------- EXIGENCE #9 : PRE-CHECK BACKEND SESSION --------
    // Avant POST /test-connection/ faire /api/auth/me/.
    // Si /auth/me != 200 : Afficher "Backend Staff Session Missing — please login again."
    // Ne PAS appeler test-connection.
    let sessionPreCheckMissing = false
    let sessionPreCheckStatus: number | null = null
    try {
      const preRes = await fetchMeWithSession()
      sessionPreCheckStatus = preRes.status
      // Pre-check = ok seulement si preRes.status === 200 ET preRes.ok (is_staff / is_superuser)
      if (!preRes.ok || preRes.status !== 200) {
        sessionPreCheckMissing = true
        if (typeof console !== "undefined") {
          try {
            console.info(
              "[wa:test-auth] pre-check /auth/me credentials:include failed, skipping POST /test-connection/",
              {
                hasCookieHeaderKnown: false,
                preCheckStatus: sessionPreCheckStatus,
                preCheckMessage: preRes.message.slice(0, 240),
                reason:
                  preRes.status === 401
                    ? "backend_session_missing"
                    : preRes.status === 403
                      ? "not_staff_superuser"
                      : preRes.status !== 200
                        ? "auth_me_not_200"
                        : "precheck_fail",
              }
            )
          } catch {
            void 0
          }
        }
        // EXIGENCE #5 — toast message EXACT demandé par spec (plus /admin/ — seulement SaaS login)
        const msg =
          preRes.status === 401
            ? "Backend staff session missing. Please login again from SaaS."
            : preRes.status !== 200
              ? "Backend staff session missing. Please login again from SaaS. (non-200 /api/auth/me/)"
              : preRes.message ?? "Backend staff session missing. Please login again from SaaS."
        if (typeof notify === "function") {
          try {
            notify("WhatsApp Backend Session Missing", msg, "destructive")
          } catch {
            void 0
          }
        }
        return {
          success: false,
          message: msg,
          testedAt: null,
          rawMessage: msg,
          httpStatus: sessionPreCheckStatus,
          backendSessionMissing: true,
          skippedTestConnectionBecauseSessionMissing: true as const,
        }
      }
      if (typeof console !== "undefined") {
        try {
          console.info(
            "[wa:test-auth] pre-check /auth/me credentials:include OK (200 + staff) → proceeding POST /test-connection/",
            {
              hasCookieHeaderKnown: false,
              preCheckStatus: sessionPreCheckStatus,
              preCheckStaff: preRes.staff,
              preCheckSuperuser: preRes.superuser,
            }
          )
        } catch {
          void 0
        }
      }
    } catch (preErr) {
      sessionPreCheckMissing = true
      sessionPreCheckStatus =
        preErr instanceof Error && "status" in (preErr as any)
          ? Number((preErr as any).status)
          : null
      if (typeof console !== "undefined") {
        try {
          console.warn(
            "[wa:test-auth] pre-check /auth/me exception → skipping POST /test-connection/",
            preErr
          )
        } catch {
          void 0
        }
      }
      // EXIGENCE #5 — toast EXACT demandé en cas d'erreur inattendue sur le check
      const msg =
        preErr instanceof Error && (preErr as any).status === 401
          ? "Backend staff session missing. Please login again from SaaS."
          : "Backend staff session missing. Please login again from SaaS."
      if (typeof notify === "function") {
        try {
          notify("WhatsApp Backend Session Missing", msg, "destructive")
        } catch {
          void 0
        }
      }
      return {
        success: false,
        message: msg,
        testedAt: null,
        rawMessage: msg,
        httpStatus: sessionPreCheckStatus,
        backendSessionMissing: true,
        skippedTestConnectionBecauseSessionMissing: true as const,
      }
    }
    void sessionPreCheckMissing

    // -------- EXIGENCE #7 + #10 : Mode A/B WhatsApp Test Connection --------
    //
    // Variable globale VITE_WA_TEST_SIMPLE_POST contrôle le mode :
    //
    // MODE A — true (défaut true, évite CORS preflight OPTIONS) :
    //   POST /saas/whatsapp/test-connection/
    //   credentials: "include"
    //   headers: Accept: application/json seulement
    //   PAS de body
    //   PAS de Content-Type
    //
    // MODE B — false (JSON POST + CSRF) :
    //   POST /saas/whatsapp/test-connection/
    //   credentials: "include"
    //   headers:
    //     Accept: application/json
    //     Content-Type: application/json
    //     X-CSRFToken: <csrftoken> — auto-injecté par client
    //   body: "{}"
    //
    // → EXIGENCE #10 désactive les fallback mock — erreur backend réelle seulement.
    const isModeA = Boolean(WA_TEST_USE_SIMPLE_POST)
    if (typeof console !== "undefined") {
      try {
        console.info("[wa:test-connection] mode", {
          mode: isModeA ? "A (simple POST — no JSON body / no Content-Type / no preflight)" : "B (JSON POST body {} + Content-Type + X-CSRFToken)",
          waTestUseSimplePost: WA_TEST_USE_SIMPLE_POST,
        })
      } catch {
        void 0
      }
    }

    let raw: ApiWhatsAppTestConnectionRaw
    try {
      if (isModeA) {
        // ---- Mode A : simple request WHATWG (pas de Content-Type, pas body) ----
        // On utilise pas apiFetchNoBody helper (pas importé, on écrit explicitement).
        // Ce mode est PLUS SAFE car il N'ENGENDRE PAS de preflight CORS OPTIONS.
        // Permet de confirmer rapidement si la session Django STAFF cookie est OK
        // avant d'activer le mode B JSON+CSRF qui requiert preflight CORS valide (back).
        raw = await apiFetch<ApiWhatsAppTestConnectionRaw>(path, {
          method: "POST",
          // Honor any caller overrides signal/timeoutMs/query...
          ...safeOpts,
          // credentials include garanti par client default si USE_BACKEND_API=true,
          // on explicitise quand même ici pour être 100% sûr.
          credentials: "include",
          // MODE A : PAS de body
          body: undefined,
          // MODE A : PAS de Content-Type (Accept set par DEFAULT_HEADERS seulement)
          skipJsonContentType: true,
          // STAFF session cookie seulement — PAS SaaS Authorization Token
          withAuth: false,
          // Jamais global logout sur un 401 staff-session-only
          logoutOn401: false,
          // MODE A : on saute SKIP CSRF (pas de body/POST non safe = Django n'exige pas
          // obligatoirement CSRF si pas de form body, mais on explicite skipCsrfHeader
          // pour être certain que le client n'ajoute pas X-CSRFToken inutilement).
          skipCsrfHeader: true,
        })
      } else {
        // ---- Mode B : JSON POST body {} + X-CSRFToken (EXIGENCE #10) ----
        // Mode standard REST. Exige que backend Django valide le preflight CORS
        // OPTIONS (Access-Control-Allow-Origin, Access-Control-Allow-Methods,
        // Access-Control-Allow-Headers: Content-Type, X-CSRFToken...).
        raw = await apiFetch<ApiWhatsAppTestConnectionRaw>(path, {
          method: "POST",
          ...safeOpts,
          credentials: "include",
          // EXIGENCE #10 — body JSON vide {}
          body: {},
          // EXIGENCE #10 — Content-Type application/json
          skipJsonContentType: false,
          withAuth: false,
          logoutOn401: false,
          // X-CSRFToken injecté AUTOMATIQUEMENT par client si cookie csrftoken exists.
          skipCsrfHeader: false,
        })
      }
    } catch (rawErr) {
      const anyErr = rawErr as unknown as any
      const errStatus = rawErr instanceof ApiError ? rawErr.status : (anyErr as any)?.status ?? null
      const errMessage =
        rawErr instanceof ApiError
          ? rawErr.message
          : String(anyErr?.message ?? String(rawErr ?? "Unknown error"))
      const is401 = errStatus === 401

      // EXIGENCE #6 + #8 — Safe diagnostic log pour Network report.
      // JAMAIS afficher cookie. Uniquement status + raison + mode A/B.
      if (typeof console !== "undefined") {
        try {
          console.info("[wa:test-auth]", {
            hasCookieHeaderKnown: false,
            mode: isModeA ? "A" : "B",
            status: errStatus,
            reason: is401
              ? "backend_session_missing"
              : errStatus && errStatus >= 400 && errStatus < 500
                ? "client_error"
                : errStatus && errStatus >= 500
                  ? "server_error"
                  : "network_or_fetch_error",
            message: errMessage.slice(0, 240),
          })
        } catch {
          void 0
        }
      }

      let baseMsg: string
      if (is401) {
        // EXIGENCE #5 : plus de référence à /admin/ — seulement SaaS login.
        baseMsg = "Backend staff session missing. Please login again from SaaS."
      } else if (typeof errStatus === "number" && errStatus >= 500) {
        const detail =
          rawErr instanceof ApiError &&
          rawErr.responseBody &&
          typeof rawErr.responseBody === "object" &&
          !Array.isArray(rawErr.responseBody)
            ? (rawErr.responseBody as any).detail ??
              (rawErr.responseBody as any).message ??
              null
            : null
        baseMsg = detail
          ? `Erreur backend (HTTP ${String(errStatus)}) — ${String(detail)}`
          : `Erreur backend (HTTP ${String(errStatus)}). Consultez les logs Django.`
      } else {
        baseMsg = errMessage
      }
      const message = String(baseMsg)

      if (typeof notify === "function") {
        try {
          notify(
            is401 ? "WhatsApp Backend Session Missing" : "WhatsApp Test Failed",
            message,
            "destructive"
          )
        } catch {
          void 0
        }
      }

      // EXIGENCE #9 : PLUS de fallback mock sur ce bouton.
      // Retourner l'erreur RÉELLE du backend sans fallback demo.
      return {
        success: false,
        message,
        testedAt: null,
        rawMessage: message,
        httpStatus: errStatus,
        backendSessionMissing: is401,
      }
    }

    const success = Boolean(raw?.success)
    const msg = String(raw?.message ?? (success ? "Test réussi." : "Test échoué."))
    const snapRaw = raw?.connection_snapshot
    const snapshotBundle: WhatsAppStatusBundle | null = snapRaw
      ? (() => {
          const snapSecrets = mapSecretsRawToUi(
            snapRaw.secrets_status,
            DEFAULT_SECRETS_FALLBACK.slice()
          )
          return {
            connection: mapStatusRawToUi(
              snapRaw,
              { connected: false, webhookConfigured: false, connectionStatus: "NOT_CONFIGURED" },
              snapSecrets
            ),
            secrets: snapSecrets,
          }
        })()
      : null

    if (typeof console !== "undefined") {
      try {
        console.info("[wa:api] test-connection", {
          success,
          httpStatus: 200,
          message: msg.slice(0, 240),
          snapshot_status: snapshotBundle?.connection.connectionStatus ?? null,
          has_snapshot: Boolean(snapshotBundle),
        })
      } catch {
        void 0
      }
    }

    return {
      success,
      message: msg,
      testedAt: raw?.tested_at ?? null,
      bundle: snapshotBundle,
      rawMessage: typeof raw?.message === "string" ? raw.message : undefined,
    }
  } catch (err) {
    const anyErr = err as any

    // --- PREVENT frontend bug class fallback mock: if it's a TypeError from our own code,
    // (e.g. missing safe option handling) — still show the REAL error message,
    // NOT a disguised "backend unreachable" fallback. Return an explicit frontend
    // client error label + the underlying err.message as the detail.
    const isFrontendBug =
      anyErr instanceof TypeError ||
      (typeof anyErr?.message === "string" &&
        /cannot read properties|is not a function|undefined/i.test(String(anyErr.message)))

    const isAbort = anyErr?.name === "AbortError"
    const errStatus = err instanceof ApiError ? err.status : (anyErr as any)?.status ?? null
    const is401 = errStatus === 401

    const detailFromBackend =
      anyErr?.responseBody && typeof anyErr.responseBody === "object"
        ? (anyErr.responseBody as any).detail ??
          (anyErr.responseBody as any).message ??
          null
        : typeof anyErr?.body === "string"
          ? anyErr.body
          : null

    // Safe diagnostic log for unexpected outer catch too.
    if (typeof console !== "undefined") {
      try {
        console.info("[wa:test-auth] (outer catch)", {
          hasCookieHeaderKnown: false,
          status: errStatus,
          reason: is401
            ? "backend_session_missing"
            : isFrontendBug
              ? "frontend_code_error"
              : isAbort
                ? "timeout"
                : "unexpected_error",
          message: String(anyErr?.message ?? "").slice(0, 240),
        })
      } catch {
        void 0
      }
    }

    let baseMsg: string
    if (isFrontendBug) {
      const realMsg = String(anyErr?.message ?? String(err))
      baseMsg = `Frontend API client error: missing safe options handling — ${realMsg}`
    } else if (is401) {
      baseMsg = "Backend staff session missing. Please login again from SaaS."
    } else if (isAbort) {
      baseMsg = "Délai d'attente dépassé. Vérifiez CORS ou le backend Django."
    } else if (typeof errStatus === "number" && errStatus >= 500) {
      baseMsg = detailFromBackend
        ? `Erreur backend (HTTP ${String(errStatus)}) — ${String(detailFromBackend)}`
        : `Erreur backend (HTTP ${String(errStatus)}). Consultez les logs Django.`
    } else if (typeof errStatus === "number" && errStatus >= 400) {
      baseMsg =
        detailFromBackend ??
        String(anyErr?.message ?? `HTTP ${String(errStatus)} — Test de connexion échoué.`)
    } else {
      baseMsg = detailFromBackend ?? String(anyErr?.message ?? "Test de connexion impossible.")
    }
    const message = String(baseMsg)

    // EXIGENCE #9 : PLUS de fallback mock / fallbackWarn sur ce bouton.
    // Afficher erreur réelle seulement.
    if (typeof notify === "function") {
      try {
        notify(
          is401
            ? "WhatsApp Backend Session Missing"
            : isFrontendBug
              ? "Frontend API Client Error"
              : "WhatsApp Test Failed",
          message,
          "destructive"
        )
      } catch {
        void 0
      }
    }

    return {
      success: false,
      message,
      testedAt: null,
      rawMessage: detailFromBackend ?? message,
      httpStatus: errStatus,
      backendSessionMissing: is401,
    }
  }
}

export async function getWhatsAppWebhookStatus(
  notify?: (title: string, message: string, variant?: "default" | "destructive") => void,
  opts?: ApiRequestOptions
): Promise<WhatsAppWebhookStatus> {
  const fallback: WhatsAppWebhookStatus = {
    url: "/api/webhooks/whatsapp/",
    verificationStatus: "NOT_CONFIGURED",
    events: {
      messages: false,
      message_statuses: false,
      template_status_updates: false,
    },
  }
  if (!USE_BACKEND_API) return fallback
  try {
    const raw = await apiFetch<ApiWhatsAppWebhookStatusRaw>(
      "/saas/whatsapp/webhooks/status/",
      { method: "GET", ...opts }
    )
    if (typeof console !== "undefined") {
      try {
        console.info("[wa:api] webhook status ok", {
          verification_status: raw?.verification_status,
          url_length: String(raw?.url ?? "").length,
          has_last_received: Boolean(raw?.last_received_at),
        })
      } catch {
        void 0
      }
    }
    return mapWebhookRawToUi(raw, fallback)
  } catch (err) {
    return fallbackWarn("WhatsApp Webhook Status", fallback, err, notify)
  }
}
