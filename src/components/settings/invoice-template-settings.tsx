import * as React from "react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Upload,
  Download,
  Save,
  Eye,
  CheckCircle2,
  AlertTriangle,
  Server,
  Loader2,
  XCircle,
  FileText,
  ChevronDown,
} from "lucide-react"
import { Separator } from "@/components/ui/separator"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { useToast } from "@/components/ui/toast"
import { cn } from "@/lib/utils"
import {
  DEFAULT_INVOICE_SETTINGS,
  type InvoiceSettings,
} from "@/settings/invoice-settings"
import {
  getBackendInvoiceSettings,
  patchBackendInvoiceSettings,
  hasBackendDemoValues,
} from "@/services/api/invoice-settings"
import { fetchOrdersList, fetchOrderDetail } from "@/services/api/orders"
// Prévisualisation A4 générée côté frontend (210 × 297 mm) — même rendu que Print/Download.
import {
  generateInvoicePdf,
  downloadInvoicePdf,
  invoiceOrderFromDetail,
  type InvoicePdfOrder,
} from "@/services/invoice-pdf"
import type { DemoOrder } from "@/data/demo-orders"
import { USE_BACKEND_API, API_BASE_URL } from "@/services/api/client"
import { useAuth } from "@/hooks/AuthContext"

function readImageAsDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ""))
    reader.onerror = () => resolve(null)
    reader.readAsDataURL(file)
  })
}

/**
 * Invoice Template Settings — Backend is source of truth.
 *
 * Pas de localStorage demo en production (USE_BACKEND_API=true).
 * Uniquement GET /saas/settings/invoice/ pour charger + PATCH pour save.
 * Preview PDF = backend réel /saas/settings/invoice/preview-pdf/
 *   fallback /erp/orders/<id>/invoice.pdf si endpoint preview absent.
 */
export function InvoiceTemplateSettings() {
  const { toast } = useToast()
  const { backendSessionConnected, authLoading, user } = useAuth()
  const hasSessionForApis = USE_BACKEND_API
    ? !authLoading && backendSessionConnected && !!user
    : !authLoading && !!user

  /* -------- UI state -------- */
  const initial: InvoiceSettings = {
    ...DEFAULT_INVOICE_SETTINGS,
    // Exigence #2 + #8: production-safe fallback réel (même avant API response).
    // On ne doit jamais afficher nabat.example en production.
    phone: "",
    email: "",
    website: "https://nabat.online",
    address: "",
  }

  const [settings, setSettings] = React.useState<InvoiceSettings>(initial)
  const [logoUrl, setLogoUrl] = React.useState<string | null>(null)

  const [loading, setLoading] = React.useState(true)
  const [saving, setSaving] = React.useState(false)
  const [endpointMissing, setEndpointMissing] = React.useState(false)
  const [loadErrorMsg, setLoadErrorMsg] = React.useState<string | null>(null)
  const [lastSavedAt, setLastSavedAt] = React.useState<Date | null>(null)
  const [previewNonce, setPreviewNonce] = React.useState<number>(() => Date.now())

  /* -------- Exigence #3: select "Preview using order" last REAL order -------- */
  const [availableOrders, setAvailableOrders] = React.useState<DemoOrder[]>([])
  const [ordersLoading, setOrdersLoading] = React.useState(false)
  const [previewOrderId, setPreviewOrderId] = React.useState<string | number | null>(null)

  const pdfPreviewRef = React.useRef<HTMLIFrameElement | null>(null)

  const patch = (p: Partial<InvoiceSettings>) =>
    setSettings((prev) => ({ ...prev, ...p }))

  /* -------- Demo value détection (Exigence #8) -------- */
  const demoValuesDetected = hasBackendDemoValues(settings)

  /* -------- Load orders list last 10 for preview selector -------- */
  const loadOrdersForPreview = React.useCallback(async () => {
    if (!USE_BACKEND_API) return
    setOrdersLoading(true)
    try {
      // Exigence #3: last true order — page 1, page_size 10.
      const list = await fetchOrdersList({ page: 1, page_size: 10 }, (title, message, variant) => {
        try {
          toast({
            variant: variant === "destructive" ? "destructive" : "default",
            title,
            description: message,
            duration: 7000,
          })
        } catch {
          void 0
        }
      })
      if (!isMountedRef.current) return
      // Les plus récentes d'abord.
      const sorted = Array.isArray(list)
        ? [...list].sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))
        : []
      setAvailableOrders(sorted)
      setPreviewOrderId((cur) => {
        // Si l'utilisateur a déjà sélectionné manuellement, on garde.
        if (cur != null && sorted.some((o) => String(o.id ?? o.orderNumber) === String(cur))) {
          return cur
        }
        // Exigence #3: par défaut = sélectionner la dernière vraie commande, PAS NB-1045.
        const last = sorted[0]
        const lastId = last ? (last.id ?? last.orderNumber) : null
        if (typeof console !== "undefined") {
          try {
            console.info("[invoice-preview] source=backend order_id=" + (lastId != null ? String(lastId) : "<none>"))
          } catch {
            void 0
          }
        }
        return lastId
      })
    } catch (err) {
      if (!isMountedRef.current) return
      setAvailableOrders([])
      if (typeof console !== "undefined") {
        const msg = err instanceof Error ? err.message : String(err)
        try {
          console.warn("[invoice-preview] GET /api/orders/ failed", msg)
        } catch {
          void 0
        }
      }
    } finally {
      if (isMountedRef.current) setOrdersLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast])

  /* -------- Initial load: GET /saas/settings/invoice/ (Exigence #1 + #2) -------- */
  const loadSettings = React.useCallback(async () => {
    setLoading(true)
    setLoadErrorMsg(null)
    setEndpointMissing(false)
    try {
      const res = await getBackendInvoiceSettings((title, message, variant) => {
        try {
          toast({
            variant: variant === "destructive" ? "destructive" : "default",
            title,
            description: message,
            duration: 7000,
          })
        } catch {
          void 0
        }
      })
      if (!isMountedRef.current) return
      // Une ancienne config "80mm" persistée ne doit pas imposer le format thermique.
      setSettings({ ...res.settings, paperSize: "A4" })
      setLogoUrl(res.logoUrl ?? null)
      if (res.endpointMissing) setEndpointMissing(true)
      if (res.error) setLoadErrorMsg(res.error)
      setPreviewNonce(Date.now())
    } finally {
      if (isMountedRef.current) setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast])

  const isMountedRef = React.useRef(false)
  React.useEffect(() => {
    isMountedRef.current = true
    // Exigence #6: marker console temporaire.
    if (typeof console !== "undefined") {
      try {
        console.info("[invoice-settings] backend-pdf-v3 mounted")
      } catch {
        void 0
      }
    }
    return () => {
      isMountedRef.current = false
    }
  }, [])

  /* -------- Preview A4 (frontend) : même rendu que Print/Download -------- */
  const [previewPdfUrl, setPreviewPdfUrl] = React.useState<string | null>(null)
  const [previewBuilding, setPreviewBuilding] = React.useState(false)
  const [previewError, setPreviewError] = React.useState<string | null>(null)

  const buildPreviewOrder = React.useCallback(async (): Promise<InvoicePdfOrder> => {
    if (previewOrderId != null && String(previewOrderId).trim().length > 0) {
      const res = await fetchOrderDetail(String(previewOrderId))
      if (res?.detail) return invoiceOrderFromDetail(res.detail)
    }
    return buildSampleInvoiceOrder()
  }, [previewOrderId])

  // Settings effectives de l'aperçu — toujours A4 (comme Print/Download).
  const effectivePreviewSettings = React.useCallback(
    (): InvoiceSettings => ({
      ...settings,
      paperSize: "A4",
      logoDataUrl: settings.showLogo ? logoUrl ?? settings.logoDataUrl : settings.logoDataUrl,
    }),
    [settings, logoUrl]
  )

  const buildPreviewPdf = React.useCallback(async () => {
    if (!USE_BACKEND_API || !hasSessionForApis) return
    setPreviewBuilding(true)
    setPreviewError(null)
    try {
      const order = await buildPreviewOrder()
      const { blob } = await generateInvoicePdf(order, { settings: effectivePreviewSettings() })
      const url = URL.createObjectURL(blob)
      setPreviewPdfUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev)
        return url
      })
      if (typeof console !== "undefined") {
        try {
          console.info(
            "[invoice-preview] source=frontend format=A4 order_id=" +
              (previewOrderId != null ? String(previewOrderId) : "<sample>")
          )
        } catch {
          void 0
        }
      }
    } catch (err) {
      if (isMountedRef.current) {
        setPreviewError(err instanceof Error ? err.message : String(err))
      }
    } finally {
      if (isMountedRef.current) setPreviewBuilding(false)
    }
  }, [hasSessionForApis, previewOrderId, buildPreviewOrder, effectivePreviewSettings])

  React.useEffect(() => {
    if (!hasSessionForApis || loading) return
    const t = setTimeout(() => {
      void buildPreviewPdf()
    }, 350)
    return () => clearTimeout(t)
    // previewNonce force un rebuild manuel (bouton Reload).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildPreviewPdf, hasSessionForApis, loading, previewNonce])

  const handleReloadPreview = React.useCallback(() => {
    setPreviewNonce(Date.now())
  }, [])

  /* -------- Download PDF sample (frontend A4) -------- */
  const handleDownloadSamplePdf = React.useCallback(async () => {
    try {
      const order = await buildPreviewOrder()
      const { file } = await generateInvoicePdf(order, { settings: effectivePreviewSettings() })
      downloadInvoicePdf(file)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      console.error("[invoice-preview] download failed", msg)
    }
  }, [buildPreviewOrder, effectivePreviewSettings])

  /* -------- Save: PATCH /saas/settings/invoice/ (Exigence #2 + #5) -------- */
  const handleSave = React.useCallback(async () => {
    // Exigence #9: NE PAS sauvegarder automatiquement des valeurs démo.
    if (demoValuesDetected) {
      try {
        toast({
          variant: "destructive",
          title: "Demo value detected from backend. Please update Site Settings.",
          description:
            "Values containing .example, hello@ prefix, or +974 5000 0000 are not saved. Fix them first, then retry Save.",
          duration: 8000,
        })
      } catch {
        void 0
      }
      return
    }
    setSaving(true)
    try {
      const res = await patchBackendInvoiceSettings(
        settings,
        (title, message, variant) => {
          try {
            toast({
              variant: variant === "destructive" ? "destructive" : "default",
              title,
              description: message,
              duration: 6000,
            })
          } catch {
            void 0
          }
        }
      )
      if (!isMountedRef.current) return
      if (res.endpointMissing) setEndpointMissing(true)
      if (res.saved) {
        setSettings({ ...res.settings, paperSize: "A4" })
        setLogoUrl(res.logoUrl ?? null)
        setLastSavedAt(new Date())
        setPreviewNonce(Date.now())
      }
    } finally {
      if (isMountedRef.current) setSaving(false)
    }
  }, [demoValuesDetected, settings, toast])

  React.useEffect(() => {
    if (!hasSessionForApis) return
    // Exigence #7: Network attendu — GET settings + GET orders (mount).
    void loadSettings()
    void loadOrdersForPreview()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasSessionForApis])

  /* -------- Logo upload (local file preview only — backend logo via logo_url field Django) -------- */
  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    const url = await readImageAsDataUrl(f)
    if (!url) return
    // Local preview instantanée. À save côté backend via futur logo upload endpoint,
    // on ne pousse pas ce DataUrl dans PATCH (backend doit recevoir un upload file).
    setLogoUrl(url)
    e.target.value = ""
    try {
      toast({
        variant: "default",
        title: "Logo preview updated",
        description:
          "Logo upload backend endpoint required pour persist (GET/PATCH actuel: logo_url field).",
        duration: 6000,
      })
    } catch {
      void 0
    }
  }

  return (
    <div className="grid w-full gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(380px,0.9fr)]">
      {/* ==========================================================
          COLONNE GAUCHE — Formulaire settings
          ========================================================== */}
      <div className="flex min-w-0 flex-col gap-4">
        {/* ---------- HEADER ---------- */}
        <div className="flex flex-wrap items-start gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[15px] font-semibold leading-none">Invoice Template</h3>
            <Badge
              variant={endpointMissing ? "destructive" : "default"}
              className={cn(
                "text-[10.5px]",
                !endpointMissing &&
                  "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/40 border"
              )}
            >
              {endpointMissing ? (
                <>
                  <XCircle className="mr-1 h-3.5 w-3.5" />
                  Backend endpoint missing
                </>
              ) : (
                <>
                  <Server className="mr-1 h-3.5 w-3.5" />
                  Backend configuration
                </>
              )}
            </Badge>
            <Badge variant="outline" className="text-[10.5px] bg-indigo-500/5 border-indigo-500/30 text-indigo-700 dark:text-indigo-300">
              Invoice UI build: a4-frontend-v1
            </Badge>
            {USE_BACKEND_API ? null : (
              <Badge variant="outline" className="text-[10.5px]">
                <AlertTriangle className="mr-1 h-3.5 w-3.5 text-amber-600" />
                VITE_USE_BACKEND_API=false
              </Badge>
            )}
          </div>
          {lastSavedAt && !saving ? (
            <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Saved {lastSavedAt.toLocaleTimeString()}
            </span>
          ) : saving ? (
            <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Saving to backend…
            </span>
          ) : null}
          <div className="mt-1 w-full text-[11.5px] text-muted-foreground">
            {endpointMissing ? (
              <span className="text-red-600 dark:text-red-400">
                Backend invoice settings endpoint not available — demander au backend agent
                de créer l&apos;endpoint GET/PATCH /api/saas/settings/invoice/. Aucune valeur
                demo .example affichée.
              </span>
            ) : (
              <>
                Source of truth:{" "}
                <span className="font-mono">GET / PATCH /api/saas/settings/invoice/</span>
              </>
            )}
          </div>
        </div>

        {/* ---------- WARNING: Demo value detected (exigence #9) ---------- */}
        {demoValuesDetected ? (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200/70 bg-amber-50/70 p-3 text-[12px] text-amber-900 dark:border-amber-600/40 dark:bg-amber-500/10 dark:text-amber-200 shadow-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="leading-snug">
              <div className="font-semibold mb-0.5">
                Demo value detected from backend. Please update Site Settings.
              </div>
              <div className="opacity-95">
                Values containing <code className="font-mono text-[11px]">nabat.example</code>,{" "}
                <code className="font-mono text-[11px]">hello@</code>, or{" "}
                <code className="font-mono text-[11px]">+974 5000 0000</code> are detected.
                Save button is disabled until you fix these values.
              </div>
            </div>
          </div>
        ) : null}

        {/* ---------- LOADING state ---------- */}
        {!hasSessionForApis && USE_BACKEND_API ? (
          <div className="rounded-md border border-border/70 bg-muted/40 p-8 text-center text-[12px] text-muted-foreground">
            <Server className="mx-auto mb-2 h-5 w-5" />
            Backend staff session missing — invoice settings unavailable.
          </div>
        ) : loading ? (
          <div className="space-y-6">
            <div className="grid gap-2.5 sm:grid-cols-2">
              {Array.from({ length: 10 }).map((_, i) => (
                <Skeleton key={i} className="h-[66px] rounded-md" />
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <section className="space-y-3">
              <Heading label="Business" />
              <div className="grid gap-2.5 sm:grid-cols-2">
                <Field label="Company Name">
                  <Input
                    value={settings.companyName}
                    onChange={(e) => patch({ companyName: e.target.value })}
                  />
                </Field>
                <Field label="Company Name Arabic" dir="rtl">
                  <Input
                    dir="rtl"
                    value={settings.companyNameArabic}
                    onChange={(e) => patch({ companyNameArabic: e.target.value })}
                  />
                </Field>
                <Field label="Address" className="sm:col-span-2">
                  <Input
                    value={settings.address}
                    onChange={(e) => patch({ address: e.target.value })}
                  />
                </Field>
                <div className="grid grid-cols-2 gap-2.5 sm:col-span-2">
                  <Field label="Phone">
                    <Input
                      value={settings.phone}
                      onChange={(e) => patch({ phone: e.target.value })}
                    />
                  </Field>
                  <Field label="Email">
                    <Input
                      type="email"
                      value={settings.email}
                      onChange={(e) => patch({ email: e.target.value })}
                    />
                  </Field>
                </div>
                <Field label="Website">
                  <Input
                    type="url"
                    value={settings.website}
                    onChange={(e) => patch({ website: e.target.value })}
                  />
                </Field>
                <Field label="Logo">
                  <div className="flex items-center gap-3">
                    <label
                      htmlFor="inv-logo"
                      className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Upload
                    </label>
                    <input
                      id="inv-logo"
                      type="file"
                      accept="image/*"
                      onChange={handleUploadLogo}
                      className="hidden"
                    />
                    {logoUrl ? (
                      <img
                        src={logoUrl}
                        alt="logo"
                        className="h-10 rounded border border-sidebar-border bg-card object-contain"
                      />
                    ) : (
                      <span className="text-xs text-muted-foreground">No logo</span>
                    )}
                    {logoUrl && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setLogoUrl(null)}
                        className="h-8 px-2 text-[11px]"
                      >
                        Clear
                      </Button>
                    )}
                  </div>
                </Field>
              </div>
            </section>

            <Separator />
            <section className="space-y-3">
              <Heading label="Invoice" />
              <div className="grid gap-2.5 sm:grid-cols-2">
                <Field label="Invoice Title">
                  <Input
                    value={settings.invoiceTitle}
                    onChange={(e) => patch({ invoiceTitle: e.target.value })}
                  />
                </Field>
                <Field label="Invoice Prefix">
                  <Input
                    value={settings.invoicePrefix}
                    onChange={(e) => patch({ invoicePrefix: e.target.value })}
                  />
                </Field>
              </div>
            </section>

            <Separator />
            <section className="space-y-3">
              <Heading label="Display Options" />
              <div className="grid gap-2 sm:grid-cols-2">
                <SwitchRow
                  label="Show logo"
                  checked={settings.showLogo}
                  onCheckedChange={(c) => patch({ showLogo: c })}
                />
                <SwitchRow
                  label="Show customer mobile"
                  checked={settings.showCustomerMobile}
                  onCheckedChange={(c) => patch({ showCustomerMobile: c })}
                />
                <SwitchRow
                  label="Show delivery address"
                  checked={settings.showDeliveryAddress}
                  onCheckedChange={(c) => patch({ showDeliveryAddress: c })}
                />
                <SwitchRow
                  label="Show discount"
                  checked={settings.showDiscount}
                  onCheckedChange={(c) => patch({ showDiscount: c })}
                />
                <SwitchRow
                  label="Show order date"
                  checked={settings.showOrderDate}
                  onCheckedChange={(c) => patch({ showOrderDate: c })}
                />
                <SwitchRow
                  label="Show order number"
                  checked={settings.showOrderNumber}
                  onCheckedChange={(c) => patch({ showOrderNumber: c })}
                />
              </div>
            </section>

            <Separator />
            <section className="space-y-3">
              <Heading label="Footer" />
              <div className="grid gap-2.5 sm:grid-cols-2">
                <Field label="Footer English">
                  <Textarea
                    rows={2}
                    value={settings.footerText}
                    onChange={(e) => patch({ footerText: e.target.value })}
                  />
                </Field>
                <Field label="Footer Arabic" dir="rtl">
                  <Textarea
                    rows={2}
                    dir="rtl"
                    value={settings.footerTextArabic}
                    onChange={(e) => patch({ footerTextArabic: e.target.value })}
                  />
                </Field>
              </div>
            </section>

            <Separator />
            <section className="space-y-3">
              <Heading label="Paper & Color" />
              <div className="grid gap-2.5 sm:grid-cols-2">
                <Field label="Paper Size">
                  <div className="flex h-9 items-center rounded-md border border-border bg-muted/40 px-3 text-sm text-muted-foreground">
                    A4 (210 × 297 mm)
                  </div>
                </Field>
                <Field label="Primary Color">
                  <div className="flex items-center gap-2">
                    <div
                      className="h-9 w-9 shrink-0 rounded-md border border-border"
                      style={{ backgroundColor: settings.primaryColor }}
                    />
                    <Input
                      type="color"
                      value={settings.primaryColor}
                      onChange={(e) => patch({ primaryColor: e.target.value })}
                      className="h-9 px-2 py-1"
                    />
                    <code className="text-xs text-muted-foreground">
                      {settings.primaryColor}
                    </code>
                  </div>
                </Field>
              </div>
            </section>
          </div>
        )}

        {/* ---------- ACTIONS BAR ---------- */}
        <div className="sticky bottom-0 z-10 mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border bg-background/95 py-2.5 backdrop-blur">
          <div className="text-[11px] text-muted-foreground">
            {loadErrorMsg && !endpointMissing ? (
              <span className="text-red-600 dark:text-red-400">
                Load error: {loadErrorMsg}
              </span>
            ) : (
              <>
                Backend: <code className="rounded bg-muted px-1.5 py-0.5 text-[10px]">
                  {API_BASE_URL || "(unset)"}
                </code>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadSamplePdf}
              disabled={!USE_BACKEND_API || loading || !hasSessionForApis}
              className="h-8 px-2.5 text-[11px]"
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              Download PDF sample
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadSettings()}
              disabled={loading || !hasSessionForApis}
              className="h-8 px-2.5 text-[11px]"
            >
              <Loader2 className={cn("mr-1.5 h-3.5 w-3.5", loading && "animate-spin")} />
              Reload from backend
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => void handleSave()}
              disabled={
                loading ||
                saving ||
                !hasSessionForApis ||
                demoValuesDetected ||
                endpointMissing ||
                !USE_BACKEND_API
              }
              className="h-8 px-2.5 text-[11px]"
            >
              {saving ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Saving…
                </>
              ) : (
                <>
                  <Save className="mr-1.5 h-3.5 w-3.5" />
                  Save
                </>
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* ==========================================================
          COLONNE DROITE — PDF Preview backend réel
          ========================================================== */}
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-col gap-2 px-1 pt-1">
          {/* ---------- Preview using order select (Exigence #3) ---------- */}
          <div className="flex flex-col gap-1">
            <Label className="text-[11px] font-medium text-muted-foreground">
              Preview using order
            </Label>
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                {ordersLoading && availableOrders.length === 0 ? (
                  <div className="flex h-9 w-full items-center rounded-md border border-border bg-muted/40 px-3 text-[11.5px] text-muted-foreground">
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    Loading last orders…
                  </div>
                ) : (
                  <Select
                    value={
                      previewOrderId != null && String(previewOrderId).length > 0
                        ? String(previewOrderId)
                        : "__none__"
                    }
                    onValueChange={(v) => {
                      if (v === "__none__" || v === "__backend_default__") {
                        setPreviewOrderId(null)
                        if (typeof console !== "undefined") {
                          try {
                            console.info("[invoice-preview] source=backend order_id=<backend_default>")
                          } catch {
                            void 0
                          }
                        }
                        return
                      }
                      setPreviewOrderId(v as any)
                      setPreviewNonce(Date.now())
                      if (typeof console !== "undefined") {
                        try {
                          console.info("[invoice-preview] source=backend order_id=" + v)
                        } catch {
                          void 0
                        }
                      }
                    }}
                    disabled={!USE_BACKEND_API || !hasSessionForApis}
                  >
                    <SelectTrigger className="h-9 text-[12px]">
                      <SelectValue placeholder="Loading last orders…" />
                    </SelectTrigger>
                    <SelectContent>
                      {!ordersLoading && availableOrders.length === 0 ? (
                        <SelectItem value="__none__" disabled>
                          <span className="text-[11.5px] text-muted-foreground">
                            No real orders available
                          </span>
                        </SelectItem>
                      ) : (
                        <>
                          {ordersLoading && availableOrders.length === 0 ? null : (
                            <SelectItem value="__backend_default__">
                              <span className="text-[11.5px] text-muted-foreground">
                                Backend default sample
                              </span>
                            </SelectItem>
                          )}
                          {availableOrders.map((o) => {
                            const oid = String(o.id ?? o.orderNumber)
                            return (
                              <SelectItem key={oid} value={oid}>
                                <span className="flex items-center justify-between gap-3 w-full text-[11.5px]">
                                  <span className="font-mono">{o.orderNumber}</span>
                                  <span className="text-muted-foreground truncate">
                                    {o.customerName}
                                  </span>
                                  <span className="ml-auto shrink-0 text-muted-foreground">
                                    {o.total != null ? `QAR ${Number(o.total).toFixed(2)}` : ""}
                                  </span>
                                </span>
                              </SelectItem>
                            )
                          })}
                        </>
                      )}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>
          </div>

          {/* ---------- Preview source marker (Exigence #6) ---------- */}
          <div className="flex flex-wrap items-center justify-between gap-2 mt-0.5">
            <div className="flex items-center gap-2">
              <FileText className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <Badge
                variant="outline"
                className="border-emerald-500/40 bg-emerald-500/10 text-[10.5px] text-emerald-800 dark:text-emerald-300"
              >
                Invoice preview source: A4 frontend PDF / Real order #
                {previewOrderId != null && String(previewOrderId).trim().length > 0
                  ? String(previewOrderId)
                  : "<sample>"}
              </Badge>
            </div>
            <div className="flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5 text-primary" />
              <div className="text-[12.5px] font-semibold">Invoice Preview</div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleReloadPreview}
                disabled={!USE_BACKEND_API || loading || !hasSessionForApis}
                className="h-7 px-2 ml-1 text-[10.5px]"
              >
                <Loader2 className="h-3.5 w-3.5" />
                <span className="ml-1">Reload</span>
              </Button>
            </div>
          </div>
        </div>
        <div className="h-full min-h-[540px] w-full overflow-hidden rounded-md border border-border bg-muted/20">
          {!USE_BACKEND_API || !hasSessionForApis ? (
            <div className="flex h-full min-h-[540px] flex-col items-center justify-center gap-2 px-4 text-[11.5px] text-muted-foreground">
              <Server className="h-5 w-5 text-muted-foreground" />
              <div className="font-semibold">
                {USE_BACKEND_API
                  ? "Backend staff session missing"
                  : "VITE_USE_BACKEND_API=false"}
              </div>
              <div className="text-center opacity-95 max-w-[360px] leading-snug">
                Activez VITE_USE_BACKEND_API=true et connectez-vous depuis SaaS login
                pour charger la prévisualisation PDF depuis le backend Django
                (invoice renderer réel — pas de localStorage demo).
              </div>
            </div>
          ) : loading ? (
            <div className="flex h-full min-h-[540px] flex-col gap-2 items-center justify-center text-xs text-muted-foreground p-4">
              <Skeleton className="h-[480px] w-full max-w-[440px] rounded-md" />
              <span>Loading invoice settings…</span>
            </div>
          ) : endpointMissing ? (
            <div className="flex h-full min-h-[540px] flex-col items-center justify-center gap-2 px-4 text-[11.5px] text-muted-foreground">
              <AlertTriangle className="h-5 w-5 text-amber-600" />
              <div className="font-semibold text-amber-700 dark:text-amber-300">
                Backend invoice settings endpoint not available
              </div>
              <div className="text-center max-w-[400px] leading-snug opacity-95">
                Demander au backend agent de créer les endpoints GET/PATCH /saas/settings/invoice/ + GET /saas/settings/invoice/preview-pdf/.
                <br />
                Aucun localStorage demo utilisé.
              </div>
            </div>
          ) : previewError ? (
            <div className="flex h-full min-h-[540px] flex-col items-center justify-center gap-2 px-4 text-[11.5px] text-destructive">
              <AlertTriangle className="h-5 w-5" />
              <div className="font-semibold">Échec de la génération de l&apos;aperçu A4</div>
              <div className="text-center max-w-[400px] leading-snug opacity-95">{previewError}</div>
            </div>
          ) : previewPdfUrl ? (
            <iframe
              ref={pdfPreviewRef}
              title="Invoice Preview (A4 frontend PDF)"
              src={previewPdfUrl}
              className={cn(
                "h-full w-full min-h-[540px] border-0 bg-background"
              )}
            />
          ) : (
            <div className="flex h-full min-h-[540px] flex-col gap-2 items-center justify-center text-xs text-muted-foreground p-4">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>
                {previewBuilding ? "Génération de l'aperçu A4…" : "Préparation de l'aperçu A4…"}
              </span>
            </div>
          )}
        </div>
        <div className="text-[10.5px] text-muted-foreground px-1 pt-0.5 leading-snug">
          Preview: A4 (210 × 297 mm) — même générateur frontend que Print / Download (aucun PDF thermique).
        </div>
      </div>
    </div>
  )
}

/* =========================================================
   Helpers
   ======================================================*/

/** Commande d'exemple pour la prévisualisation A4 (aucune commande sélectionnée). */
function buildSampleInvoiceOrder(): InvoicePdfOrder {
  const lines = [
    {
      productId: "sample-1",
      productName: "Oud Royal Eau de Parfum 100ml",
      quantity: 1,
      unitPrice: 320,
      addons: [],
      lineTotal: 320,
    },
    {
      productId: "sample-2",
      productName: "Nabat Signature Gift Box",
      quantity: 2,
      unitPrice: 145,
      addons: [],
      lineTotal: 290,
    },
  ]
  const subtotal = 610
  return {
    orderNumber: "NB-1045",
    customerName: "Sample Customer",
    mobileNumber: "+974 5555 1234",
    address: {
      zone: null,
      street: "Al Sadd Street",
      buildingNumber: "12",
      location: null,
    },
    lines,
    subtotal,
    selectedDiscount: null,
    discountPercentage: 0,
    discountAmount: 0,
    total: subtotal,
    createdAt: new Date(),
  }
}

function Heading({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="text-sm font-semibold">{label}</div>
      <div className="h-px flex-1 bg-border" />
    </div>
  )
}

function Field({
  label,
  children,
  dir,
  className,
}: {
  label: string
  children: React.ReactNode
  dir?: "rtl" | "ltr"
  className?: string
}) {
  return (
    <label className={`flex flex-col gap-1.5 ${className ?? ""}`} dir={dir}>
      <Label className="text-[11px] font-medium text-muted-foreground">{label}</Label>
      {children}
    </label>
  )
}

function SwitchRow({
  label,
  checked,
  onCheckedChange,
}: {
  label: string
  checked: boolean
  onCheckedChange: (c: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-background/60 px-3 py-2">
      <span className="text-xs">{label}</span>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  )
}
