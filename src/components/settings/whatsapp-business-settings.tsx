import * as React from "react"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Separator } from "@/components/ui/separator"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { useToast } from "@/components/ui/toast"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from "@/components/ui/dialog"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import {
  CheckCircle2,
  XCircle,
  ShieldAlert,
  Shield,
  Lock,
  RefreshCw,
  Plus,
  Play,
  FileText,
  Zap,
  Webhook,
  ListOrdered,
  AlertTriangle,
  Copy,
  Clock,
  Info,
  Send,
  Phone,
  Check,
  X,
  AlertOctagon,
  Eye,
  Loader2,
  AlertCircle,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { USE_BACKEND_API } from "@/services/api/client"
import {
  fetchMeWithSession,
  type BackendSessionCheckResult,
} from "@/services/api/auth"
import { useAuth } from "@/hooks/AuthContext"
import {
  getWhatsAppStatus,
  postTestConnection,
  getWhatsAppWebhookStatus,
  type WhatsAppStatusBundle,
} from "@/services/api/whatsapp"
import {
  DEMO_WHATSAPP_TEMPLATES,
  DEFAULT_WHATSAPP_CONNECTION,
  DEFAULT_WHATSAPP_BACKEND_SECRETS,
  DEFAULT_WHATSAPP_WEBHOOK,
  DEFAULT_WHATSAPP_AUTOMATIONS,
  DEMO_WHATSAPP_MESSAGE_LOGS,
  WHATSAPP_CATEGORIES,
  WHATSAPP_LANGUAGES,
  getTemplateStatusTheme,
  getMessageStatusTheme,
  getTemplateAvailabilityError,
  type WhatsAppTemplate,
  type WhatsAppTemplateStatus,
  type WhatsAppTemplateCategory,
  type WhatsAppAutomationRule,
  type WhatsAppLanguageCode,
  type WhatsAppWebhookStatus,
  type WhatsAppMessageLog,
  type WhatsAppWebhookEventType,
  type WhatsAppConnectionStatus,
  type WhatsAppBackendSecretStatus,
} from "@/settings/whatsapp-settings"

type WaSectionId = "connection" | "templates" | "automations" | "webhooks" | "logs"

function SectionHeader({
  label,
  right,
}: {
  label: string
  right?: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="text-sm font-semibold">{label}</div>
      <div className="h-px flex-1 bg-border" />
      {right}
    </div>
  )
}

function Field({
  label,
  children,
  hint,
  className,
}: {
  label: string
  children: React.ReactNode
  hint?: string
  className?: string
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <Label className="text-[11px] font-medium text-muted-foreground">{label}</Label>
      {children}
      {hint && <span className="text-[10px] text-muted-foreground">{hint}</span>}
    </div>
  )
}

function RowField({
  label,
  value,
  mono,
  emptyLabel = "—",
  hint,
  badge,
}: {
  label: string
  value?: string
  mono?: boolean
  emptyLabel?: string
  hint?: string
  badge?: React.ReactNode
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-md border border-border bg-background/60 px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-medium text-muted-foreground">{label}</div>
        <div
          className={cn(
            "mt-0.5 text-xs",
            mono && "font-mono tracking-tight",
            !value && "text-muted-foreground italic"
          )}
        >
          {value || emptyLabel}
        </div>
        {hint && <div className="mt-0.5 text-[10px] text-muted-foreground">{hint}</div>}
      </div>
      {badge}
    </div>
  )
}

function formatDate(s?: string) {
  if (!s) return "—"
  try {
    return new Date(s).toLocaleString()
  } catch {
    return s
  }
}

function TemplateStatusBadge({ status }: { status: WhatsAppTemplateStatus }) {
  const theme = getTemplateStatusTheme(status)
  return (
    <Badge variant={theme.variant} className={cn("text-[10.5px]", theme.cls)}>
      {theme.label}
    </Badge>
  )
}

function MessageStatusBadge({ status }: { status: WhatsAppMessageLog["status"] }) {
  const theme = getMessageStatusTheme(status)
  return (
    <Badge variant="secondary" className={cn("text-[10.5px]", theme.cls)}>
      {theme.label}
    </Badge>
  )
}

/* =========================================================
   CONNECTION
   ========================================================= */
interface ConnectionSectionProps {
  connection: WhatsAppConnectionStatus | null
  secrets: WhatsAppBackendSecretStatus[] | null
  statusLoading: boolean
  statusError: string | null
  apiEnabled: boolean
  onRefreshStatus: () => void
  /** True si le bouton Test Connection a déjà retourné un 401 backend_session_missing. */
  testConnection401Flag: boolean
  /** Met à jour le flag 401 (appelé depuis le handleTest interne). */
  onSetTestConnection401: (value: boolean) => void
  /** Dernier résultat du bouton "Check Backend Session" (null si jamais cliqué). */
  backendSessionCheck: BackendSessionCheckResult | null
  /** Loading pendant Check Backend Session. */
  backendSessionLoading: boolean
  /** Handler du bouton "Check Backend Session". */
  onCheckBackendSession: () => void
  /** EXIGENCE #6 : vrai SEULEMENT si /auth/me credentials:include === 200 (AuthContext). */
  hasBackendSessionForApis: boolean
}

function ConnectionSection({
  connection,
  secrets,
  statusLoading,
  statusError,
  apiEnabled,
  onRefreshStatus,
  testConnection401Flag,
  onSetTestConnection401,
  backendSessionCheck,
  backendSessionLoading,
  onCheckBackendSession,
  hasBackendSessionForApis,
}: ConnectionSectionProps) {
  const { toast } = useToast()
  const [testRunning, setTestRunning] = React.useState(false)
  const [testResult, setTestResult] = React.useState<{
    kind: "info" | "success" | "error"
    text: string
  } | null>(null)
  // Optimistic connection state after test-connection success — applied INSTANTLY
  // then overridden by onRefreshStatus fresh GET /status/ call.
  const [optimisticBundle, setOptimisticBundle] = React.useState<WhatsAppStatusBundle | null>(
    null
  )

  const handleTest = React.useCallback(async () => {
    if (!apiEnabled) {
      setTestResult({
        kind: "error",
        text: "VITE_USE_BACKEND_API=false — impossible de tester la connexion sans backend Django.",
      })
      setTimeout(() => setTestResult(null), 6000)
      return
    }
    // -------- EXIGENCE #6 : Désactiver Test Connection si session backend invalide --------
    // Si hasBackendSessionForApis=false, on ne va pas plus loin. Évite d'appeler
    // /test-connection/ avec un cookie sessionid/staff invalide (401).
    if (!hasBackendSessionForApis) {
      setTestResult({
        kind: "error",
        text: "Backend staff session missing. Please login again from SaaS.",
      })
      setTimeout(() => setTestResult(null), 6000)
      return
    }
    if (testRunning) return
    setTestRunning(true)
    setTestResult(null)
    try {
      const res = await postTestConnection((title, message, variant) => {
        try {
          toast({
            variant: (variant === "destructive" ? "destructive" : "warning") as any,
            title,
            description: message,
          })
        } catch {
          void 0
        }
      })
      if (res.success) {
        onSetTestConnection401(false)
        setTestResult({
          kind: "success",
          text: res.message || "Connexion Meta Cloud API réussie.",
        })
        try {
          toast({
            variant: "success",
            title: "WhatsApp Connected",
            description: res.message || "Test de connexion réussi.",
          })
        } catch {
          void 0
        }
        // Apply snapshot IMMÉDIATEMENT (affichage instantané "Connected" + Last Connection)
        if (res.bundle) {
          setOptimisticBundle({
            connection: { ...res.bundle.connection },
            secrets: res.bundle.secrets.slice(),
          })
        }
        // Puis appeler GET /status/ pour l'état le plus frais
        void onRefreshStatus()
      } else {
        if (res.backendSessionMissing === true) {
          onSetTestConnection401(true)
        }
        setTestResult({
          kind: "error",
          text: res.message || "Test de connexion échoué.",
        })
        try {
          toast({
            variant: "destructive",
            title:
              res.backendSessionMissing === true
                ? "WhatsApp Backend Session Missing"
                : "WhatsApp Test Failed",
            description: res.message || "Test de connexion échoué.",
            duration: 7000,
          })
        } catch {
          void 0
        }
        if (res.bundle) {
          setOptimisticBundle({
            connection: { ...res.bundle.connection },
            secrets: res.bundle.secrets.slice(),
          })
        }
        // Refresh même en échec pour relire lastConnectedAt / error_message à jour
        void onRefreshStatus()
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setTestResult({ kind: "error", text: `Erreur inattendue : ${msg}` })
      try {
        toast({
          variant: "destructive",
          title: "Test Connection Error",
          description: msg,
        })
      } catch {
        void 0
      }
    } finally {
      setTestRunning(false)
      setTimeout(() => setTestResult(null), 6500)
    }
  }, [apiEnabled, hasBackendSessionForApis, onRefreshStatus, onSetTestConnection401, testRunning, toast])

  // Merge props (root state) + optimistic bundle (test-connection response)
  const merged = optimisticBundle
    ? {
        connection: connection
          ? { ...connection, ...optimisticBundle.connection }
          : optimisticBundle.connection,
        secrets:
          secrets && secrets.length > 0
            ? (() => {
                const byKey = new Map<string, WhatsAppBackendSecretStatus>(
                  secrets.map((s) => [s.key, s])
                )
                for (const os of optimisticBundle.secrets) {
                  const existing = byKey.get(os.key)
                  const configured =
                    existing?.configured !== undefined && existing.configured === os.configured
                      ? existing.configured
                      : os.configured
                  const masked =
                    (os.masked && os.masked.length > 0 ? os.masked : undefined) ??
                    existing?.masked
                  byKey.set(os.key, { key: os.key, configured: Boolean(configured), masked })
                }
                return Array.from(byKey.values())
              })()
            : optimisticBundle.secrets,
      }
    : null

  const connectionDataRaw = merged?.connection ?? connection ?? DEFAULT_WHATSAPP_CONNECTION
  const secretsDataRaw =
    (merged?.secrets && merged.secrets.length > 0 ? merged.secrets : null) ??
    (secrets && secrets.length > 0 ? secrets : null) ??
    DEFAULT_WHATSAPP_BACKEND_SECRETS

  // Ensure type-safe with defaults (connectionStatus from mapper, always set here for comparisons)
  const connectionData: WhatsAppConnectionStatus & {
    connectionStatus: NonNullable<WhatsAppConnectionStatus["connectionStatus"]>
  } = {
    ...DEFAULT_WHATSAPP_CONNECTION,
    ...connectionDataRaw,
    connectionStatus: connectionDataRaw.connectionStatus ?? "NOT_CONFIGURED",
  }
  const secretsData = secretsDataRaw

  type SectionState =
    | "CONNECTED"
    | "CONNECTED_PARTIAL"
    | "LOADING"
    | "DEMO"
    | "ERROR"
    | "NOT_CONFIGURED"

  const connectedState: SectionState = statusLoading
    ? "LOADING"
    : !apiEnabled
      ? "DEMO"
      : statusError
        ? "ERROR"
        : connectionData.connectionStatus === "CONNECTED"
          ? "CONNECTED"
          : connectionData.connectionStatus === "CONNECTED_PARTIAL"
            ? "CONNECTED_PARTIAL"
            : connectionData.connectionStatus === "ERROR"
              ? "ERROR"
              : connectionData.connected
                ? "CONNECTED_PARTIAL"
                : "NOT_CONFIGURED"

  const showPartialWarning =
    apiEnabled &&
    !statusLoading &&
    connectedState === "CONNECTED_PARTIAL"

  const partialMissing: string[] = []
  if (showPartialWarning) {
    const missing = secretsData.filter((s) => !s.configured).map((s) => s.key)
    if (!connectionData.webhookConfigured) partialMissing.push("Webhook non configuré")
    if (missing.length > 0) {
      partialMissing.push(
        `${missing.length} secret${missing.length > 1 ? "s" : ""} Railway absent${missing.length > 1 ? "s" : ""} : ${missing.join(", ")}`
      )
    }
    if (connectionData.errorMessage) partialMissing.push(connectionData.errorMessage)
  }

  const secretsHint = (s: WhatsAppBackendSecretStatus): string => {
    switch (s.key) {
      case "WHATSAPP_VERIFY_TOKEN":
        return "Webhook verify token (shared secret)"
      case "WHATSAPP_APP_SECRET":
        return "Meta App secret"
      case "WHATSAPP_WABA_ID":
        return "Meta WhatsApp Business Account ID"
      case "WHATSAPP_PHONE_NUMBER_ID":
        return "Meta Phone Number ID"
      default:
        return "Meta System User Access Token"
    }
  }

  // Derived labels for RowField — avoids "Not Configured" when status is connected (even partial)
  const connectionLabel =
    connectedState === "CONNECTED"
      ? "Connected"
      : connectedState === "CONNECTED_PARTIAL"
        ? "Connected (partial setup)"
        : connectedState === "DEMO"
          ? "Demo — No backend"
          : connectedState === "ERROR"
            ? connectionData.errorMessage ?? "API Error"
            : "Not Configured"

  return (
    <div className="flex flex-col gap-4">
      <section className="space-y-3">
        <SectionHeader
          label="WhatsApp Business Connection"
          right={
            <>
              {!apiEnabled && (
                <Badge
                  variant="outline"
                  className="text-[10px] bg-amber-100/60 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
                >
                  <AlertTriangle className="h-3 w-3 mr-1" />
                  Demo mode
                </Badge>
              )}
              <Badge
                variant="secondary"
                className={cn(
                  "text-[10.5px]",
                  connectedState === "CONNECTED"
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                    : connectedState === "CONNECTED_PARTIAL"
                      ? "bg-amber-100 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
                      : connectedState === "LOADING"
                        ? "bg-muted text-muted-foreground"
                        : connectedState === "DEMO"
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
                          : connectedState === "ERROR"
                            ? "bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-300"
                            : "bg-muted text-muted-foreground"
                )}
              >
                {connectedState === "CONNECTED" ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" /> Connected
                  </>
                ) : connectedState === "CONNECTED_PARTIAL" ? (
                  <>
                    <CheckCircle2 className="h-3 w-3 opacity-90" /> Connected
                    <span className="ml-1 opacity-80">(partial)</span>
                  </>
                ) : connectedState === "LOADING" ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin" /> Loading…
                  </>
                ) : connectedState === "DEMO" ? (
                  <>
                    <AlertCircle className="h-3 w-3" /> Demo UI
                  </>
                ) : connectedState === "ERROR" ? (
                  <>
                    <AlertOctagon className="h-3 w-3" /> API Error
                  </>
                ) : (
                  <>
                    <XCircle className="h-3 w-3" /> Not Configured
                  </>
                )}
              </Badge>
            </>
          }
        />
        {statusError && !statusLoading && apiEnabled && (
          <div className="rounded-md border border-red-200/60 bg-red-50/60 p-2.5 text-[11px] text-red-900 dark:border-red-700/40 dark:bg-red-500/10 dark:text-red-200">
            <div className="flex items-start gap-2">
              <AlertOctagon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div>
                <div className="font-medium mb-0.5">Impossible de charger le statut WhatsApp.</div>
                <div className="opacity-90">{statusError}</div>
              </div>
            </div>
          </div>
        )}
        {showPartialWarning && !statusError && (
          <div className="rounded-md border border-amber-200/60 bg-amber-50/60 p-2.5 text-[11px] text-amber-900 dark:border-amber-700/40 dark:bg-amber-500/10 dark:text-amber-200">
            <div className="flex items-start gap-2">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div>
                <div className="font-medium mb-0.5">
                  {connectedState === "CONNECTED_PARTIAL"
                    ? "Connexion Meta Cloud API établie — configuration incomplète."
                    : "Configuration incomplète."}
                </div>
                <div className="opacity-90">
                  {partialMissing.length > 0
                    ? partialMissing.join(" — ")
                    : "Webhook/App Secret not fully configured."}
                </div>
              </div>
            </div>
          </div>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          {statusLoading ? (
            Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="rounded-md border border-border bg-background/60 px-3 py-2">
                <Skeleton className="h-3 w-24 mb-2" />
                <Skeleton className="h-3.5 w-40" />
              </div>
            ))
          ) : (
            <>
              <RowField
                label="Connection Status"
                value={connectionLabel}
                hint={
                  connectedState === "CONNECTED_PARTIAL"
                    ? "L'API Meta répond, mais certains secrets Railway ou le webhook sont manquants."
                    : undefined
                }
              />
              <RowField
                label="Webhook Status"
                value={connectionData.webhookConfigured ? "Configured" : "Not Configured"}
              />
              <RowField
                label="Business Number"
                value={connectionData.businessNumber}
                hint="Phone number registered with Meta"
              />
              <RowField
                label="Graph API Version"
                value={connectionData.graphApiVersion || DEFAULT_WHATSAPP_CONNECTION.graphApiVersion}
                mono
              />
              <RowField
                label="WABA ID"
                value={connectionData.wabaIdMasked}
                mono
                emptyLabel="— (masked by backend)"
              />
              <RowField
                label="Phone Number ID"
                value={connectionData.phoneNumberIdMasked}
                mono
                emptyLabel="— (masked by backend)"
              />
              <RowField
                label="Meta App ID"
                value={connectionData.metaAppIdMasked}
                mono
                emptyLabel="— (masked by backend)"
              />
              <RowField
                label="Last Connection"
                value={
                  connectedState === "CONNECTED" || connectedState === "CONNECTED_PARTIAL"
                    ? connectionData.lastConnectedAt
                      ? formatDate(connectionData.lastConnectedAt)
                      : "Aucune date (juste connecté)"
                    : connectionData.lastConnectedAt
                      ? formatDate(connectionData.lastConnectedAt)
                      : "—"
                }
                hint={
                  !connectionData.lastConnectedAt &&
                  (connectedState === "CONNECTED" || connectedState === "CONNECTED_PARTIAL")
                    ? "Le test de connexion vient de réussir — le champ sera renseigné au prochain GET /status/."
                    : undefined
                }
              />
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-background/60 px-3 py-2.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleTest}
            disabled={testRunning || statusLoading || !hasBackendSessionForApis}
            className="h-8 px-2.5 text-[11px]"
            data-wa-action="test-connection"
          >
            {testRunning ? (
              <>
                <RefreshCw className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                Testing…
              </>
            ) : (
              <>
                <Play className="mr-1.5 h-3.5 w-3.5" />
                Test Connection
              </>
            )}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              // Clear optimistic on manual refresh to avoid stale overlay data.
              setOptimisticBundle(null)
              onRefreshStatus()
            }}
            disabled={statusLoading || testRunning}
            className="h-8 px-2 text-[11px]"
            aria-label="Refresh WhatsApp status"
          >
            <RefreshCw
              className={cn(
                "h-3.5 w-3.5",
                (statusLoading || testRunning) && "animate-spin"
              )}
            />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onCheckBackendSession}
            disabled={backendSessionLoading || statusLoading || testRunning || !apiEnabled}
            className="h-8 px-2.5 text-[11px]"
            data-wa-action="check-backend-session"
          >
            {backendSessionLoading ? (
              <>
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                Checking…
              </>
            ) : (
              <>
                <Shield className="mr-1.5 h-3.5 w-3.5" />
                Check Backend Session
              </>
            )}
          </Button>
          <div className="text-[11px] text-muted-foreground">
            {apiEnabled ? (
              <>
                Backend routes : <code className="rounded bg-muted px-1">GET /status/</code>, <code className="rounded bg-muted px-1">POST /test-connection/</code>, <code className="rounded bg-muted px-1">GET /auth/me/</code>
              </>
            ) : (
              <>
                Demo UI only — activez VITE_USE_BACKEND_API=true pour connecter Django/Railway.
              </>
            )}
          </div>
        </div>
        {/* EXIGENCE #8 : Afficher Backend Staff Session Connected / Missing si le check a été lancé */}
        {backendSessionCheck ? (
          <div
            className={cn(
              "mt-2 flex flex-wrap items-center gap-2 rounded-md border p-2 text-[11px]",
              backendSessionCheck.ok
                ? "border-emerald-200/60 bg-emerald-50/60 text-emerald-900 dark:border-emerald-700/40 dark:bg-emerald-500/10 dark:text-emerald-200"
                : "border-amber-200/60 bg-amber-50/60 text-amber-900 dark:border-amber-700/40 dark:bg-amber-500/10 dark:text-amber-200"
            )}
            data-wa-session={backendSessionCheck.ok ? "connected" : "missing"}
          >
            <Badge
              variant="secondary"
              className={cn(
                "text-[10.5px]",
                backendSessionCheck.ok
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                  : "bg-amber-100 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
              )}
            >
              {backendSessionCheck.ok
                ? backendSessionCheck.superuser
                  ? "Backend Superuser Session: Connected"
                  : "Backend Staff Session: Connected"
                : "Backend Staff Session: Missing"}
            </Badge>
            <span className="opacity-90">{backendSessionCheck.message}</span>
            {typeof backendSessionCheck.status === "number" && (
              <span className="ml-auto font-mono text-[10.5px] opacity-70">
                HTTP {String(backendSessionCheck.status)}
              </span>
            )}
          </div>
        ) : null}
        {/* EXIGENCE #5 : Warning si status marche MAIS test-connection a retourné 401 session staff manquant */}
        {testConnection401Flag && !statusLoading && !statusError && apiEnabled ? (
          <div className="mt-2 rounded-md border border-amber-200/60 bg-amber-50/60 p-2.5 text-[11px] text-amber-900 dark:border-amber-700/40 dark:bg-amber-500/10 dark:text-amber-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div>
                <div className="font-medium mb-0.5">
                  Frontend is loaded, but backend Django session is missing.
                </div>
                <div className="opacity-90">
                  WhatsApp test-connection requires a backend Django staff session cookie. Please
                  login again from SaaS login page. Your SaaS frontend token is still valid (no
                  automatic logout).
                </div>
              </div>
            </div>
          </div>
        ) : null}
        {testResult && (
          <div
            className={cn(
              "rounded-md border p-2.5 text-[11px] flex items-start gap-2",
              testResult.kind === "success"
                ? "border-emerald-200/60 bg-emerald-50/60 text-emerald-900 dark:border-emerald-700/40 dark:bg-emerald-500/10 dark:text-emerald-200"
                : testResult.kind === "error"
                  ? "border-red-200/60 bg-red-50/60 text-red-900 dark:border-red-700/40 dark:bg-red-500/10 dark:text-red-200"
                  : "border-amber-200/60 bg-amber-50/60 p-2.5 text-[11px] text-amber-900 dark:border-amber-700/40 dark:bg-amber-500/10 dark:text-amber-200"
            )}
          >
            {testResult.kind === "success" ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            ) : testResult.kind === "error" ? (
              <AlertOctagon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            ) : (
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            )}
            <div>{testResult.text}</div>
          </div>
        )}
      </section>

      <Separator />
      <section className="space-y-3">
        <SectionHeader
          label="Backend / Railway Secrets"
          right={
            <Badge variant="outline" className="bg-muted/60 text-[10px] text-muted-foreground">
              <Lock className="h-3 w-3 mr-1" />
              Backend only
            </Badge>
          }
        />
        <div className="rounded-md border border-amber-200/60 bg-amber-50/60 p-3 text-[11px] text-amber-900 dark:border-amber-700/40 dark:bg-amber-500/10 dark:text-amber-200">
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <div className="space-y-1">
              <div className="font-medium">
                WhatsApp private credentials are stored only on the Django/Railway backend and are never exposed to the browser.
              </div>
              <div className="opacity-90">
                Do not add Meta Access Token, App Secret, System User Token, or signing keys to React source or <code className="rounded bg-amber-100 px-1 dark:bg-amber-500/20">localStorage</code>.
              </div>
            </div>
          </div>
        </div>
        {statusLoading ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="rounded-md border border-border bg-background/60 px-3 py-2">
                <Skeleton className="h-3 w-44 mb-2" />
                <Skeleton className="h-3 w-24" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {secretsData.map((s) => (
              <div
                key={s.key}
                className="flex items-start justify-between gap-3 rounded-md border border-border bg-background/60 px-3 py-2"
                data-wa-secret={s.key}
                data-wa-secret-configured={s.configured ? "true" : "false"}
                data-wa-secret-has-masked={s.masked ? "true" : "false"}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs">
                    <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                    <code className="font-mono text-[11px] tracking-tight truncate">{s.key}</code>
                  </div>
                  {s.masked && s.masked.length > 0 ? (
                    <div
                      className="mt-1 font-mono text-[10.5px] tracking-tight truncate text-emerald-700 dark:text-emerald-300"
                      title={s.masked}
                      aria-label={`${s.key} masked preview`}
                    >
                      {s.masked}
                    </div>
                  ) : null}
                  <div className="text-[10px] text-muted-foreground mt-0.5">{secretsHint(s)}</div>
                </div>
                <Badge
                  variant="secondary"
                  className={cn(
                    "text-[10.5px]",
                    s.configured
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {s.configured ? "Configured" : "Not Configured"}
                </Badge>
              </div>
            ))}
          </div>
        )}
        {!apiEnabled && (
          <div className="text-[11px] text-muted-foreground">
            Demo state — 5 secrets attendus : WHATSAPP_ACCESS_TOKEN, WHATSAPP_WABA_ID, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_APP_SECRET, WHATSAPP_VERIFY_TOKEN.
          </div>
        )}
      </section>
    </div>
  )
}

/* =========================================================
   TEMPLATES
   ========================================================= */
type NewTemplateForm = {
  name: string
  language: WhatsAppLanguageCode
  category: WhatsAppTemplateCategory
  headerType: "NONE" | "TEXT" | "IMAGE"
  headerText: string
  body: string
  footer: string
  buttons: { type: "URL" | "PHONE_NUMBER" | "QUICK_REPLY"; text: string; value: string }[]
}

const NEW_TPL_DEFAULTS: NewTemplateForm = {
  name: "",
  language: "en",
  category: "UTILITY",
  headerType: "NONE",
  headerText: "",
  body: "",
  footer: "",
  buttons: [],
}

function TemplatesSection() {
  const [templates, setTemplates] = React.useState<WhatsAppTemplate[]>(DEMO_WHATSAPP_TEMPLATES)
  const [syncing, setSyncing] = React.useState(false)
  const [syncResult, setSyncResult] = React.useState<string | null>(null)
  const [selectedTemplate, setSelectedTemplate] = React.useState<WhatsAppTemplate | null>(null)
  const [createOpen, setCreateOpen] = React.useState(false)
  const [form, setForm] = React.useState<NewTemplateForm>(NEW_TPL_DEFAULTS)
  const [createResult, setCreateResult] = React.useState<string | null>(null)

  const handleSync = async () => {
    setSyncing(true)
    setSyncResult(null)
    await new Promise((r) => setTimeout(r, 900))
    setTemplates((prev) =>
      prev.map((t) => ({ ...t, lastSyncedAt: new Date().toISOString() }))
    )
    setSyncResult(`Demo sync complete — ${templates.length} templates refreshed. Will call POST /settings/whatsapp/templates/sync in production.`)
    setSyncing(false)
    setTimeout(() => setSyncResult(null), 5500)
  }

  const patchForm = (p: Partial<NewTemplateForm>) => setForm((f) => ({ ...f, ...p }))

  const handleCreateSubmit = () => {
    if (!form.name.trim() || !form.body.trim()) {
      setCreateResult("Template Name and Body are required.")
      return
    }
    const newTpl: WhatsAppTemplate = {
      id: `tpl-local-${Date.now()}`,
      name: form.name,
      language: form.language,
      category: form.category,
      status: "PENDING",
      components: {
        ...(form.headerType === "TEXT" && form.headerText ? { HEADER: form.headerText } : {}),
        BODY: form.body,
        ...(form.footer.trim() ? { FOOTER: form.footer } : {}),
      },
      lastSyncedAt: new Date().toISOString(),
    }
    setTemplates((prev) => [newTpl, ...prev])
    setCreateResult("Demo: Template submitted to Meta. Status is PENDING until Meta review. No real API call.")
    setTimeout(() => {
      setCreateResult(null)
      setForm(NEW_TPL_DEFAULTS)
      setCreateOpen(false)
    }, 2200)
  }

  const langLabel = (code: string) =>
    WHATSAPP_LANGUAGES.find((l) => l.value === code)?.label || code

  return (
    <div className="flex flex-col gap-4">
      <section className="space-y-3">
        <SectionHeader
          label="WhatsApp Templates"
          right={
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSync}
                disabled={syncing}
                className="h-8 px-2.5 text-[11px]"
              >
                <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", syncing && "animate-spin")} />
                Sync Templates
              </Button>
              <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                <DialogTrigger asChild>
                  <Button type="button" size="sm" className="h-8 px-2.5 text-[11px]">
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    New Template
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-2xl">
                  <DialogHeader>
                    <DialogTitle>Create WhatsApp Template</DialogTitle>
                    <DialogDescription>
                      Meta review required. Demo only — submission is local. Future call:
                      <code className="mx-1 rounded bg-muted px-1 font-mono text-[10.5px]">POST /settings/whatsapp/templates</code>.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Template Name">
                      <Input
                        value={form.name}
                        onChange={(e) => patchForm({ name: e.target.value })}
                        placeholder="order_ready"
                      />
                    </Field>
                    <Field label="Language">
                      <Select value={form.language} onValueChange={(v) => patchForm({ language: v as WhatsAppLanguageCode })}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {WHATSAPP_LANGUAGES.map((l) => (
                            <SelectItem key={l.value} value={l.value}>
                              {l.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field label="Category" className="sm:col-span-2">
                      <Select value={form.category} onValueChange={(v) => patchForm({ category: v as WhatsAppTemplateCategory })}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {WHATSAPP_CATEGORIES.map((c) => (
                            <SelectItem key={c.value} value={c.value}>
                              {c.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field label="Header Type">
                      <Select
                        value={form.headerType}
                        onValueChange={(v) =>
                          patchForm({
                            headerType: v as NewTemplateForm["headerType"],
                            headerText: v === "NONE" ? "" : form.headerText,
                          })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="NONE">None</SelectItem>
                          <SelectItem value="TEXT">Text</SelectItem>
                          <SelectItem value="IMAGE">Image (future)</SelectItem>
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field label="Header Text" hint="Visible only if Header Type = Text">
                      <Input
                        value={form.headerText}
                        disabled={form.headerType !== "TEXT"}
                        onChange={(e) => patchForm({ headerText: e.target.value })}
                        placeholder="Your order is ready"
                      />
                    </Field>
                    <Field label="Body" className="sm:col-span-2" hint="Use {{1}}, {{2}}, etc. for variables.">
                      <Textarea
                        rows={4}
                        value={form.body}
                        onChange={(e) => patchForm({ body: e.target.value })}
                        placeholder="Hi {{1}}, your order {{2}} is ready."
                      />
                    </Field>
                    <Field label="Footer" className="sm:col-span-2">
                      <Input
                        value={form.footer}
                        onChange={(e) => patchForm({ footer: e.target.value })}
                        placeholder="Nabat Qatar"
                      />
                    </Field>
                  </div>
                  {createResult && (
                    <div className="rounded-md border border-amber-200/60 bg-amber-50/60 p-2.5 text-[11px] text-amber-900 dark:border-amber-700/40 dark:bg-amber-500/10 dark:text-amber-200">
                      {createResult}
                    </div>
                  )}
                  <DialogFooter>
                    <DialogClose asChild>
                      <Button variant="outline" size="sm" className="text-[11px] h-8">
                        Cancel
                      </Button>
                    </DialogClose>
                    <Button type="button" size="sm" onClick={handleCreateSubmit} className="text-[11px] h-8">
                      <Send className="mr-1.5 h-3.5 w-3.5" />
                      Submit to Meta
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          }
        />

        {syncResult && (
          <div className="rounded-md border border-emerald-200/60 bg-emerald-50/60 p-2.5 text-[11px] text-emerald-800 dark:border-emerald-700/40 dark:bg-emerald-500/10 dark:text-emerald-200">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div>{syncResult}</div>
            </div>
          </div>
        )}

        <div className="overflow-hidden rounded-md border border-border bg-background">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-[11.5px]">
              <thead className="bg-muted/40">
                <tr>
                  <th className="h-8 w-[170px] px-3 text-left font-medium text-muted-foreground">Name</th>
                  <th className="h-8 w-[110px] px-3 text-left font-medium text-muted-foreground">Language</th>
                  <th className="h-8 w-[120px] px-3 text-left font-medium text-muted-foreground">Category</th>
                  <th className="h-8 w-[110px] px-3 text-left font-medium text-muted-foreground">Status</th>
                  <th className="h-8 px-3 text-left font-medium text-muted-foreground">Last Sync</th>
                  <th className="h-8 w-[100px] px-3 text-right font-medium text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody>
                {templates.map((t) => (
                  <tr
                    key={t.id}
                    className="border-t border-border hover:bg-muted/30 cursor-pointer"
                    onClick={() => setSelectedTemplate(t)}
                  >
                    <td className="px-3 py-2 font-medium">{t.name}</td>
                    <td className="px-3 py-2">
                      <Badge variant="outline" className="text-[10.5px]">
                        {langLabel(t.language)}
                      </Badge>
                    </td>
                    <td className="px-3 py-2">
                      {WHATSAPP_CATEGORIES.find((c) => c.value === t.category)?.label || t.category}
                    </td>
                    <td className="px-3 py-2">
                      <TemplateStatusBadge status={t.status} />
                    </td>
                    <td className="px-3 py-2 text-muted-foreground text-[10.5px]">
                      {formatDate(t.lastSyncedAt)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-[10.5px]"
                        onClick={(e) => {
                          e.stopPropagation()
                          setSelectedTemplate(t)
                        }}
                      >
                        <Eye className="mr-1 h-3.5 w-3.5" />
                        Details
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {selectedTemplate && (
        <Dialog open={!!selectedTemplate} onOpenChange={(o) => !o && setSelectedTemplate(null)}>
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle>Template · {selectedTemplate.name}</DialogTitle>
                <TemplateStatusBadge status={selectedTemplate.status} />
              </div>
              <DialogDescription>
                Meta WhatsApp Cloud API template — read-only details.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-3 sm:grid-cols-2 text-[11.5px]">
              <RowField label="Template Name" value={selectedTemplate.name} />
              <RowField label="Meta ID" value={selectedTemplate.metaTemplateId} mono emptyLabel="—" />
              <RowField label="Language" value={langLabel(selectedTemplate.language)} />
              <RowField
                label="Category"
                value={WHATSAPP_CATEGORIES.find((c) => c.value === selectedTemplate.category)?.label || selectedTemplate.category}
              />
              <RowField
                label="Quality"
                value={selectedTemplate.qualityRating || "—"}
                badge={
                  selectedTemplate.qualityRating === "GREEN" ? (
                    <Badge variant="secondary" className="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 text-[10.5px]">Green</Badge>
                  ) : selectedTemplate.qualityRating === "YELLOW" ? (
                    <Badge variant="secondary" className="bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 text-[10.5px]">Yellow</Badge>
                  ) : selectedTemplate.qualityRating === "RED" ? (
                    <Badge variant="destructive" className="text-[10.5px]">Red</Badge>
                  ) : undefined
                }
              />
              <RowField label="Last Sync" value={formatDate(selectedTemplate.lastSyncedAt)} />
            </div>
            <Separator />
            <div className="space-y-2">
              {selectedTemplate.components?.HEADER && (
                <Field label="Header">
                  <div className="rounded-md border border-border bg-background/60 px-3 py-2 text-xs whitespace-pre-wrap">
                    {selectedTemplate.components.HEADER}
                  </div>
                </Field>
              )}
              <Field label="Body">
                <div className="rounded-md border border-border bg-background/60 px-3 py-2 text-xs whitespace-pre-wrap min-h-[60px]">
                  {selectedTemplate.components?.BODY || "—"}
                </div>
              </Field>
              {selectedTemplate.components?.FOOTER && (
                <Field label="Footer">
                  <div className="rounded-md border border-border bg-background/60 px-3 py-2 text-xs whitespace-pre-wrap">
                    {selectedTemplate.components.FOOTER}
                  </div>
                </Field>
              )}
              {selectedTemplate.variables && selectedTemplate.variables.length > 0 && (
                <Field label="Variables">
                  <div className="flex flex-wrap gap-1.5">
                    {selectedTemplate.variables.map((v, idx) => (
                      <Badge key={idx} variant="outline" className="text-[10.5px]">
                        {`{{${idx + 1}}}`} <span className="text-muted-foreground ml-1">{v.name}</span>
                        {v.example && (
                          <span className="text-muted-foreground ml-1">ex: {v.example}</span>
                        )}
                      </Badge>
                    ))}
                  </div>
                </Field>
              )}
            </div>
            {selectedTemplate.status === "REJECTED" && selectedTemplate.rejectionReason && (
              <div className="rounded-md border border-red-200/60 bg-red-50/60 p-3 text-[11.5px] text-red-900 dark:border-red-700/40 dark:bg-red-500/10 dark:text-red-200">
                <div className="mb-1 flex items-center gap-1.5 font-medium">
                  <AlertOctagon className="h-3.5 w-3.5" /> Rejection Reason
                </div>
                {selectedTemplate.rejectionReason}
              </div>
            )}
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline" size="sm" className="text-[11px] h-8">
                  Close
                </Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}

/* =========================================================
   AUTOMATIONS
   ========================================================= */
interface AutomationsSectionProps {
  apiEnabled: boolean
  templatesReady: boolean
}

function AutomationsSection({ apiEnabled, templatesReady }: AutomationsSectionProps) {
  const [automations, setAutomations] = React.useState<WhatsAppAutomationRule[]>(
    DEFAULT_WHATSAPP_AUTOMATIONS
  )
  const templatesById = React.useMemo(() => {
    const m = new Map<string, WhatsAppTemplate>()
    DEMO_WHATSAPP_TEMPLATES.forEach((t) => m.set(t.id, t))
    return m
  }, [])

  const automationsDisabled = !apiEnabled || !templatesReady

  const patchAuto = (id: string, p: Partial<WhatsAppAutomationRule>) => {
    if (automationsDisabled) return
    setAutomations((prev) => prev.map((a) => (a.id === id ? { ...a, ...p } : a)))
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="space-y-3">
        <SectionHeader
          label="WhatsApp Automations"
          right={
            <div className="flex items-center gap-1.5">
              {automationsDisabled && (
                <Badge
                  variant="outline"
                  className="text-[10px] bg-amber-100/60 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
                >
                  <AlertTriangle className="h-3 w-3 mr-1" />
                  Backend not connected
                </Badge>
              )}
              <Badge variant="secondary" className="text-[10.5px] bg-muted text-muted-foreground">
                <Zap className="h-3 w-3 mr-1" />
                {automations.filter((a) => a.enabled).length}/{automations.length} enabled
              </Badge>
            </div>
          }
        />
        <div
          className={cn(
            "rounded-md border p-2.5 text-[11px]",
            automationsDisabled
              ? "border-amber-200/60 bg-amber-50/40 dark:border-amber-700/40 dark:bg-amber-500/5 text-amber-900 dark:text-amber-200"
              : "border-border bg-background/60 text-muted-foreground"
          )}
        >
          {automationsDisabled ? (
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div>
                <div className="font-medium mb-0.5">Automations en attente de backend.</div>
                <div className="opacity-90">
                  Aucun message WhatsApp ne sera envoyé automatiquement tant que les règles ne sont pas sauvegardées côté Django. L'envoi est la responsabilité exclusive du backend — frontend n'envoie jamais de template par lui-même.
                </div>
              </div>
            </div>
          ) : (
            <>
              A template must be <span className="text-emerald-700 dark:text-emerald-400 font-medium">Approved</span> for the automation to send.
              Frontend validation is UX only — Django re-validates before calling Meta.
            </>
          )}
        </div>
        <div className="flex flex-col gap-2">
          {automations.map((a) => {
            const tpl = a.templateId ? templatesById.get(a.templateId) : undefined
            const error = a.enabled ? getTemplateAvailabilityError(tpl) : null
            return (
              <div
                key={a.id}
                className={cn(
                  "rounded-md border px-3 py-2.5",
                  error
                    ? "border-amber-200/60 bg-amber-50/40 dark:border-amber-700/40 dark:bg-amber-500/5"
                    : "border-border bg-background/60"
                )}
              >
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="text-[12.5px] font-medium">{a.label}</div>
                      {a.enabled && !error && !automationsDisabled && (
                        <Badge variant="secondary" className="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 text-[10.5px]">
                          <CheckCircle2 className="h-3 w-3 mr-1" /> Active
                        </Badge>
                      )}
                      {a.enabled && automationsDisabled && (
                        <Badge variant="secondary" className="bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 text-[10.5px]">
                          <AlertTriangle className="h-3 w-3 mr-1" /> Demo only
                        </Badge>
                      )}
                      {error && (
                        <Badge variant="secondary" className="bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 text-[10.5px]">
                          <AlertTriangle className="h-3 w-3 mr-1" /> {error}
                        </Badge>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">{a.description}</div>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2 max-w-xl">
                      <Field label="Template" hint={tpl ? `Meta status: ${getTemplateStatusTheme(tpl.status).label}` : "No template selected"}>
                        <Select
                          value={a.templateId || ""}
                          onValueChange={(v) => patchAuto(a.id, { templateId: v || null })}
                          disabled={automationsDisabled}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select approved template…" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="">— None —</SelectItem>
                            {DEMO_WHATSAPP_TEMPLATES.map((t) => {
                              const statusTheme = getTemplateStatusTheme(t.status)
                              const disabled = automationsDisabled || t.status !== "APPROVED"
                              return (
                                <SelectItem key={t.id} value={t.id} disabled={disabled} className="py-2">
                                  <div className="flex items-center gap-2">
                                    <span>{t.name}</span>
                                    <span className={cn("ml-1 text-[10px]", statusTheme.cls)}>
                                      ({WHATSAPP_LANGUAGES.find((l) => l.value === t.language)?.label || t.language})
                                    </span>
                                    <Badge variant={statusTheme.variant} className={cn("ml-auto text-[10px]", statusTheme.cls)}>
                                      {statusTheme.label}
                                    </Badge>
                                  </div>
                                </SelectItem>
                              )
                            })}
                          </SelectContent>
                        </Select>
                      </Field>
                      <Field label="Language">
                        <Select
                          value={a.language}
                          onValueChange={(v) => patchAuto(a.id, { language: v as WhatsAppLanguageCode })}
                          disabled={automationsDisabled}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {WHATSAPP_LANGUAGES.map((l) => (
                              <SelectItem key={l.value} value={l.value}>
                                {l.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 pt-0.5 shrink-0">
                    <Switch
                      checked={a.enabled}
                      onCheckedChange={(c) => patchAuto(a.id, { enabled: c })}
                      disabled={automationsDisabled}
                    />
                    <div className="text-[10px] text-muted-foreground w-12 text-right">
                      {a.enabled ? "ON" : "OFF"}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}

/* =========================================================
   WEBHOOKS
   ========================================================= */
interface WebhooksSectionProps {
  webhook: WhatsAppWebhookStatus | null
  loading: boolean
  apiEnabled: boolean
  onRefresh: () => void
}

function WebhooksSection({
  webhook,
  loading,
  apiEnabled,
  onRefresh,
}: WebhooksSectionProps) {
  const { toast } = useToast()
  const [wh, setWh] = React.useState<WhatsAppWebhookStatus>(
    webhook ?? DEFAULT_WHATSAPP_WEBHOOK
  )
  const [copyResult, setCopyResult] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (webhook) setWh(webhook)
    else if (!loading && !apiEnabled) setWh(DEFAULT_WHATSAPP_WEBHOOK)
  }, [webhook, loading, apiEnabled])

  const toggleEvent = (ev: WhatsAppWebhookEventType) => {
    if (!apiEnabled) return
    // Events changes are frontend-only in Phase 1 — will patch backend in Phase 2.
    setWh((prev) => ({
      ...prev,
      events: { ...prev.events, [ev]: !prev.events[ev] },
    }))
  }

  const handleCopy = async () => {
    const urlToCopy = wh.url
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(urlToCopy)
      }
      setCopyResult("Webhook URL copied.")
      try {
        toast({
          variant: "success",
          title: "Webhook URL copied",
          description: urlToCopy,
        })
      } catch {
        void 0
      }
      setTimeout(() => setCopyResult(null), 2500)
    } catch {
      setCopyResult("Clipboard not available in this context.")
      setTimeout(() => setCopyResult(null), 2500)
    }
  }

  const verificationTheme = (v: WhatsAppWebhookStatus["verificationStatus"]) => {
    switch (v) {
      case "VERIFIED":
        return {
          cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
          label: "Verified",
          icon: <Check className="h-3.5 w-3.5" />,
        }
      case "PENDING":
        return {
          cls: "bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300",
          label: "Pending",
          icon: <Clock className="h-3.5 w-3.5" />,
        }
      case "FAILED":
        return {
          cls: "bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-300",
          label: "Failed",
          icon: <X className="h-3.5 w-3.5" />,
        }
      default:
        return {
          cls: "bg-muted text-muted-foreground",
          label: "Not Configured",
          icon: <XCircle className="h-3.5 w-3.5" />,
        }
    }
  }

  const whData = wh

  return (
    <div className="flex flex-col gap-4">
      <section className="space-y-3">
        <SectionHeader
          label="Webhooks"
          right={
            <div className="flex items-center gap-1.5">
              {!apiEnabled && (
                <Badge
                  variant="outline"
                  className="text-[10px] bg-amber-100/60 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
                >
                  <AlertTriangle className="h-3 w-3 mr-1" />
                  Demo URL
                </Badge>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onRefresh}
                disabled={loading}
                className="h-7 px-1.5"
                aria-label="Refresh webhook status"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
              </Button>
              <Badge variant="secondary" className={cn("text-[10.5px]", verificationTheme(whData.verificationStatus).cls)}>
                {verificationTheme(whData.verificationStatus).icon}
                <span className="ml-1">{verificationTheme(whData.verificationStatus).label}</span>
              </Badge>
            </div>
          }
        />
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="sm:col-span-2 rounded-md border border-border bg-background/60 px-3 py-2">
            <div className="flex items-center gap-2">
              <Label className="text-[11px] font-medium text-muted-foreground shrink-0">Webhook URL</Label>
              {loading ? (
                <Skeleton className="h-5 flex-1 rounded px-2" />
              ) : (
                <code className="flex-1 truncate rounded bg-muted px-2 py-1 font-mono text-[11.5px] tracking-tight">
                  {whData.url}
                </code>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCopy}
                disabled={loading}
                className="h-7 px-2 text-[10.5px] shrink-0"
                data-wa-action="copy-webhook-url"
              >
                <Copy className="h-3.5 w-3.5" />
                <span className="ml-1 hidden sm:inline">Copy</span>
              </Button>
            </div>
            {copyResult && <div className="mt-1.5 text-[10.5px] text-emerald-700 dark:text-emerald-400">{copyResult}</div>}
            <div className="mt-1.5 text-[10.5px] text-muted-foreground">
              {apiEnabled ? (
                <>
                  URL publique complète fournie par Django. Ajoutez-la dans Meta App Dashboard → WhatsApp → Webhook.
                  Verify token vit côté backend uniquement.
                </>
              ) : (
                <>
                  Demo URL relative — activez VITE_USE_BACKEND_API=true pour récupérer l&apos;URL publique depuis Django
                  (ex: https://nabat.online/api/webhooks/whatsapp/).
                </>
              )}
            </div>
          </div>
          {loading ? (
            Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="rounded-md border border-border bg-background/60 px-3 py-2">
                <Skeleton className="h-3 w-28 mb-2" />
                <Skeleton className="h-3.5 w-32" />
              </div>
            ))
          ) : (
            <>
              <RowField label="Verification Status" value={verificationTheme(whData.verificationStatus).label} />
              <RowField label="Last Webhook Received" value={formatDate(whData.lastReceivedAt)} />
            </>
          )}
        </div>
      </section>
      <Separator />
      <section className="space-y-3">
        <SectionHeader
          label="Events"
          right={
            !apiEnabled ? (
              <Badge variant="secondary" className="text-[10.5px] bg-muted text-muted-foreground">
                Read only (Demo)
              </Badge>
            ) : null
          }
        />
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {([
            { id: "messages", label: "Messages", hint: "Inbound customer messages" },
            { id: "message_statuses", label: "Message Status", hint: "sent / delivered / read / failed" },
            { id: "template_status_updates", label: "Template Status", hint: "Meta review status changes" },
          ] as Array<{ id: WhatsAppWebhookEventType; label: string; hint: string }>).map((e) => (
            <div key={e.id} className="flex items-start justify-between gap-3 rounded-md border border-border bg-background/60 px-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium">{e.label}</div>
                <div className="truncate text-[10px] text-muted-foreground">{e.hint}</div>
              </div>
              <Switch
                checked={!!whData.events[e.id]}
                onCheckedChange={() => toggleEvent(e.id)}
                disabled={!apiEnabled}
              />
            </div>
          ))}
        </div>
        <div className="text-[11px] text-muted-foreground">
          {apiEnabled
            ? "Les events activés côté Meta doivent correspondre aux switches ci-dessus (Phase 2 : persisté via PATCH /saas/whatsapp/webhooks/events/)."
            : "Demo only — message status events power the timeline:"}
          {!apiEnabled && (
            <>
              {" "}
              <code className="mx-1 rounded bg-muted px-1 font-mono text-[10.5px]">whatsapp_message_sent</code>,
              <code className="mx-1 rounded bg-muted px-1 font-mono text-[10.5px]">whatsapp_message_delivered</code>,
              <code className="mx-1 rounded bg-muted px-1 font-mono text-[10.5px]">whatsapp_message_read</code>,
              <code className="mx-1 rounded bg-muted px-1 font-mono text-[10.5px]">whatsapp_message_failed</code>,
              <code className="mx-1 rounded bg-muted px-1 font-mono text-[10.5px]">whatsapp_template_changed</code>.
            </>
          )}
        </div>
      </section>
    </div>
  )
}

/* =========================================================
   MESSAGE LOGS
   ========================================================= */
function MessageLogsSection() {
  const [logs] = React.useState<WhatsAppMessageLog[]>(DEMO_WHATSAPP_MESSAGE_LOGS)
  return (
    <div className="flex flex-col gap-4">
      <section className="space-y-3">
        <SectionHeader
          label="Message Logs"
          right={
            <Badge variant="outline" className="text-[10.5px] text-muted-foreground">
              <ListOrdered className="h-3 w-3 mr-1" />
              {logs.length} rows · Demo
            </Badge>
          }
        />
        <div className="overflow-hidden rounded-md border border-border bg-background">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-[11.5px]">
              <thead className="bg-muted/40">
                <tr>
                  <th className="h-8 w-[170px] px-3 text-left font-medium text-muted-foreground">Date</th>
                  <th className="h-8 w-[100px] px-3 text-left font-medium text-muted-foreground">Order</th>
                  <th className="h-8 px-3 text-left font-medium text-muted-foreground">Customer</th>
                  <th className="h-8 w-[150px] px-3 text-left font-medium text-muted-foreground">Template</th>
                  <th className="h-8 w-[130px] px-3 text-left font-medium text-muted-foreground">Phone</th>
                  <th className="h-8 w-[110px] px-3 text-left font-medium text-muted-foreground">Status</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id} className="border-t border-border hover:bg-muted/30">
                    <td className="px-3 py-2 text-muted-foreground">{formatDate(l.sentAt)}</td>
                    <td className="px-3 py-2 font-mono text-[11px]">{l.orderNumber || "—"}</td>
                    <td className="px-3 py-2">{l.customerName || "—"}</td>
                    <td className="px-3 py-2">
                      {l.templateName ? (
                        <Badge variant="outline" className="text-[10.5px]">
                          <FileText className="h-3 w-3 mr-1" /> {l.templateName}
                        </Badge>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3 w-3 text-muted-foreground" />
                        <span className="font-mono text-[11px]">{l.phoneNumberMasked}</span>
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-col gap-1">
                        <MessageStatusBadge status={l.status} />
                        {l.errorMessage && (
                          <div className="text-[10px] text-red-700 dark:text-red-400 max-w-[240px] truncate" title={l.errorMessage}>
                            {l.errorMessage}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="text-[11px] text-muted-foreground">
          Future Order Details action: <span className="font-medium">Send WhatsApp</span> → select Approved template → preview → send via Django.
        </div>
      </section>
    </div>
  )
}

/* =========================================================
   WHATSAPP BUSINESS SETTINGS ROOT
   ========================================================= */
export function WhatsAppBusinessSettings() {
  const { toast } = useToast()
  // -------- EXIGENCE #5 : gardes d'accès par composant --------
  // Même si ProtectedRoute gère déjà les routes, on ajoute une double garde
  // au niveau composant : si pas user OU pas backendSessionConnected
  // (USE_BACKEND_API mode), on saute TOUS les useEffect qui appellent
  // /saas/whatsapp/* et on affiche un message safe.
  const { user, backendSessionConnected, authLoading } = useAuth()
  const hasSessionForApis = USE_BACKEND_API
    ? !authLoading && backendSessionConnected && !!user
    : !authLoading && !!user

  const [section, setSection] = React.useState<WaSectionId>("connection")

  const [connection, setConnection] = React.useState<WhatsAppConnectionStatus | null>(null)
  const [secrets, setSecrets] = React.useState<WhatsAppBackendSecretStatus[] | null>(null)
  const [statusLoading, setStatusLoading] = React.useState(false)
  const [statusError, setStatusError] = React.useState<string | null>(null)

  const [webhook, setWebhook] = React.useState<WhatsAppWebhookStatus | null>(null)
  const [webhookLoading, setWebhookLoading] = React.useState(false)

  // --- Diagnostics 401 / session Django STAFF cookie
  const [testConnection401Flag, setTestConnection401Flag] = React.useState(false)
  const [backendSessionCheck, setBackendSessionCheck] =
    React.useState<BackendSessionCheckResult | null>(null)
  const [backendSessionLoading, setBackendSessionLoading] = React.useState(false)

  const statusNonceRef = React.useRef(0)
  const webhookNonceRef = React.useRef(0)
  const abortStatusRef = React.useRef<number | null>(null)
  const abortWebhookRef = React.useRef<number | null>(null)
  const isMountedRef = React.useRef(false)

  React.useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const notifyFallback = React.useCallback(
    (title: string, message: string, variant?: "default" | "destructive") => {
      if (variant === "destructive") {
        try {
          toast({ variant: "destructive", title, description: message, duration: 6000 })
        } catch {
          void 0
        }
      }
    },
    [toast]
  )

  const handleSetTestConnection401 = React.useCallback((value: boolean) => {
    if (!isMountedRef.current) return
    setTestConnection401Flag(Boolean(value))
  }, [])

  const handleCheckBackendSession = React.useCallback(async () => {
    if (!isMountedRef.current) return
    setBackendSessionLoading(true)
    try {
      const res = await fetchMeWithSession()
      if (!isMountedRef.current) return
      setBackendSessionCheck(res)
      // Toast explicite feedback utilisateur
      try {
        toast({
          variant: res.ok ? "default" : "destructive",
          title: res.ok ? "Backend Staff Session Connected" : "Backend Staff Session Missing",
          description: res.message,
          duration: 5000,
        })
      } catch {
        void 0
      }
      // Si le check est OK → ça veut dire la session staff est présente → on peut clear
      // resetter le flag 401 de test-connection, car si 401 n'est maintenant plus normal.
      if (res.ok) setTestConnection401Flag(false)
    } catch (err) {
      if (!isMountedRef.current) return
      const msg = err instanceof Error ? err.message : String(err)
      setBackendSessionCheck({
        ok: false,
        staff: false,
        superuser: false,
        message: `Check failed : ${msg}`,
        status: null,
        raw: null,
      })
      try {
        toast({
          variant: "destructive",
          title: "Backend Staff Session Check Failed",
          description: msg,
          duration: 6000,
        })
      } catch {
        void 0
      }
    } finally {
      if (isMountedRef.current) setBackendSessionLoading(false)
    }
  }, [toast])

  const loadStatusBundle = React.useCallback(async () => {
    const reqId = ++statusNonceRef.current
    if (abortStatusRef.current) {
      // Cancel any stale request update
      abortStatusRef.current = reqId
    }
    setStatusLoading(true)
    setStatusError(null)
    try {
      const bundle = await getWhatsAppStatus(notifyFallback)
      if (reqId !== statusNonceRef.current || !isMountedRef.current) return
      setConnection(bundle.connection)
      setSecrets(bundle.secrets)
      setStatusError(null)
    } catch (err) {
      if (reqId !== statusNonceRef.current || !isMountedRef.current) return
      const msg = err instanceof Error ? err.message : String(err)
      setStatusError(msg)
      try {
        toast({
          variant: "destructive",
          title: "WhatsApp status indisponible",
          description: msg,
          duration: 6000,
        })
      } catch {
        void 0
      }
    } finally {
      if (reqId === statusNonceRef.current && isMountedRef.current) {
        setStatusLoading(false)
      }
    }
  }, [notifyFallback, toast])

  const loadWebhookBundle = React.useCallback(async () => {
    const reqId = ++webhookNonceRef.current
    setWebhookLoading(true)
    try {
      const wh = await getWhatsAppWebhookStatus(notifyFallback)
      if (reqId !== webhookNonceRef.current || !isMountedRef.current) return
      setWebhook(wh)
    } catch (err) {
      if (reqId !== webhookNonceRef.current || !isMountedRef.current) return
      const msg = err instanceof Error ? err.message : String(err)
      try {
        toast({
          variant: "destructive",
          title: "WhatsApp webhook indisponible",
          description: msg,
          duration: 6000,
        })
      } catch {
        void 0
      }
    } finally {
      if (reqId === webhookNonceRef.current && isMountedRef.current) {
        setWebhookLoading(false)
      }
    }
  }, [notifyFallback, toast])

  React.useEffect(() => {
    // -------- EXIGENCE #5 : Garde double protection --------
    // Si pas de backend session connectée, ne JAMAIS lancer d'appel WhatsApp status API.
    // Évite les 401 backend_session_missing sur /login, les erreurs d'API sur
    // ProtectedRoute et les caches stale de service worker.
    if (!hasSessionForApis) return
    void loadStatusBundle()
  }, [loadStatusBundle, hasSessionForApis])

  React.useEffect(() => {
    if (!hasSessionForApis) return
    void loadWebhookBundle()
  }, [loadWebhookBundle, hasSessionForApis])

  const sectionItems: Array<{
    id: WaSectionId
    label: string
    icon: React.ComponentType<{ className?: string }>
    hint: string
  }> = [
    { id: "connection", label: "Connection", icon: Shield, hint: "Meta credentials status" },
    { id: "templates", label: "Templates", icon: FileText, hint: "Template library + sync" },
    { id: "automations", label: "Automations", icon: Zap, hint: "Event → template rules" },
    { id: "webhooks", label: "Webhooks", icon: Webhook, hint: "Meta callbacks URL" },
    { id: "logs", label: "Message Logs", icon: ListOrdered, hint: "Delivery audit trail" },
  ]

  const connectionUi = connection ?? DEFAULT_WHATSAPP_CONNECTION
  const secretsUi =
    secrets && secrets.length > 0 ? secrets : DEFAULT_WHATSAPP_BACKEND_SECRETS

  const missingSecrets = secretsUi.filter((s) => !s.configured).map((s) => s.key)
  const webhookMissing = !connectionUi.webhookConfigured

  type HeaderState = "CONNECTED" | "CONNECTED_PARTIAL" | "LOADING" | "DEMO" | "ERROR" | "NOT_CONFIGURED"
  const connectedState: HeaderState = !USE_BACKEND_API
    ? "DEMO"
    : statusLoading
      ? "LOADING"
      : statusError
        ? "ERROR"
        : connectionUi.connectionStatus === "CONNECTED"
          ? "CONNECTED"
          : connectionUi.connectionStatus === "CONNECTED_PARTIAL"
            ? "CONNECTED_PARTIAL"
            : connectionUi.connectionStatus === "ERROR"
              ? "ERROR"
              : connectionUi.connected
                ? "CONNECTED_PARTIAL"
                : "NOT_CONFIGURED"

  return (
    <div className="flex h-full w-full flex-col gap-5">
      <div className="flex flex-wrap items-start gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-[15px] font-semibold leading-none">WhatsApp Business</h3>
          <Badge
            variant="secondary"
            className={cn(
              "text-[10px]",
              connectedState === "CONNECTED"
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                : connectedState === "CONNECTED_PARTIAL"
                  ? "bg-amber-100 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
                  : connectedState === "LOADING"
                    ? "bg-muted text-muted-foreground"
                    : connectedState === "DEMO"
                      ? "bg-amber-100 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
                      : connectedState === "ERROR"
                        ? "bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-300"
                        : "bg-muted text-muted-foreground"
            )}
          >
            {connectedState === "CONNECTED"
              ? "Meta Cloud API · Connected"
              : connectedState === "CONNECTED_PARTIAL"
                ? "Meta Cloud API · Connected (partial)"
                : connectedState === "LOADING"
                  ? "Meta Cloud API · Loading…"
                  : connectedState === "DEMO"
                    ? "Meta Cloud API · Frontend demo"
                    : connectedState === "ERROR"
                      ? "Meta Cloud API · API Error"
                      : "Meta Cloud API · Not configured"}
          </Badge>
        </div>
        <div className="mt-1 w-full text-[11.5px] text-muted-foreground">
          Architecture: React → Django → Meta WhatsApp Cloud API. No Cartley, no Twilio, no intermediate provider.
          Backend (Django/Railway) stores all credentials and secrets.
          {USE_BACKEND_API && (
            <>
              {" "}Aucun token Meta ne transite par le navigateur.
            </>
          )}
        </div>
        {connectedState === "CONNECTED_PARTIAL" && USE_BACKEND_API && (
          <div className="w-full rounded-md border border-amber-200/60 bg-amber-50/60 p-2.5 text-[11px] text-amber-900 dark:border-amber-700/40 dark:bg-amber-500/10 dark:text-amber-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div>
                <div className="font-medium mb-0.5">
                  Connexion établie, mais configuration incomplète.
                </div>
                <div className="opacity-90">
                  {[
                    webhookMissing && "Webhook non configuré",
                    missingSecrets.length > 0 &&
                      `${missingSecrets.length} secret${missingSecrets.length > 1 ? "s" : ""} Railway absent${missingSecrets.length > 1 ? "s" : ""} : ${missingSecrets.join(", ")}`,
                  ]
                    .filter(Boolean)
                    .join(" — ")}
                </div>
              </div>
            </div>
          </div>
        )}
        {/* EXIGENCE #5 : Warning si status OK MAIS test-connection a retourné 401 session Django staff manquant */}
        {testConnection401Flag &&
          !statusLoading &&
          !statusError &&
          USE_BACKEND_API &&
          connectedState !== "ERROR" ? (
            <div className="w-full rounded-md border border-amber-300/70 bg-amber-50/80 p-2.5 text-[11px] text-amber-900 dark:border-amber-600/40 dark:bg-amber-500/10 dark:text-amber-200 shadow-sm">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-300" />
                <div>
                  <div className="font-semibold mb-0.5">
                    Frontend is loaded, but backend Django session is missing.
                  </div>
                  <div className="opacity-95">
                    WhatsApp /api/saas/whatsapp/test-connection/ is a staff-only endpoint that
                    requires a backend Django session cookie. Your SaaS frontend token is VALID (no
                    automatic logout), but you need to re-verify the backend Django staff session:
                    <br />
                    <strong>Please login again from SaaS login page.</strong>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
      </div>

      <Tabs
        value={section}
        onValueChange={(v) => setSection(v as WaSectionId)}
        className="flex h-full min-h-0 w-full flex-1 flex-col"
        data-wa-root
        data-wa-backend-api={USE_BACKEND_API ? "on" : "off"}
        data-wa-state={connectedState}
      >
        <TabsList className="flex w-full flex-wrap gap-1 rounded-md border border-border bg-sidebar/40 p-1.5">
          {sectionItems.map((s) => (
            <TabsTrigger
              key={s.id}
              value={s.id}
              className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11.5px] data-[state=active]:bg-sidebar-accent data-[state=active]:text-sidebar-accent-foreground data-[state=active]:shadow-none"
            >
              <s.icon className="h-3.5 w-3.5 opacity-80" />
              <span>{s.label}</span>
            </TabsTrigger>
          ))}
        </TabsList>

        <div className="mt-3 flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden">
          <TabsContent value="connection" className="mt-0 h-full overflow-y-auto">
            <ConnectionSection
              connection={connection}
              secrets={secrets}
              statusLoading={statusLoading}
              statusError={statusError}
              apiEnabled={USE_BACKEND_API}
              onRefreshStatus={loadStatusBundle}
              testConnection401Flag={testConnection401Flag}
              onSetTestConnection401={handleSetTestConnection401}
              backendSessionCheck={backendSessionCheck}
              backendSessionLoading={backendSessionLoading}
              onCheckBackendSession={handleCheckBackendSession}
              hasBackendSessionForApis={hasSessionForApis}
            />
          </TabsContent>
          <TabsContent value="templates" className="mt-0 h-full overflow-y-auto">
            <TemplatesSection />
          </TabsContent>
          <TabsContent value="automations" className="mt-0 h-full overflow-y-auto">
            <AutomationsSection
              apiEnabled={USE_BACKEND_API}
              templatesReady={false /* Phase 2: connecter GET templates + vérifier au moins 1 APPROVED */}
            />
          </TabsContent>
          <TabsContent value="webhooks" className="mt-0 h-full overflow-y-auto">
            <WebhooksSection
              webhook={webhook}
              loading={webhookLoading}
              apiEnabled={USE_BACKEND_API}
              onRefresh={loadWebhookBundle}
            />
          </TabsContent>
          <TabsContent value="logs" className="mt-0 h-full overflow-y-auto">
            <MessageLogsSection />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  )
}
