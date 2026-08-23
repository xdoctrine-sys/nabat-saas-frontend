import * as React from "react"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { useToast } from "@/components/ui/toast"
import {
  CheckCircle2,
  XCircle,
  ShieldAlert,
  Shield,
  RefreshCw,
  Clock,
  Info,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { USE_BACKEND_API } from "@/services/api/client"
import { useAuth } from "@/hooks/AuthContext"
import {
  getWhatsAppStatus,
  refreshWhatsAppStatus,
  type WhatsAppStatusBundle,
  type WhatsAppStatusRefreshDiagnostics,
} from "@/services/api/whatsapp"
import {
  DEFAULT_WHATSAPP_CONNECTION,
  type WhatsAppConnectionStatus,
  type WhatsAppBackendSecretStatus,
} from "@/settings/whatsapp-settings"

/* =========================================================
   HELPERS
   ========================================================= */

function formatDate(value?: string | null) {
  if (!value) return "—"
  try {
    const d = new Date(value)
    if (Number.isNaN(d.getTime())) return value
    return d.toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    })
  } catch {
    return value
  }
}

function RowField({
  label,
  value,
  mono,
  emptyLabel = "—",
}: {
  label: string
  value?: string | null
  mono?: boolean
  emptyLabel?: string
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-border/80 bg-background/60 px-3 py-2">
      <Label className="text-[11px] font-medium text-muted-foreground">{label}</Label>
      <span
        className={cn(
          "text-[13px] font-medium text-foreground truncate",
          mono && "font-mono tracking-tight text-[12.5px]"
        )}
      >
        {value && value.trim().length > 0 ? value : emptyLabel}
      </span>
    </div>
  )
}

/* =========================================================
   STATUS BADGE
   ========================================================= */

type StatusKind = "ACTIVE" | "CONFIG_ERROR" | "NOT_CONFIGURED" | "LOADING" | "ERROR"

function OverallStatusBadge({
  kind,
  text,
}: {
  kind: StatusKind
  text?: string
}) {
  switch (kind) {
    case "ACTIVE":
      return (
        <Badge
          variant="outline"
          className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/40 rounded-full text-[11.5px] font-semibold"
        >
          <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
          {text ?? "WhatsApp Active"}
        </Badge>
      )
    case "CONFIG_ERROR":
      return (
        <Badge
          variant="outline"
          className="bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/40 rounded-full text-[11.5px] font-semibold"
        >
          <ShieldAlert className="mr-1.5 h-3.5 w-3.5" />
          {text ?? "WhatsApp configured, backend check required"}
        </Badge>
      )
    case "NOT_CONFIGURED":
      return (
        <Badge
          variant="outline"
          className="bg-muted text-muted-foreground rounded-full text-[11.5px] font-semibold"
        >
          <XCircle className="mr-1.5 h-3.5 w-3.5" />
          {text ?? "WhatsApp not configured"}
        </Badge>
      )
    case "ERROR":
      return (
        <Badge
          variant="outline"
          className="bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/40 rounded-full text-[11.5px] font-semibold"
        >
          <XCircle className="mr-1.5 h-3.5 w-3.5" />
          {text ?? "WhatsApp error"}
        </Badge>
      )
    case "LOADING":
      return (
        <Badge variant="outline" className="rounded-full text-[11.5px]">
          <RefreshCw className="mr-1.5 h-3.5 w-3.5 animate-spin" />
          Loading WhatsApp status…
        </Badge>
      )
  }
}

/* =========================================================
   WHATSAPP BUSINESS SETTINGS — STATUS ONLY
   ========================================================= */

export function WhatsAppBusinessSettings() {
  const { toast } = useToast()
  const { backendSessionConnected, authLoading, user } = useAuth()
  const hasSessionForApis = USE_BACKEND_API
    ? !authLoading && backendSessionConnected && !!user
    : !authLoading && !!user

  const [connection, setConnection] = React.useState<WhatsAppConnectionStatus | null>(null)
  const [secrets, setSecrets] = React.useState<WhatsAppBackendSecretStatus[] | null>(null)
  const [statusLoading, setStatusLoading] = React.useState(false)
  const [refreshLoading, setRefreshLoading] = React.useState(false)
  const [statusError, setStatusError] = React.useState<string | null>(null)
  const [lastCheckedAt, setLastCheckedAt] = React.useState<string | null>(null)

  const nonceRef = React.useRef(0)
  const isMountedRef = React.useRef(false)

  React.useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  /* ------------------------------------------------------------------
     loadInitialStatus — EXIGENCE #1: chargement initial GET /status/ (cache ok)
     ------------------------------------------------------------------ */
  const loadInitialStatus = React.useCallback(async () => {
    const reqId = ++nonceRef.current
    setStatusLoading(true)
    setStatusError(null)
    try {
      const bundle: WhatsAppStatusBundle = await getWhatsAppStatus()
      if (reqId !== nonceRef.current || !isMountedRef.current) return
      setConnection(bundle.connection)
      setSecrets(bundle.secrets)
      setLastCheckedAt(new Date().toISOString())
    } catch (err) {
      if (reqId !== nonceRef.current || !isMountedRef.current) return
      const msg = err instanceof Error ? err.message : String(err)
      setStatusError(msg)
      try {
        toast({
          variant: "destructive",
          title: "WhatsApp status unavailable",
          description: msg,
          duration: 6000,
        })
      } catch {
        void 0
      }
    } finally {
      if (reqId === nonceRef.current && isMountedRef.current) {
        setStatusLoading(false)
      }
    }
  }, [toast])

  /* ------------------------------------------------------------------
     refreshStatus — EXIGENCE #2: bouton Refresh Status → POST /status/refresh/
     Backend exécute un vrai check Meta Cloud API (bypass cache).
     ------------------------------------------------------------------ */
  const refreshStatus = React.useCallback(async () => {
    const reqId = ++nonceRef.current
    setRefreshLoading(true)
    setStatusError(null)
    try {
      const result = await refreshWhatsAppStatus((title, message, variant) => {
        try {
          toast({
            variant: (variant === "destructive" ? "destructive" : "default") as any,
            title,
            description: message,
            duration: 6000,
          })
        } catch {
          void 0
        }
      })
      if (reqId !== nonceRef.current || !isMountedRef.current) return
      // Exigence #4: Mettre à jour l'état UI avec le JSON retourné.
      setConnection(result.connection)
      setSecrets(result.secrets)
      setLastCheckedAt(new Date().toISOString())
      // Exigence #8: toast success/error simple (pas logout, pas mock, pas POST autre)
      const diag: WhatsAppStatusRefreshDiagnostics = result.diagnostics
      if (diag.save_ok === false || diag.refresh_meta_error_safe) {
        try {
          toast({
            variant: "destructive",
            title: "WhatsApp refresh saved with warnings",
            description:
              diag.refresh_meta_error_safe ??
              `Backend saved status but save_ok=false (http ${
                diag.refresh_meta_http_status ?? "unknown"
              })`,
            duration: 6000,
          })
        } catch {
          void 0
        }
      } else {
        try {
          toast({
            variant: "default",
            title: "WhatsApp status refreshed",
            description: diag.refresh_executed
              ? `Meta check ok — HTTP ${diag.refresh_meta_http_status ?? 200} (${
                  diag.refresh_meta_code ?? "success"
                })`
              : "Backend returned cached status.",
            duration: 4500,
          })
        } catch {
          void 0
        }
      }
    } catch (err) {
      if (reqId !== nonceRef.current || !isMountedRef.current) return
      const msg = err instanceof Error ? err.message : String(err)
      setStatusError(msg)
      try {
        toast({
          variant: "destructive",
          title: "WhatsApp refresh failed",
          description: msg,
          duration: 6000,
        })
      } catch {
        void 0
      }
    } finally {
      if (reqId === nonceRef.current && isMountedRef.current) {
        setRefreshLoading(false)
      }
    }
  }, [toast])

  /* ------------------------------------------------------------------
     Chargement initial seulement — pas de refresh au mount.
     ------------------------------------------------------------------ */
  React.useEffect(() => {
    if (!hasSessionForApis) return
    void loadInitialStatus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasSessionForApis])

  const connectionData = connection ?? DEFAULT_WHATSAPP_CONNECTION
  const secretsData = secrets && secrets.length > 0 ? secrets : null

  const anySecretConfigured = secretsData
    ? secretsData.some((s) => s.configured)
    : Boolean(
        connectionData.wabaIdMasked ||
          connectionData.phoneNumberIdMasked ||
          connectionData.graphApiVersion ||
          connectionData.businessNumber
      )

  let statusKind: StatusKind
  if (statusLoading) {
    statusKind = "LOADING"
  } else if (statusError) {
    statusKind = "ERROR"
  } else if (anySecretConfigured && connectionData.connected) {
    statusKind = "ACTIVE"
  } else if (anySecretConfigured && !connectionData.connected) {
    statusKind = "CONFIG_ERROR"
  } else {
    statusKind = "NOT_CONFIGURED"
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-4">
      {/* ---------- Header ---------- */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border/80 bg-background/60 px-4 py-3">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-[13.5px] font-semibold leading-tight tracking-tight text-foreground">
              WhatsApp Business — Backend Status
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <OverallStatusBadge kind={statusKind} />
            <Badge variant="secondary" className="rounded-full text-[10.5px]">
              <Clock className="mr-1 h-3 w-3" />
              Last checked: {formatDate(lastCheckedAt)}
            </Badge>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refreshStatus()}
            disabled={statusLoading || refreshLoading || !hasSessionForApis || !USE_BACKEND_API}
            className="h-8 px-3 text-[11.5px]"
            aria-label="Refresh WhatsApp status"
          >
            <RefreshCw
              className={cn(
                "mr-1.5 h-3.5 w-3.5",
                (statusLoading || refreshLoading) && "animate-spin"
              )}
            />
            Refresh Status
          </Button>
        </div>
      </div>

      {/* ---------- Secure notice ---------- */}
      <div className="flex items-start gap-2 rounded-xl border border-emerald-200/60 bg-emerald-50/60 p-3 text-[12px] text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="leading-snug">
          <div className="font-semibold mb-0.5">
            Secure backend-managed configuration
          </div>
          WhatsApp configuration is managed securely from the backend. No Meta token
          is exposed in the SaaS frontend.
        </div>
      </div>

      {/* ---------- Status / Loading / No session ---------- */}
      {!hasSessionForApis && USE_BACKEND_API ? (
        <div className="flex items-center justify-center rounded-xl border border-border/70 bg-muted/40 px-4 py-10">
          <Badge variant="outline" className="rounded-full text-[12px]">
            <ShieldAlert className="mr-1.5 h-3.5 w-3.5" />
            Backend staff session missing — status unavailable
          </Badge>
        </div>
      ) : statusLoading && !connection ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-[60px] rounded-md" />
          <Skeleton className="h-[60px] rounded-md" />
          <Skeleton className="h-[60px] rounded-md" />
          <Skeleton className="h-[60px] rounded-md" />
          <Skeleton className="h-[60px] rounded-md" />
          <Skeleton className="h-[60px] rounded-md" />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <RowField
            label="Connection status"
            value={
              statusKind === "ACTIVE"
                ? "Connected"
                : statusKind === "CONFIG_ERROR"
                  ? "Check required"
                  : statusKind === "ERROR"
                    ? statusError ?? "Error"
                    : "Not configured"
            }
          />
          <RowField
            label="Webhook status"
            value={connectionData.webhookConfigured ? "Configured (backend)" : "Not configured"}
          />
          <RowField
            label="Business Number"
            value={connectionData.businessNumber}
          />
          <RowField label="WABA ID" value={connectionData.wabaIdMasked} mono />
          <RowField label="Phone Number ID" value={connectionData.phoneNumberIdMasked} mono />
          <RowField label="Graph API Version" value={connectionData.graphApiVersion} mono />
        </div>
      )}

      {/* ---------- Last connection + error detail ---------- */}
      {connectionData.lastConnectedAt ||
      (connectionData.errorMessage && statusKind !== "ACTIVE") ? (
        <div className="rounded-xl border border-border/70 bg-background/50 px-4 py-3">
          {connectionData.lastConnectedAt ? (
            <div className="flex items-center gap-2 text-[11.5px] text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />
              <span>
                Last successful backend connection check:{" "}
                <span className="font-semibold text-foreground">
                  {formatDate(connectionData.lastConnectedAt)}
                </span>
              </span>
            </div>
          ) : null}
          {connectionData.errorMessage && statusKind !== "ACTIVE" ? (
            <div className="mt-2 rounded-md border border-amber-200/70 bg-amber-50/70 px-3 py-2 text-[11.5px] text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
              <span className="font-semibold mr-1">Backend detail:</span>
              {connectionData.errorMessage}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
